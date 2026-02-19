import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  Transaction,
  TransactionStatus,
  TransactionType,
} from '@modules/transactions/entities/transaction.entity';
import { Pay2LocalProvider } from '@modules/providers/integrations/pay2local.provider';
import { APayProvider } from '@modules/providers/integrations/apay.provider';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';

export enum StuckFundsAction {
  CREDIT_WALLET = 'CREDIT_WALLET',
  COMMIT_RESERVED = 'COMMIT_RESERVED',
  RELEASE_FUNDS = 'RELEASE_FUNDS',
  MARK_FAILED = 'MARK_FAILED',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
}

export enum StuckFundsSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export interface StuckFundsResult {
  transactionId: string;
  walletId: string;
  playerId: string;
  amount: string;
  currency: string;
  ourStatus: string;
  providerStatus: string;
  stuckSince: Date;
  recommendedAction: StuckFundsAction;
  severity: StuckFundsSeverity;
  actionTaken: boolean;
  actionResult?: string;
  error?: string;
}

export interface StuckFundsSummary {
  totalStuck: number;
  totalReconciled: number;
  totalFlaggedForReview: number;
  totalErrors: number;
  totalAmountStuck: string;
  byStatus: Record<string, number>;
  byAction: Record<string, number>;
  lastRunAt: Date | null;
  results: StuckFundsResult[];
}

const STUCK_FUNDS_KAFKA_TOPIC = 'money-matrix.reconciliation.stuck-funds';
const STUCK_THRESHOLD_HOURS = 2;

const STUCK_ERROR_CODES = ['TIMEOUT', 'WALLET_CREDIT_FAILED', 'WALLET_COMMIT_FAILED'];

// All payment methods routed through supported providers
const SUPPORTED_PAYMENT_METHODS = ['pay2local', 'bkash', 'nagad', 'rocket', 'upay', 'apay'];

// Payment methods that route through Pay2Local gateway
const PAY2LOCAL_METHODS = ['pay2local', 'bkash', 'nagad', 'rocket', 'upay'];

@Injectable()
export class StuckFundsService {
  private readonly logger = new Logger(StuckFundsService.name);
  private readonly MAX_RECONCILIATION_ATTEMPTS = 5;
  private lastRunSummary: StuckFundsSummary | null = null;

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly pay2localProvider: Pay2LocalProvider,
    private readonly apayProvider: APayProvider,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly configService: ConfigService,
    private readonly providerFactory: PaymentProviderFactory,
  ) {}

  /**
   * Detect transactions that are stuck in intermediate states
   */
  async detectStuckFunds(): Promise<Transaction[]> {
    const stuckThreshold = new Date(Date.now() - STUCK_THRESHOLD_HOURS * 60 * 60 * 1000);

    // 1. Withdrawals stuck in PROCESSING for > 2 hours (supported providers only)
    const processingStuck = await this.transactionRepo.find({
      where: {
        status: TransactionStatus.PROCESSING,
        type: TransactionType.WITHDRAWAL,
        paymentMethod: In(SUPPORTED_PAYMENT_METHODS),
        createdAt: LessThan(stuckThreshold),
      },
      order: { createdAt: 'ASC' },
    });

    // 2. Deposits stuck in AUTHORIZED for > 2 hours (user paid but callback not received)
    const authorizedDeposits = await this.transactionRepo.find({
      where: {
        status: TransactionStatus.AUTHORIZED,
        type: TransactionType.DEPOSIT,
        paymentMethod: In(SUPPORTED_PAYMENT_METHODS),
        createdAt: LessThan(stuckThreshold),
      },
      order: { createdAt: 'ASC' },
    });

    // 3. Withdrawals FAILED where funds are still reserved (not released)
    const failedWithReservedFunds = await this.transactionRepo
      .createQueryBuilder('t')
      .where('t.status = :status', { status: TransactionStatus.FAILED })
      .andWhere('t.type = :type', { type: TransactionType.WITHDRAWAL })
      .andWhere('t.paymentMethod IN (:...methods)', { methods: SUPPORTED_PAYMENT_METHODS })
      .andWhere("t.metadata->>'fundsReserved' = :reserved", { reserved: 'true' })
      .andWhere("(t.metadata->>'fundsReleased' IS NULL OR t.metadata->>'fundsReleased' = 'false')")
      .orderBy('t.createdAt', 'ASC')
      .getMany();

    // 4. Transactions FAILED with specific error codes indicating possible provider-side success
    const failedWithErrorCodes = await this.transactionRepo.find({
      where: {
        status: TransactionStatus.FAILED,
        paymentMethod: In(SUPPORTED_PAYMENT_METHODS),
        errorCode: In(STUCK_ERROR_CODES),
      },
      order: { createdAt: 'ASC' },
    });

    // Deduplicate by transaction ID
    const allStuck = new Map<string, Transaction>();
    for (const tx of [...processingStuck, ...authorizedDeposits, ...failedWithReservedFunds, ...failedWithErrorCodes]) {
      allStuck.set(tx.id, tx);
    }

    const stuckTransactions = Array.from(allStuck.values());
    this.logger.log(
      `Detected ${stuckTransactions.length} stuck transactions ` +
      `(${processingStuck.length} processing, ${authorizedDeposits.length} authorized_deposits, ` +
      `${failedWithReservedFunds.length} failed+reserved, ${failedWithErrorCodes.length} failed+error_code)`,
    );

    return stuckTransactions;
  }

  /**
   * Verify transaction status with the payment provider
   */
  async verifyWithProvider(
    transaction: Transaction,
  ): Promise<{ success: boolean; status?: string; errorMessage?: string }> {
    const paymentMethod = transaction.paymentMethod?.toLowerCase();

    try {
      if (PAY2LOCAL_METHODS.includes(paymentMethod)) {
        return this.verifyWithPay2Local(transaction);
      }

      if (paymentMethod === 'apay') {
        return this.verifyWithAPay(transaction);
      }

      this.logger.warn(
        `Unsupported payment method "${paymentMethod}" for transaction ${transaction.id}, flagging for review`,
      );
      return { success: false, errorMessage: `Unsupported payment method: ${paymentMethod}` };
    } catch (error) {
      this.logger.error(
        `Provider verification failed for transaction ${transaction.id}: ${error.message}`,
      );
      return { success: false, errorMessage: error.message };
    }
  }

  /**
   * Reconcile a stuck transaction based on our status vs provider status
   */
  async reconcileTransaction(
    transaction: Transaction,
    providerStatus: string,
  ): Promise<StuckFundsResult> {
    const result: StuckFundsResult = {
      transactionId: transaction.id,
      walletId: transaction.metadata?.walletId || '',
      playerId: transaction.userId,
      amount: transaction.amount,
      currency: transaction.currency,
      ourStatus: transaction.status,
      providerStatus,
      stuckSince: transaction.createdAt,
      recommendedAction: StuckFundsAction.MANUAL_REVIEW,
      severity: StuckFundsSeverity.MEDIUM,
      actionTaken: false,
    };

    const normalizedProviderStatus = this.normalizeProviderStatus(providerStatus);
    const isDeposit = transaction.type === TransactionType.DEPOSIT;
    const isWithdrawal = transaction.type === TransactionType.WITHDRAWAL;
    const fundsReserved = transaction.metadata?.fundsReserved === true;
    const fundsReleased = transaction.metadata?.fundsReleased === true;

    try {
      if (transaction.status === TransactionStatus.FAILED && normalizedProviderStatus === 'SUCCESS') {
        if (isDeposit) {
          // FAILED deposit but provider says SUCCESS -> credit wallet
          result.recommendedAction = StuckFundsAction.CREDIT_WALLET;
          result.severity = StuckFundsSeverity.HIGH;
          await this.creditWalletForDeposit(transaction);
          result.actionTaken = true;
          result.actionResult = 'Wallet credited successfully';
        } else if (isWithdrawal && fundsReleased) {
          // FAILED withdrawal, funds already released, but provider says SUCCESS -> CRITICAL double-spend risk
          result.recommendedAction = StuckFundsAction.MANUAL_REVIEW;
          result.severity = StuckFundsSeverity.CRITICAL;
          result.actionResult = 'CRITICAL: Funds already released but provider confirmed success. Possible double-spend.';
        } else if (isWithdrawal && fundsReserved && !fundsReleased) {
          // FAILED withdrawal, funds still reserved, provider says SUCCESS -> commit reserved funds
          result.recommendedAction = StuckFundsAction.COMMIT_RESERVED;
          result.severity = StuckFundsSeverity.HIGH;
          await this.commitReservedForWithdrawal(transaction);
          result.actionTaken = true;
          result.actionResult = 'Reserved funds committed successfully';
        } else {
          // Ambiguous case
          result.recommendedAction = StuckFundsAction.MANUAL_REVIEW;
          result.severity = StuckFundsSeverity.HIGH;
          result.actionResult = 'Ambiguous FAILED/SUCCESS state - requires manual review';
        }
      } else if (transaction.status === TransactionStatus.FAILED && normalizedProviderStatus === 'FAILED') {
        if (isWithdrawal && fundsReserved && !fundsReleased) {
          // Both sides agree it failed, release reserved funds
          result.recommendedAction = StuckFundsAction.RELEASE_FUNDS;
          result.severity = StuckFundsSeverity.MEDIUM;
          await this.releaseReservedFunds(transaction);
          result.actionTaken = true;
          result.actionResult = 'Reserved funds released successfully';
        } else {
          // Both sides failed, no action needed
          result.recommendedAction = StuckFundsAction.MANUAL_REVIEW;
          result.severity = StuckFundsSeverity.LOW;
          result.actionResult = 'Both sides confirm failure, no stuck funds';
        }
      } else if (transaction.status === TransactionStatus.PROCESSING && normalizedProviderStatus === 'SUCCESS') {
        if (isDeposit) {
          result.recommendedAction = StuckFundsAction.CREDIT_WALLET;
          result.severity = StuckFundsSeverity.HIGH;
          await this.creditWalletForDeposit(transaction);
          result.actionTaken = true;
          result.actionResult = 'Wallet credited for stuck processing deposit';
        } else if (isWithdrawal && fundsReserved) {
          result.recommendedAction = StuckFundsAction.COMMIT_RESERVED;
          result.severity = StuckFundsSeverity.HIGH;
          await this.commitReservedForWithdrawal(transaction);
          result.actionTaken = true;
          result.actionResult = 'Reserved funds committed for stuck processing withdrawal';
        } else {
          result.recommendedAction = StuckFundsAction.MANUAL_REVIEW;
          result.severity = StuckFundsSeverity.HIGH;
          result.actionResult = 'Processing/SUCCESS mismatch - requires manual review';
        }
      } else if (transaction.status === TransactionStatus.PROCESSING && normalizedProviderStatus === 'FAILED') {
        result.recommendedAction = StuckFundsAction.MARK_FAILED;
        result.severity = StuckFundsSeverity.MEDIUM;
        await this.markFailedAndRelease(transaction);
        result.actionTaken = true;
        result.actionResult = 'Marked as FAILED and funds released if applicable';
      } else {
        // Unknown combination - flag for manual review
        result.recommendedAction = StuckFundsAction.MANUAL_REVIEW;
        result.severity = StuckFundsSeverity.MEDIUM;
        result.actionResult = `Unknown status combination: our=${transaction.status}, provider=${providerStatus}`;
      }
    } catch (error) {
      result.error = error.message;
      result.actionTaken = false;
      result.severity = StuckFundsSeverity.CRITICAL;
      this.logger.error(
        `Failed to reconcile transaction ${transaction.id}: ${error.message}`,
      );
    }

    // Emit Kafka event for monitoring
    await this.emitStuckFundsEvent(result);

    return result;
  }

  /**
   * Get summary of the last stuck funds run
   */
  getStuckFundsSummary(): StuckFundsSummary {
    if (!this.lastRunSummary) {
      return {
        totalStuck: 0,
        totalReconciled: 0,
        totalFlaggedForReview: 0,
        totalErrors: 0,
        totalAmountStuck: '0',
        byStatus: {},
        byAction: {},
        lastRunAt: null,
        results: [],
      };
    }
    return this.lastRunSummary;
  }

  /**
   * Store the summary after a full reconciliation run
   */
  updateSummary(results: StuckFundsResult[]): void {
    const byStatus: Record<string, number> = {};
    const byAction: Record<string, number> = {};
    let totalAmountStuck = 0;
    let totalReconciled = 0;
    let totalFlaggedForReview = 0;
    let totalErrors = 0;

    for (const r of results) {
      byStatus[r.ourStatus] = (byStatus[r.ourStatus] || 0) + 1;
      byAction[r.recommendedAction] = (byAction[r.recommendedAction] || 0) + 1;
      totalAmountStuck += parseFloat(r.amount) || 0;

      if (r.actionTaken) {
        totalReconciled++;
      }
      if (r.recommendedAction === StuckFundsAction.MANUAL_REVIEW) {
        totalFlaggedForReview++;
      }
      if (r.error) {
        totalErrors++;
      }
    }

    this.lastRunSummary = {
      totalStuck: results.length,
      totalReconciled,
      totalFlaggedForReview,
      totalErrors,
      totalAmountStuck: totalAmountStuck.toFixed(8),
      byStatus,
      byAction,
      lastRunAt: new Date(),
      results,
    };
  }

  /**
   * Track verification attempts for a stuck transaction.
   * After MAX_RECONCILIATION_ATTEMPTS failures, marks errorCode as
   * RECONCILIATION_EXHAUSTED so detectStuckFunds() no longer picks it up.
   * Returns true if the transaction is now exhausted.
   */
  async incrementVerificationAttempt(
    transaction: Transaction,
    errorMessage: string,
  ): Promise<boolean> {
    const attempts = ((transaction.metadata as any)?.reconciliationAttempts || 0) + 1;
    transaction.metadata = {
      ...transaction.metadata,
      reconciliationAttempts: attempts,
      lastReconciliationAttemptAt: new Date().toISOString(),
      lastReconciliationError: errorMessage,
    };

    if (attempts >= this.MAX_RECONCILIATION_ATTEMPTS) {
      transaction.errorCode = 'RECONCILIATION_EXHAUSTED';
      (transaction.metadata as any).reconciliationExhausted = true;
      await this.transactionRepo.save(transaction);
      this.logger.warn(
        `Transaction ${transaction.id} exhausted ${attempts} reconciliation attempts, removing from retry pool`,
      );
      return true;
    }

    await this.transactionRepo.save(transaction);
    return false;
  }

  // --- Private helpers ---

  private async verifyWithPay2Local(
    transaction: Transaction,
  ): Promise<{ success: boolean; status?: string; errorMessage?: string }> {
    const requestId =
      transaction.externalTransactionId ||
      transaction.metadata?.actionData?.requestId;

    if (!requestId) {
      return { success: false, errorMessage: 'No request_id available for Pay2Local status check' };
    }

    if (!transaction.tenantId) {
      return { success: false, errorMessage: 'No tenantId on transaction' };
    }

    let tenantProvider: Pay2LocalProvider;
    try {
      tenantProvider = await this.providerFactory.createProvider<Pay2LocalProvider>(
        transaction.tenantId,
        'pay2local',
      );
    } catch {
      return {
        success: false,
        errorMessage: `No Pay2Local credentials for tenant ${transaction.tenantId}`,
      };
    }

    const result = await tenantProvider.checkPaymentStatus(requestId, 'BDT');
    if (!result.success) {
      return { success: false, errorMessage: result.errorMessage };
    }

    return { success: true, status: result.status };
  }

  private async verifyWithAPay(
    transaction: Transaction,
  ): Promise<{ success: boolean; status?: string; errorMessage?: string }> {
    const orderId = transaction.externalTransactionId;

    if (!orderId) {
      return { success: false, errorMessage: 'No externalTransactionId available for APay status check' };
    }

    const result = await this.apayProvider.checkPaymentStatus(orderId);
    if (!result.success) {
      return { success: false, errorMessage: result.errorMessage };
    }

    return { success: true, status: result.status };
  }

  private normalizeProviderStatus(status: string): 'SUCCESS' | 'FAILED' | 'PENDING' | 'UNKNOWN' {
    if (!status) return 'UNKNOWN';
    const upper = status.toUpperCase();

    if (['APPROVED', 'SUCCESS', 'COMPLETED', 'DONE', 'PAID'].includes(upper)) {
      return 'SUCCESS';
    }
    if (['REJECTED', 'FAILED', 'CANCELLED', 'DECLINED', 'ERROR'].includes(upper)) {
      return 'FAILED';
    }
    if (['PENDING', 'PROCESSING', 'IN_PROGRESS', 'WAITING'].includes(upper)) {
      return 'PENDING';
    }
    return 'UNKNOWN';
  }

  private async creditWalletForDeposit(transaction: Transaction): Promise<void> {
    const walletId = transaction.metadata?.walletId;
    if (!walletId) {
      throw new Error(`No walletId in metadata for transaction ${transaction.id}`);
    }

    await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'DEPOSIT',
      providerCode: transaction.paymentMethod,
      externalTransactionId: transaction.externalTransactionId,
      description: `Stuck funds reconciliation - deposit credit`,
    });

    // Update transaction status to SUCCESS (use save() for jsonb metadata compatibility)
    transaction.status = TransactionStatus.SUCCESS;
    transaction.completedAt = new Date();
    transaction.metadata = {
      ...transaction.metadata,
      reconciledByStuckFunds: true,
      reconciledAt: new Date().toISOString(),
    };
    await this.transactionRepo.save(transaction);

    this.logger.log(`Credited wallet ${walletId} for stuck deposit ${transaction.id}`);
  }

  private async commitReservedForWithdrawal(transaction: Transaction): Promise<void> {
    const walletId = transaction.metadata?.walletId;
    if (!walletId) {
      throw new Error(`No walletId in metadata for transaction ${transaction.id}`);
    }

    await this.gammatrixClient.commitReservedFunds(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'WITHDRAWAL',
      providerCode: transaction.paymentMethod,
      externalTransactionId: transaction.externalTransactionId,
      description: `Stuck funds reconciliation - commit reserved`,
    });

    // Update transaction status to SUCCESS
    transaction.status = TransactionStatus.SUCCESS;
    transaction.completedAt = new Date();
    transaction.metadata = {
      ...transaction.metadata,
      reconciledByStuckFunds: true,
      reconciledAt: new Date().toISOString(),
    };
    await this.transactionRepo.save(transaction);

    this.logger.log(`Committed reserved funds for stuck withdrawal ${transaction.id}`);
  }

  private async releaseReservedFunds(transaction: Transaction): Promise<void> {
    const walletId = transaction.metadata?.walletId;
    if (!walletId) {
      throw new Error(`No walletId in metadata for transaction ${transaction.id}`);
    }

    await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));

    // Update metadata to reflect release
    transaction.metadata = {
      ...transaction.metadata,
      fundsReleased: true,
      reconciledByStuckFunds: true,
      reconciledAt: new Date().toISOString(),
    };
    await this.transactionRepo.save(transaction);

    this.logger.log(`Released reserved funds for stuck transaction ${transaction.id}`);
  }

  private async markFailedAndRelease(transaction: Transaction): Promise<void> {
    // Mark as FAILED
    transaction.status = TransactionStatus.FAILED;
    transaction.errorCode = transaction.errorCode || 'PROVIDER_CONFIRMED_FAILED';
    transaction.errorMessage = transaction.errorMessage || 'Provider confirmed failure during stuck funds reconciliation';
    transaction.metadata = {
      ...transaction.metadata,
      reconciledByStuckFunds: true,
      reconciledAt: new Date().toISOString(),
    };
    await this.transactionRepo.save(transaction);

    // Release funds if withdrawal with reserved funds
    if (
      transaction.type === TransactionType.WITHDRAWAL &&
      transaction.metadata?.fundsReserved &&
      !transaction.metadata?.fundsReleased
    ) {
      const walletId = transaction.metadata?.walletId;
      if (walletId) {
        await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));
        transaction.metadata = {
          ...transaction.metadata,
          fundsReleased: true,
        };
        await this.transactionRepo.save(transaction);
        this.logger.log(`Released funds for failed withdrawal ${transaction.id}`);
      }
    }

    this.logger.log(`Marked transaction ${transaction.id} as FAILED per provider status`);
  }

  private async emitStuckFundsEvent(result: StuckFundsResult): Promise<void> {
    try {
      await this.kafkaProducer.emit(STUCK_FUNDS_KAFKA_TOPIC, result.transactionId, {
        transactionId: result.transactionId,
        walletId: result.walletId,
        playerId: result.playerId,
        amount: result.amount,
        currency: result.currency,
        ourStatus: result.ourStatus,
        providerStatus: result.providerStatus,
        stuckSince: result.stuckSince,
        recommendedAction: result.recommendedAction,
        severity: result.severity,
        actionTaken: result.actionTaken,
        actionResult: result.actionResult,
        error: result.error,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Failed to emit stuck funds Kafka event: ${error.message}`);
    }
  }
}
