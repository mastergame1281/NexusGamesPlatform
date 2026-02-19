import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { APayProvider } from '@modules/providers/integrations/apay.provider';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { EventEmitter2 } from '@nestjs/event-emitter';

@Injectable()
export class APayStatusScheduler implements OnModuleInit {
  private readonly logger = new Logger(APayStatusScheduler.name);
  private isRunning = false;

  // Timeout for pending transactions (30 minutes for A-Pay)
  private readonly pendingTimeoutMs = 30 * 60 * 1000;

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly apayProvider: APayProvider,
    private readonly transactionService: TransactionService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  onModuleInit() {
    this.logger.log('A-Pay Status Scheduler initialized');
  }

  /**
   * Check pending A-Pay transactions every 5 minutes
   * A-Pay transactions typically take longer than Pay2Local
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkPendingTransactions() {
    if (this.isRunning) {
      this.logger.debug('Status check already running, skipping...');
      return;
    }

    this.isRunning = true;

    try {
      // Find pending A-Pay transactions
      const pendingTransactions = await this.transactionRepo.find({
        where: {
          status: In([TransactionStatus.PENDING, TransactionStatus.AUTHORIZED]),
          paymentMethod: 'apay',
          createdAt: MoreThan(new Date(Date.now() - this.pendingTimeoutMs)),
        },
        order: { createdAt: 'ASC' },
        take: 50, // Process max 50 at a time
      });

      if (pendingTransactions.length === 0) {
        return;
      }

      this.logger.log(`Checking status for ${pendingTransactions.length} pending A-Pay transactions`);

      for (const transaction of pendingTransactions) {
        await this.checkTransactionStatus(transaction);
      }
    } catch (error) {
      this.logger.error(`Error checking pending A-Pay transactions: ${error.message}`);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Mark timed out transactions as failed every 10 minutes
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async markTimedOutTransactions() {
    try {
      const timedOutTransactions = await this.transactionRepo.find({
        where: {
          status: In([TransactionStatus.PENDING, TransactionStatus.AUTHORIZED]),
          paymentMethod: 'apay',
          createdAt: LessThan(new Date(Date.now() - this.pendingTimeoutMs)),
        },
        take: 100,
      });

      if (timedOutTransactions.length === 0) {
        return;
      }

      this.logger.log(`Marking ${timedOutTransactions.length} timed out A-Pay transactions as expired`);

      for (const transaction of timedOutTransactions) {
        await this.markTransactionTimedOut(transaction);
      }
    } catch (error) {
      this.logger.error(`Error marking timed out A-Pay transactions: ${error.message}`);
    }
  }

  /**
   * Check single transaction status via A-Pay API
   */
  private async checkTransactionStatus(transaction: Transaction): Promise<void> {
    const orderId = transaction.externalTransactionId || transaction.metadata?.orderId;

    if (!orderId) {
      this.logger.warn(`Transaction ${transaction.id} has no order_id for status check`);
      return;
    }

    try {
      const result = await this.apayProvider.checkPaymentStatus(orderId);

      if (!result.success) {
        this.logger.warn(`Failed to check status for ${transaction.id}: ${result.errorMessage}`);
        return;
      }

      const status = result.status;
      this.logger.debug(`Transaction ${transaction.id} A-Pay status: ${status}`);

      if (status === 'Success') {
        await this.handleTransactionSuccess(transaction, result.data);
      } else if (status === 'Failed') {
        await this.handleTransactionFailed(transaction, result.data);
      }
      // For 'Pending' status, do nothing - will check again next cycle
    } catch (error) {
      this.logger.error(`Error checking A-Pay status for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Handle successful transaction discovered via polling
   */
  private async handleTransactionSuccess(transaction: Transaction, data: any): Promise<void> {
    if (transaction.status === TransactionStatus.SUCCESS) {
      return; // Already processed (likely via webhook)
    }

    this.logger.log(`Transaction ${transaction.id} completed successfully via A-Pay status poll`);

    // Perform wallet operation BEFORE marking transaction as SUCCESS
    if (transaction.type === 'deposit') {
      await this.creditWallet(transaction);
    }

    if (transaction.type === 'withdrawal' && transaction.metadata?.fundsReserved) {
      const committed = await this.commitReservedForWithdrawal(transaction);
      if (!committed) {
        this.logger.warn(`Wallet commit failed for ${transaction.id}, keeping for retry`);
        return;
      }
    }

    // Only mark as SUCCESS after wallet operation succeeds
    transaction.status = TransactionStatus.SUCCESS;
    transaction.completedAt = new Date();
    await this.transactionRepo.save(transaction);

    this.eventEmitter.emit('transaction.status.success', {
      transaction,
      provider: 'apay',
      source: 'status_poll',
    });
  }

  /**
   * Handle failed transaction discovered via polling
   */
  private async handleTransactionFailed(transaction: Transaction, data: any): Promise<void> {
    if (transaction.status === TransactionStatus.FAILED) {
      return; // Already processed
    }

    this.logger.log(`Transaction ${transaction.id} failed via A-Pay status poll`);

    transaction.status = TransactionStatus.FAILED;
    transaction.errorCode = 'APAY_FAILED';
    transaction.errorMessage = data?.message || 'Payment failed';
    await this.transactionRepo.save(transaction);

    // Release funds for failed withdrawals
    if (transaction.type === 'withdrawal' && transaction.metadata?.fundsReserved) {
      await this.releaseFunds(transaction);
    }

    this.eventEmitter.emit('transaction.status.failed', {
      transaction,
      provider: 'apay',
      source: 'status_poll',
    });
  }

  /**
   * Mark transaction as timed out
   */
  private async markTransactionTimedOut(transaction: Transaction): Promise<void> {
    this.logger.log(`A-Pay transaction ${transaction.id} timed out`);

    transaction.status = TransactionStatus.EXPIRED;
    transaction.errorCode = 'TIMEOUT';
    transaction.errorMessage = 'Transaction timed out after 30 minutes';
    await this.transactionRepo.save(transaction);

    // Release funds for timed out withdrawals
    if (transaction.type === 'withdrawal' && transaction.metadata?.fundsReserved) {
      await this.releaseFunds(transaction);
    }

    this.eventEmitter.emit('transaction.status.timeout', {
      transaction,
      provider: 'apay',
    });
  }

  /**
   * Credit wallet after successful deposit
   */
  private async creditWallet(transaction: Transaction): Promise<void> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.warn(`No walletId for transaction ${transaction.id}`);
      return;
    }

    // Idempotency guard: skip if wallet already credited
    if (transaction.metadata?.walletCredited) {
      this.logger.debug(`Wallet already credited for transaction ${transaction.id}, skipping`);
      return;
    }

    try {
      // Credit FULL amount (operator absorbs fee), consistent with all other credit paths
      await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.amount), {
        transactionId: transaction.id,
        source: 'DEPOSIT',
        providerCode: 'apay',
        externalTransactionId: transaction.externalTransactionId,
        description: `Deposit via A-Pay`,
        fee: parseFloat(transaction.fee),
      });

      // Mark as credited to prevent double-crediting
      transaction.metadata = {
        ...transaction.metadata,
        walletCredited: true,
        creditedAt: new Date().toISOString(),
      };
      await this.transactionRepo.save(transaction);

      this.logger.log(`Credited wallet for A-Pay transaction ${transaction.id}`);
    } catch (error) {
      this.logger.error(`Failed to credit wallet for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Commit reserved funds after successful withdrawal (with retry)
   */
  private async commitReservedForWithdrawal(transaction: Transaction, maxRetries = 3): Promise<boolean> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.warn(`No walletId for withdrawal ${transaction.id}`);
      return false;
    }

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        await this.gammatrixClient.commitReservedFunds(walletId, parseFloat(transaction.amount), {
          transactionId: transaction.id,
          source: 'WITHDRAWAL',
          providerCode: 'apay',
          externalTransactionId: transaction.externalTransactionId,
          description: `Withdrawal via A-Pay`,
        });

        transaction.metadata = {
          ...transaction.metadata,
          fundsCommitted: true,
          committedAt: new Date().toISOString(),
        };
        await this.transactionRepo.save(transaction);

        this.logger.log(`Committed reserved funds for A-Pay withdrawal ${transaction.id} (attempt ${attempt})`);
        return true;
      } catch (error) {
        this.logger.error(
          `Commit attempt ${attempt}/${maxRetries} failed for ${transaction.id}: ${error.message}`,
        );
        if (attempt < maxRetries) {
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
    }
    return false;
  }

  /**
   * Release reserved funds for failed withdrawal
   */
  private async releaseFunds(transaction: Transaction): Promise<void> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      return;
    }

    try {
      await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));

      // Clear fundsReserved flag to prevent stale state on late webhooks
      transaction.metadata = {
        ...transaction.metadata,
        fundsReserved: false,
        fundsReleasedAt: new Date().toISOString(),
      };
      await this.transactionRepo.save(transaction);

      this.logger.log(`Released funds for failed A-Pay withdrawal ${transaction.id}`);
    } catch (error) {
      this.logger.error(`Failed to release funds for ${transaction.id}: ${error.message}`);
    }
  }
}
