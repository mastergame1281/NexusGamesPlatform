import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WebhookLog, WebhookStatus } from '../entities/webhook-log.entity';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { BonusEngineClient, ClaimBonusResponse } from '@clients/bonus-engine.client';

export interface WebhookProcessingResult {
  success: boolean;
  transactionId?: string;
  error?: string;
  action?: string;
}

/**
 * Common helper operations for webhook processing
 */
@Injectable()
export class WebhookHelperService {
  private readonly logger = new Logger(WebhookHelperService.name);

  constructor(
    @InjectRepository(WebhookLog)
    private readonly webhookLogRepo: Repository<WebhookLog>,
    private readonly transactionService: TransactionService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly bonusEngineClient: BonusEngineClient,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Get transaction by ID
   */
  async getTransaction(transactionId: string) {
    return this.transactionService.findById(transactionId);
  }

  /**
   * Update transaction status
   */
  async updateTransactionStatus(transactionId: string, status: TransactionStatus) {
    return this.transactionService.updateStatus(transactionId, status);
  }

  /**
   * Save transaction changes
   */
  async saveTransaction(transaction: any) {
    return this.transactionService['transactionRepo'].save(transaction);
  }

  /**
   * Credit wallet after successful deposit
   * Includes idempotency guard to prevent double-crediting on webhook replays
   */
  async creditWalletAfterDeposit(transaction: any): Promise<void> {
    // Idempotency guard: check if wallet was already credited for this transaction
    if (transaction.metadata?.walletCredited) {
      this.logger.warn(
        `Wallet already credited for transaction ${transaction.id}, skipping duplicate credit`,
      );
      return;
    }

    let walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.warn(`No walletId in transaction ${transaction.id} metadata`);
      const wallets = await this.gammatrixClient.getPlayerWallets(transaction.userId);
      const wallet = wallets.find(
        (w) => w.currency === transaction.currency && w.walletType === 'REAL_MONEY',
      );

      if (!wallet) {
        throw new Error(`No wallet found for user ${transaction.userId}`);
      }
      walletId = wallet.id;
    }

    // Credit wallet with FULL amount (operator absorbs fee)
    // Fee is still recorded in transaction for partner-matrix affiliate commission calculation
    await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'DEPOSIT',
      providerCode: transaction.provider?.code || 'unknown',
      externalTransactionId: transaction.externalTransactionId,
      description: `Deposit via ${transaction.paymentMethod}`,
      fee: parseFloat(transaction.fee),
    });

    // Mark transaction as wallet-credited to prevent duplicate credits on webhook replays
    transaction.metadata = {
      ...transaction.metadata,
      walletCredited: true,
      walletCreditedAt: new Date().toISOString(),
    };
    await this.saveTransaction(transaction);

    this.logger.log(
      `Credited wallet for transaction ${transaction.id}, amount: ${transaction.amount} (fee ${transaction.fee} absorbed by operator)`,
    );
  }

  /**
   * Claim bonus after successful deposit if bonus was selected
   * Fire-and-forget: logs errors but doesn't throw to avoid affecting deposit success
   */
  async claimBonusAfterDeposit(transaction: any): Promise<ClaimBonusResponse | null> {
    const bonusPromoType = transaction.metadata?.bonusPromoType;

    if (!bonusPromoType) {
      this.logger.debug(`No bonus selected for deposit ${transaction.id}`);
      return null;
    }

    const tenantId = transaction.tenantId || transaction.metadata?.tenantId;
    if (!tenantId) {
      this.logger.warn(`Cannot claim bonus for ${transaction.id}: missing tenantId`);
      return null;
    }

    this.logger.log(
      `[DEPOSIT-BONUS] Claiming bonus type=${bonusPromoType} for transaction=${transaction.id}, player=${transaction.userId}`,
    );

    const result = await this.bonusEngineClient.claimBonusForDeposit(
      {
        playerId: transaction.userId,
        bonusType: bonusPromoType,
        depositAmount: parseFloat(transaction.amount),
        transactionId: transaction.id,
      },
      tenantId,
    );

    if (result.success) {
      this.logger.log(
        `[DEPOSIT-BONUS] Successfully claimed ${result.bonusName} (${result.bonusAmount}) for player ${transaction.userId}`,
      );

      // Emit event for tracking/analytics
      this.eventEmitter.emit('deposit.bonus.claimed', {
        transactionId: transaction.id,
        playerId: transaction.userId,
        bonusId: result.bonusId,
        bonusName: result.bonusName,
        bonusAmount: result.bonusAmount,
        depositAmount: transaction.amount,
        tenantId,
      });
    } else {
      this.logger.warn(
        `[DEPOSIT-BONUS] Failed to claim bonus for ${transaction.id}: ${result.error}`,
      );
    }

    return result;
  }

  /**
   * Commit reserved funds after successful withdrawal
   * This deducts from both balance and reservedBalance, keeping availableBalance unchanged
   */
  async debitWalletAfterWithdrawal(transaction: any): Promise<void> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.error(`No walletId in withdrawal transaction ${transaction.id}`);
      throw new Error(`No walletId for withdrawal ${transaction.id}`);
    }

    await this.gammatrixClient.commitReservedFunds(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'WITHDRAWAL',
      providerCode: transaction.provider?.code || 'pay2local',
      externalTransactionId: transaction.externalTransactionId,
      description: `Withdrawal via ${transaction.paymentMethod}`,
    });

    this.logger.log(
      `Committed reserved funds for withdrawal ${transaction.id}, amount: ${transaction.amount}`,
    );
  }

  /**
   * Debit wallet directly for late withdrawal webhooks.
   * Used when funds were already released (e.g., transaction expired then Pay2Local processed it).
   * Deducts from available balance instead of reserved balance.
   */
  async debitWalletDirectly(transaction: any): Promise<void> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.error(`No walletId in withdrawal transaction ${transaction.id}`);
      throw new Error(`No walletId for withdrawal ${transaction.id}`);
    }

    await this.gammatrixClient.debitWallet(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'WITHDRAWAL',
      providerCode: transaction.provider?.code || 'pay2local',
      externalTransactionId: transaction.externalTransactionId,
      description: `Late withdrawal via ${transaction.paymentMethod} (funds previously released)`,
    });

    this.logger.log(
      `Debited wallet directly for late withdrawal ${transaction.id}, amount: ${transaction.amount}`,
    );
  }

  /**
   * Release funds for failed withdrawal
   */
  async releaseFundsForWithdrawal(walletId: string, amount: number): Promise<void> {
    await this.gammatrixClient.releaseFunds(walletId, amount);
  }

  /**
   * Update webhook log status
   */
  async updateWebhookLog(
    webhookLog: WebhookLog,
    status: WebhookStatus,
    transactionId?: string,
    error?: string,
  ): Promise<void> {
    webhookLog.status = status;
    if (transactionId) {
      webhookLog.relatedTransactionId = transactionId;
    }
    if (status === WebhookStatus.PROCESSED) {
      webhookLog.processedAt = new Date();
    }
    if (error) {
      webhookLog.processingError = error;
    }
    await this.webhookLogRepo.save(webhookLog);
  }

  /**
   * Emit webhook success event
   */
  emitSuccessEvent(transaction: any, provider: string, externalId: string, extra?: Record<string, any>): void {
    this.eventEmitter.emit('transaction.webhook.success', {
      transaction,
      provider,
      externalId,
      ...extra,
    });
  }

  /**
   * Emit webhook failed event
   */
  emitFailedEvent(transaction: any, provider: string, reason: string, extra?: Record<string, any>): void {
    this.eventEmitter.emit('transaction.webhook.failed', {
      transaction,
      provider,
      reason,
      ...extra,
    });
  }

  /**
   * Check if transaction already processed
   */
  isAlreadyProcessed(transaction: any): boolean {
    return transaction.status === TransactionStatus.SUCCESS;
  }
}
