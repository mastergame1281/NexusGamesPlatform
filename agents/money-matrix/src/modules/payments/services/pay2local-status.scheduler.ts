import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, MoreThan } from 'typeorm';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { Pay2LocalProvider } from '@modules/providers/integrations/pay2local.provider';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';

@Injectable()
export class Pay2LocalStatusScheduler implements OnModuleInit {
  private readonly logger = new Logger(Pay2LocalStatusScheduler.name);
  private isRunning = false;

  // Timeout for pending deposit transactions (30 minutes — H2H manual transfer needs more time)
  private readonly depositTimeoutMs = 30 * 60 * 1000;

  // Timeout for pending withdrawal transactions (24 hours — manual process via Pay2Local)
  private readonly withdrawalTimeoutMs = 24 * 60 * 60 * 1000;

  // All payment methods that route through Pay2Local gateway
  private readonly pay2localMethods = ['pay2local', 'bkash', 'nagad', 'rocket', 'upay'];

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly pay2localProvider: Pay2LocalProvider,
    private readonly transactionService: TransactionService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly eventEmitter: EventEmitter2,
    private readonly providerFactory: PaymentProviderFactory,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  onModuleInit() {
    this.logger.log('Pay2Local Status Scheduler initialized');
  }

  /**
   * Check pending Pay2Local transactions every 30 seconds
   */
  @Cron(CronExpression.EVERY_30_SECONDS)
  async checkPendingTransactions() {
    if (this.isRunning) {
      this.logger.debug('Status check already running, skipping...');
      return;
    }

    this.isRunning = true;

    try {
      // Find pending transactions for all Pay2Local-routed payment methods
      // bkash, nagad, rocket, upay all route through Pay2Local gateway
      // Use withdrawal timeout (longer) as the window to catch both deposits and withdrawals
      const pendingTransactions = await this.transactionRepo.find({
        where: {
          status: In([TransactionStatus.PENDING, TransactionStatus.AUTHORIZED]),
          paymentMethod: In(this.pay2localMethods),
          createdAt: MoreThan(new Date(Date.now() - this.withdrawalTimeoutMs)),
        },
        order: { createdAt: 'ASC' },
        take: 50, // Process max 50 at a time
      });

      if (pendingTransactions.length === 0) {
        return;
      }

      this.logger.log(`Checking status for ${pendingTransactions.length} pending Pay2Local transactions`);

      for (const transaction of pendingTransactions) {
        await this.checkTransactionStatus(transaction);
      }
    } catch (error) {
      this.logger.error(`Error checking pending transactions: ${error.message}`);
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Mark timed out transactions as expired every 5 minutes.
   * Deposits timeout after 15 minutes, withdrawals after 24 hours (manual process).
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async markTimedOutTransactions() {
    try {
      // Timeout deposits after 15 minutes
      const timedOutDeposits = await this.transactionRepo.find({
        where: {
          status: In([TransactionStatus.PENDING, TransactionStatus.AUTHORIZED]),
          paymentMethod: In(this.pay2localMethods),
          type: 'deposit' as any,
          createdAt: LessThan(new Date(Date.now() - this.depositTimeoutMs)),
        },
        take: 100,
      });

      // Timeout withdrawals after 24 hours (Pay2Local manual process takes longer)
      const timedOutWithdrawals = await this.transactionRepo.find({
        where: {
          status: In([TransactionStatus.PENDING, TransactionStatus.AUTHORIZED]),
          paymentMethod: In(this.pay2localMethods),
          type: 'withdrawal' as any,
          createdAt: LessThan(new Date(Date.now() - this.withdrawalTimeoutMs)),
        },
        take: 100,
      });

      const timedOutTransactions = [...timedOutDeposits, ...timedOutWithdrawals];

      if (timedOutTransactions.length === 0) {
        return;
      }

      this.logger.log(
        `Marking ${timedOutTransactions.length} timed out Pay2Local transactions as expired ` +
        `(${timedOutDeposits.length} deposits, ${timedOutWithdrawals.length} withdrawals)`,
      );

      for (const transaction of timedOutTransactions) {
        await this.markTransactionTimedOut(transaction);
      }
    } catch (error) {
      this.logger.error(`Error marking timed out transactions: ${error.message}`);
    }
  }

  /**
   * Check single transaction status
   */
  private async checkTransactionStatus(transaction: Transaction): Promise<void> {
    // Use externalTransactionId first, then fall back to metadata.actionData.requestId (set during initiation)
    const requestId = transaction.externalTransactionId || transaction.metadata?.actionData?.requestId;

    if (!requestId) {
      this.logger.warn(`Transaction ${transaction.id} has no request_id for status check`);
      return;
    }

    try {
      // Fetch tenant-specific provider - required for multi-tenant isolation
      if (!transaction.tenantId) {
        this.logger.error(`Transaction ${transaction.id} has no tenantId, cannot check status`);
        return;
      }

      let tenantProvider: Pay2LocalProvider;
      try {
        tenantProvider = await this.providerFactory.createProvider<Pay2LocalProvider>(
          transaction.tenantId,
          'pay2local',
        );
      } catch (e) {
        this.logger.error(`No Pay2Local credentials configured for tenant ${transaction.tenantId}, skipping status check`);
        return;
      }

      const result = await tenantProvider.checkPaymentStatus(requestId, 'BDT');

      if (!result.success) {
        this.logger.warn(`Failed to check status for ${transaction.id}: ${result.errorMessage}`);
        return;
      }

      const status = result.status;
      this.logger.debug(`Transaction ${transaction.id} status: ${status}`);

      if (status === 'Approved' || status === 'Success' || status === 'Completed') {
        await this.handleTransactionSuccess(transaction, result.data);
      } else if (status === 'Rejected' || status === 'Failed' || status === 'Cancelled') {
        await this.handleTransactionFailed(transaction, result.data);
      }
      // 'Pending' and 'Incomplete' — user hasn't finished yet, check again next cycle
    } catch (error) {
      this.logger.error(`Error checking status for ${transaction.id}: ${error.message}`);
    }
  }

  /**
   * Handle successful transaction
   */
  private async handleTransactionSuccess(transaction: Transaction, data: any): Promise<void> {
    if (transaction.status === TransactionStatus.SUCCESS) {
      return; // Already processed
    }

    this.logger.log(`Transaction ${transaction.id} completed successfully via status poll`);

    // Perform wallet operation BEFORE marking transaction as SUCCESS
    if (transaction.type === 'deposit') {
      const credited = await this.creditWallet(transaction);
      if (!credited) {
        this.logger.warn(`Wallet credit failed for ${transaction.id}, keeping AUTHORIZED for retry`);
        return;
      }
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
      provider: 'pay2local',
      source: 'status_poll',
    });

    // Notify player via Knock (email + SMS + in-app)
    await this.notifyPlayer(transaction, transaction.type === 'deposit' ? 'money.deposit.completed' : 'money.withdrawal.approved');
  }

  /**
   * Handle failed transaction
   */
  private async handleTransactionFailed(transaction: Transaction, data: any): Promise<void> {
    if (transaction.status === TransactionStatus.FAILED) {
      return; // Already processed
    }

    this.logger.log(`Transaction ${transaction.id} failed via status poll`);

    transaction.status = TransactionStatus.FAILED;
    transaction.errorCode = 'PAY2LOCAL_FAILED';
    transaction.errorMessage = data?.notes || 'Payment rejected';
    await this.transactionRepo.save(transaction);

    // Release funds for failed withdrawals
    if (transaction.type === 'withdrawal' && transaction.metadata?.fundsReserved) {
      await this.releaseFunds(transaction);
    }

    this.eventEmitter.emit('transaction.status.failed', {
      transaction,
      provider: 'pay2local',
      source: 'status_poll',
    });

    // Notify player of failure
    if (transaction.type === 'withdrawal') {
      await this.notifyPlayer(transaction, 'money.withdrawal.rejected');
    }
  }

  /**
   * Mark transaction as timed out
   */
  private async markTransactionTimedOut(transaction: Transaction): Promise<void> {
    const timeoutLabel = transaction.type === 'withdrawal' ? '24 hours' : '15 minutes';
    this.logger.log(`Transaction ${transaction.id} (${transaction.type}) timed out after ${timeoutLabel}`);

    transaction.status = TransactionStatus.EXPIRED;
    transaction.errorCode = 'TIMEOUT';
    transaction.errorMessage = `Transaction timed out after ${timeoutLabel}`;
    await this.transactionRepo.save(transaction);

    // Release funds for timed out withdrawals and clear fundsReserved flag
    if (transaction.type === 'withdrawal' && transaction.metadata?.fundsReserved) {
      await this.releaseFunds(transaction);
      // Clear fundsReserved so late webhooks know funds are no longer reserved
      transaction.metadata = { ...transaction.metadata, fundsReserved: false, fundsReleasedAt: new Date().toISOString() };
      await this.transactionRepo.save(transaction);
    }

    this.eventEmitter.emit('transaction.status.timeout', {
      transaction,
      provider: 'pay2local',
    });
  }

  /**
   * Credit wallet after successful deposit
   */
  private async creditWallet(transaction: Transaction): Promise<boolean> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.warn(`No walletId for transaction ${transaction.id}`);
      return false;
    }

    // Idempotency guard: skip if wallet was already credited (same check as webhook-helper)
    if (transaction.metadata?.walletCredited) {
      this.logger.warn(`Wallet already credited for ${transaction.id}, skipping`);
      return true;
    }

    try {
      // Credit wallet with FULL amount (operator absorbs fee)
      // Fee is still recorded in transaction for partner-matrix affiliate commission calculation
      await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.amount), {
        transactionId: transaction.id,
        source: 'DEPOSIT',
        providerCode: 'pay2local',
        externalTransactionId: transaction.externalTransactionId,
        description: `Deposit via ${transaction.paymentMethod}`,
        fee: parseFloat(transaction.fee),
      });

      // Mark as credited to prevent duplicate wallet credits on retry
      transaction.metadata = {
        ...transaction.metadata,
        walletCredited: true,
        walletCreditedAt: new Date().toISOString(),
        walletCreditSource: 'status_poll',
      };
      await this.transactionRepo.save(transaction);

      this.logger.log(`Credited wallet for transaction ${transaction.id} (fee ${transaction.fee} absorbed by operator)`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to credit wallet for ${transaction.id}: ${error.message}`);
      return false;
    }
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
      this.logger.log(`Released funds for failed withdrawal ${transaction.id}`);
    } catch (error) {
      this.logger.error(`Failed to release funds for ${transaction.id}: ${error.message}`);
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
          providerCode: 'pay2local',
          externalTransactionId: transaction.externalTransactionId,
          description: `Withdrawal via ${transaction.paymentMethod}`,
        });

        transaction.metadata = {
          ...transaction.metadata,
          fundsCommitted: true,
          committedAt: new Date().toISOString(),
        };
        await this.transactionRepo.save(transaction);

        this.logger.log(`Committed reserved funds for withdrawal ${transaction.id} (attempt ${attempt})`);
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
   * Send player notification via Kafka → notification-gateway → Knock (email + SMS + in-app)
   */
  private async notifyPlayer(transaction: Transaction, topic: string): Promise<void> {
    try {
      await this.kafkaProducer.emit(topic, transaction.id, {
        playerId: transaction.userId,
        amount: transaction.amount,
        currency: transaction.currency,
        transactionId: transaction.id,
        method: transaction.paymentMethod,
        tenantId: transaction.tenantId || transaction.metadata?.tenantId,
      });
      this.logger.log(`Notification sent for ${transaction.id} → ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to send notification for ${transaction.id}: ${error.message}`);
    }
  }
}
