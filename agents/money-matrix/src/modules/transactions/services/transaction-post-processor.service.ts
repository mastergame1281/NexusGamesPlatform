import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus, TransactionType } from '../entities/transaction.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import {
  createDepositEventPayload,
  createWithdrawalEventPayload,
  createFailedTransactionEventPayload,
  createFraudAlertEventPayload,
} from '@common/kafka/events';

interface FraudCheckResult {
  score: number;
  checks?: Record<string, any>;
  reason?: string;
  requiresReview: boolean;
}

/**
 * Handles post-processing of transactions including wallet operations and Kafka events
 */
@Injectable()
export class TransactionPostProcessor {
  private readonly logger = new Logger(TransactionPostProcessor.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly gammatrixClient: GammatrixCoreClient,
  ) {}

  /**
   * Handle successful transaction - credit wallet and emit events
   */
  async handleSuccess(transaction: Transaction, tenantId: string): Promise<void> {
    this.logger.log(`Handling successful ${transaction.type} transaction: ${transaction.id}`);

    try {
      const walletId = await this.resolveWalletId(transaction);

      if (transaction.type === TransactionType.DEPOSIT && walletId) {
        await this.processSuccessfulDeposit(transaction, walletId, tenantId);
      } else if (transaction.type === TransactionType.WITHDRAWAL && walletId) {
        await this.processSuccessfulWithdrawal(transaction, walletId, tenantId);
      }
    } catch (error) {
      this.logger.error(`Failed to handle successful transaction: ${error.message}`, error.stack);
      // Don't throw - the payment was successful, just log the error
    }
  }

  /**
   * Handle failed transaction - emit events and release reserved funds if needed
   */
  async handleFailure(
    transaction: Transaction,
    tenantId: string,
    cascadeAttempted: boolean,
    providersAttempted: number,
  ): Promise<void> {
    this.logger.log(`Handling failed ${transaction.type} transaction: ${transaction.id}`);

    const walletId = transaction.metadata?.walletId;

    // CRITICAL: Release reserved funds FIRST, before any other operation
    // Previously, if Kafka emission threw, fund release was skipped entirely
    if (transaction.type === TransactionType.WITHDRAWAL && walletId && transaction.metadata?.fundsReserved) {
      try {
        await this.releaseWithdrawalFunds(transaction, walletId, tenantId);
      } catch (error) {
        this.logger.error(`Failed to release funds for ${transaction.id}: ${error.message}`, error.stack);
      }
    }

    // Emit failed transaction event (non-blocking for fund release)
    try {
      await this.kafkaProducer.emitTransactionFailedEvent({
        payload: createFailedTransactionEventPayload(
          transaction,
          tenantId,
          cascadeAttempted,
          providersAttempted,
        ),
      });
    } catch (error) {
      this.logger.error(`Failed to emit failure event for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Emit fraud alert event
   */
  async emitFraudAlert(
    transaction: Transaction,
    tenantId: string,
    fraudCheck: FraudCheckResult,
    blocked: boolean,
  ): Promise<void> {
    try {
      await this.kafkaProducer.emitFraudAlert({
        payload: createFraudAlertEventPayload(
          transaction,
          tenantId,
          {
            score: fraudCheck.score,
            checks: fraudCheck.checks || {},
            flags: [fraudCheck.reason || (blocked ? 'fraud_check_failed' : 'requires_review')],
            requiresReview: fraudCheck.requiresReview,
          },
          blocked,
        ),
      });
    } catch (error) {
      this.logger.error(`Failed to emit fraud alert for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Emit failed transaction event for fraud
   */
  async emitFraudFailure(transaction: Transaction, tenantId: string): Promise<void> {
    try {
      await this.kafkaProducer.emitTransactionFailedEvent({
        payload: createFailedTransactionEventPayload(transaction, tenantId, false, 0),
      });
    } catch (error) {
      this.logger.error(`Failed to emit fraud failure event for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Emit withdrawal rejection event
   */
  async emitWithdrawalRejection(
    transaction: Transaction,
    walletId: string,
    tenantId: string,
  ): Promise<void> {
    try {
      await this.kafkaProducer.emitWithdrawalEvent({
        payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'REJECTED'),
      });
    } catch (error) {
      this.logger.error(`Failed to emit withdrawal rejection event for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Check if this is the user's first successful deposit
   */
  async isFirstDeposit(userId: string): Promise<boolean> {
    const count = await this.transactionRepo.count({
      where: {
        userId,
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.SUCCESS,
      },
    });
    return count <= 1; // Current deposit might already be counted
  }

  private async resolveWalletId(transaction: Transaction): Promise<string | null> {
    let walletId = transaction.metadata?.walletId;

    if (!walletId) {
      const wallets = await this.gammatrixClient.getPlayerWallets(transaction.userId);
      const wallet = wallets.find(
        (w) => w.currency === transaction.currency && w.walletType === 'REAL_MONEY',
      );

      if (wallet) {
        walletId = wallet.id;
        transaction.metadata = { ...transaction.metadata, walletId };
        await this.transactionRepo.save(transaction);
      }
    }

    return walletId;
  }

  private async processSuccessfulDeposit(
    transaction: Transaction,
    walletId: string,
    tenantId: string,
  ): Promise<void> {
    // Credit wallet with FULL amount (operator absorbs fee)
    // Fee is still recorded in transaction for partner-matrix affiliate commission calculation
    await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.amount), {
      transactionId: transaction.id,
      source: 'DEPOSIT',
      providerCode: transaction.provider?.code || 'unknown',
      externalTransactionId: transaction.externalTransactionId,
      description: `Deposit via ${transaction.paymentMethod}`,
      fee: parseFloat(transaction.fee), // Include fee in metadata for tracking
    });

    this.logger.log(`Wallet ${walletId} credited with ${transaction.amount} (fee ${transaction.fee} absorbed by operator)`);

    // Emit Kafka deposit event
    await this.kafkaProducer.emitDepositEvent({
      payload: createDepositEventPayload(transaction, walletId, tenantId, {
        isFirstDeposit: await this.isFirstDeposit(transaction.userId),
      }),
    });
  }

  private async processSuccessfulWithdrawal(
    transaction: Transaction,
    walletId: string,
    tenantId: string,
  ): Promise<void> {
    // Commit reserved funds — deducts from balance + reservedBalance
    if (transaction.metadata?.fundsReserved) {
      const committed = await this.commitWithRetry(
        walletId,
        parseFloat(transaction.amount),
        transaction.id,
        {
          transactionId: transaction.id,
          source: 'WITHDRAWAL',
          providerCode: transaction.metadata?.providerCode || 'unknown',
          externalTransactionId: transaction.externalTransactionId,
          description: `Withdrawal via ${transaction.paymentMethod}`,
        },
      );

      if (committed) {
        transaction.metadata = {
          ...transaction.metadata,
          fundsCommitted: true,
          committedAt: new Date().toISOString(),
        };
        await this.transactionRepo.save(transaction);
      } else {
        // Flag for background reconciliation
        transaction.metadata = {
          ...transaction.metadata,
          commitRequired: true,
          commitFailedAt: new Date().toISOString(),
        };
        await this.transactionRepo.save(transaction);
        this.logger.error(`Failed to commit reserved funds for ${transaction.id}, flagged for reconciliation`);
      }
    }

    await this.kafkaProducer.emitWithdrawalEvent({
      payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'COMPLETED'),
    });
  }

  private async releaseWithdrawalFunds(
    transaction: Transaction,
    walletId: string,
    tenantId: string,
  ): Promise<void> {
    const released = await this.releaseWithRetry(
      walletId,
      parseFloat(transaction.amount),
      transaction.id,
    );

    if (released) {
      // Mark funds as released in transaction metadata
      transaction.metadata = {
        ...transaction.metadata,
        fundsReleased: true,
        releasedAt: new Date().toISOString(),
      };
      await this.transactionRepo.save(transaction);
    } else {
      // Flag for background reconciliation
      transaction.metadata = {
        ...transaction.metadata,
        releaseRequired: true,
        releaseFailedAt: new Date().toISOString(),
      };
      await this.transactionRepo.save(transaction);

      try {
        await this.kafkaProducer.emitTransactionFailedEvent({
          payload: createFailedTransactionEventPayload(transaction, tenantId, false, 0),
        });
      } catch (error) {
        this.logger.error(`Failed to emit transaction failed event for ${transaction.id}: ${error.message}`);
      }
    }

    // Emit withdrawal failed event
    try {
      await this.kafkaProducer.emitWithdrawalEvent({
        payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'FAILED'),
      });
    } catch (error) {
      this.logger.error(`Failed to emit withdrawal event for ${transaction.id}: ${error.message}`);
    }
  }

  private async releaseWithRetry(
    walletId: string,
    amount: number,
    transactionId: string,
    maxRetries = 3,
  ): Promise<boolean> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.gammatrixClient.releaseFunds(walletId, amount);
        this.logger.log(`Released reserved funds for transaction ${transactionId} (attempt ${attempt})`);
        return true;
      } catch (error) {
        this.logger.error(
          `Release attempt ${attempt}/${maxRetries} failed for ${transactionId}: ${error.message}`,
        );
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
    }
    return false;
  }

  private async commitWithRetry(
    walletId: string,
    amount: number,
    transactionId: string,
    metadata: import('@clients/gammatrix-core.client').DebitMetadata,
    maxRetries = 3,
  ): Promise<boolean> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.gammatrixClient.commitReservedFunds(walletId, amount, metadata);
        this.logger.log(`Committed reserved funds for transaction ${transactionId} (attempt ${attempt})`);
        return true;
      } catch (error) {
        this.logger.error(
          `Commit attempt ${attempt}/${maxRetries} failed for ${transactionId}: ${error.message}`,
        );
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
    }
    return false;
  }
}
