import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  MobCashWithdrawal,
  MobCashWithdrawalStatus,
} from '../entities/mobcash-withdrawal.entity';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';

/**
 * Alphabet for MobCash withdrawal code generation.
 *
 * Excludes visually ambiguous characters:
 *   0, O → easily confused with each other
 *   1, I, L → easily confused with each other
 * This leaves 31 unambiguous characters, reducing transcription errors
 * when players read the code aloud or copy it manually.
 */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Number of random characters in the code (MBC-XXXX-XXXX → 8 chars) */
const CODE_LENGTH = 8;

/** Code expiry duration in milliseconds (24 hours) */
const CODE_EXPIRY_MS = 24 * 60 * 60 * 1000;

/** Statuses that are eligible for expiry by the cron worker */
const EXPIRABLE_STATUSES = [
  MobCashWithdrawalStatus.PENDING_REGISTRATION,
  MobCashWithdrawalStatus.REGISTERED,
  MobCashWithdrawalStatus.AGENT_CLAIMED,
];

export interface CreateWithdrawalParams {
  transactionId: string;
  userId: string;
  tenantId: string;
  amount: string;
  currency: string;
  merchantReference?: string;
}

/**
 * WithdrawalCodeService manages MobCash withdrawal codes.
 *
 * Responsibilities:
 * - Generate unambiguous, human-readable withdrawal codes in MBC-XXXX-XXXX format
 * - Persist MobCashWithdrawal records with a 24-hour expiry window
 * - Run a scheduled job every 5 minutes to expire unclaimed codes
 */
@Injectable()
export class WithdrawalCodeService {
  private readonly logger = new Logger(WithdrawalCodeService.name);

  constructor(
    @InjectRepository(MobCashWithdrawal)
    private readonly withdrawalRepo: Repository<MobCashWithdrawal>,
    private readonly gammatrixClient: GammatrixCoreClient,
  ) {}

  /**
   * Generate a unique MobCash withdrawal code.
   *
   * Format: MBC-XXXX-XXXX (prefix + 4 chars + dash + 4 chars)
   * Character set: 31 unambiguous alphanumeric characters (no 0/O/1/I/L)
   *
   * @returns Formatted code string, e.g. "MBC-A3K7-Z9RQ"
   */
  generateCode(): string {
    let raw = '';
    for (let i = 0; i < CODE_LENGTH; i++) {
      const index = Math.floor(Math.random() * CODE_ALPHABET.length);
      raw += CODE_ALPHABET[index];
    }
    return `MBC-${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  }

  /**
   * Create a new MobCashWithdrawal record with a generated code and 24h expiry.
   *
   * @param params - Withdrawal details (transactionId, userId, tenantId, amount, currency)
   * @returns The persisted MobCashWithdrawal entity
   */
  async createWithdrawal(params: CreateWithdrawalParams): Promise<MobCashWithdrawal> {
    const code = this.generateCode();
    const expiresAt = new Date(Date.now() + CODE_EXPIRY_MS);

    const withdrawal = this.withdrawalRepo.create({
      transactionId: params.transactionId,
      userId: params.userId,
      tenantId: params.tenantId,
      withdrawalCode: code,
      codeExpiresAt: expiresAt,
      amount: params.amount,
      currency: params.currency,
      status: MobCashWithdrawalStatus.PENDING_REGISTRATION,
      merchantReference: params.merchantReference ?? undefined,
    });

    const saved = await this.withdrawalRepo.save(withdrawal);

    this.logger.log(
      `createWithdrawal: created code=${code} transactionId=${params.transactionId} ` +
      `userId=${params.userId} amount=${params.amount} ${params.currency} ` +
      `expiresAt=${expiresAt.toISOString()}`,
    );

    return saved;
  }

  /**
   * Scheduled job: expire unclaimed MobCash withdrawal codes.
   *
   * Runs every 5 minutes. Finds all withdrawals in expirable statuses
   * (PENDING_REGISTRATION, REGISTERED, AGENT_CLAIMED) whose code_expires_at
   * timestamp is in the past, and marks them as EXPIRED.
   *
   * This prevents abandoned codes from remaining in a claimable state indefinitely.
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireUnclaimedCodes(): Promise<void> {
    const now = new Date();

    // Find expired records before updating so we can refund
    const expiredWithdrawals = await this.withdrawalRepo.find({
      where: {
        status: In(EXPIRABLE_STATUSES),
        codeExpiresAt: LessThan(now),
      },
    });

    if (expiredWithdrawals.length === 0) {
      this.logger.debug(
        `expireUnclaimedCodes: no expired codes found at ${now.toISOString()}`,
      );
      return;
    }

    // Refund each expired withdrawal and mark as EXPIRED
    for (const withdrawal of expiredWithdrawals) {
      try {
        // Refund the debited amount back to the player's wallet
        const wallet = await this.gammatrixClient.getPlayerWalletByCurrency(
          withdrawal.userId,
          withdrawal.currency,
          'REAL_MONEY',
        );

        if (wallet) {
          await this.gammatrixClient.creditWallet(
            wallet.id,
            Number(withdrawal.amount),
            {
              transactionId: `${withdrawal.transactionId}-REFUND`,
              source: 'REFUND',
              providerCode: 'mobcash',
              externalTransactionId: withdrawal.transactionId,
              description: `MobCash withdrawal expired — code ${withdrawal.withdrawalCode}`,
            },
          );

          this.logger.log(
            `expireUnclaimedCodes: refunded ${withdrawal.amount} ${withdrawal.currency} ` +
            `to userId=${withdrawal.userId} for expired code=${withdrawal.withdrawalCode}`,
          );
        } else {
          this.logger.error(
            `expireUnclaimedCodes: no wallet found for userId=${withdrawal.userId} ` +
            `currency=${withdrawal.currency} — cannot refund code=${withdrawal.withdrawalCode}`,
          );
        }

        withdrawal.status = MobCashWithdrawalStatus.EXPIRED;
        await this.withdrawalRepo.save(withdrawal);
      } catch (err: any) {
        this.logger.error(
          `expireUnclaimedCodes: failed to refund code=${withdrawal.withdrawalCode} — ${err.message}. ` +
          `Will retry on next cron run.`,
        );
        // Leave status unchanged so next cron run retries
      }
    }

    this.logger.log(
      `expireUnclaimedCodes: processed ${expiredWithdrawals.length} expired withdrawal(s) at ${now.toISOString()}`,
    );
  }
}
