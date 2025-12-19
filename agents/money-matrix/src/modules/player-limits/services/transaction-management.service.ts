import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface CancellationResult {
  cancelledCount: number;
  cancelledTransactionIds: string[];
  errors: Array<{ transactionId: string; error: string }>;
}

@Injectable()
export class TransactionManagementService {
  private readonly logger = new Logger(TransactionManagementService.name);

  // Statuses that can be cancelled
  private readonly CANCELLABLE_STATUSES = [
    TransactionStatus.PENDING,
    TransactionStatus.PROCESSING,
    TransactionStatus.AUTHORIZED,
  ];

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Cancel all pending transactions for a player
   */
  async cancelPendingTransactions(
    playerId: string,
    tenantId: string,
    reason: string,
  ): Promise<CancellationResult> {
    const result: CancellationResult = {
      cancelledCount: 0,
      cancelledTransactionIds: [],
      errors: [],
    };

    // Find all cancellable transactions for this player
    const pendingTransactions = await this.transactionRepo.find({
      where: {
        userId: playerId,
        tenantId,
        status: In(this.CANCELLABLE_STATUSES),
      },
    });

    if (pendingTransactions.length === 0) {
      this.logger.log(`No pending transactions to cancel for player ${playerId}`);
      return result;
    }

    this.logger.log(`Found ${pendingTransactions.length} pending transactions to cancel for player ${playerId}`);

    for (const transaction of pendingTransactions) {
      try {
        await this.cancelTransaction(transaction, reason);
        result.cancelledCount++;
        result.cancelledTransactionIds.push(transaction.id);
      } catch (error) {
        this.logger.error(`Failed to cancel transaction ${transaction.id}: ${error.message}`);
        result.errors.push({
          transactionId: transaction.id,
          error: error.message,
        });
      }
    }

    this.logger.log(`Cancelled ${result.cancelledCount} transactions for player ${playerId}`);

    // Emit event for cancelled transactions
    if (result.cancelledCount > 0) {
      this.eventEmitter.emit('transactions.cancelled', {
        playerId,
        tenantId,
        reason,
        transactionIds: result.cancelledTransactionIds,
        cancelledAt: new Date().toISOString(),
      });
    }

    return result;
  }

  /**
   * Cancel a single transaction
   */
  async cancelTransaction(transaction: Transaction, reason: string): Promise<Transaction> {
    if (!this.CANCELLABLE_STATUSES.includes(transaction.status)) {
      throw new Error(`Transaction ${transaction.id} cannot be cancelled (status: ${transaction.status})`);
    }

    const previousStatus = transaction.status;

    transaction.status = TransactionStatus.CANCELLED;
    transaction.errorCode = 'PLAYER_SUSPENDED';
    transaction.errorMessage = reason;
    transaction.completedAt = new Date();
    transaction.metadata = {
      ...transaction.metadata,
      cancellationReason: reason,
      cancelledAt: new Date().toISOString(),
      previousStatus,
    };

    const saved = await this.transactionRepo.save(transaction);

    this.logger.log(`Cancelled transaction ${transaction.id} (was: ${previousStatus})`);

    // Emit event for single transaction cancellation
    this.eventEmitter.emit('transaction.cancelled', {
      transactionId: transaction.id,
      playerId: transaction.userId,
      tenantId: transaction.tenantId,
      previousStatus,
      reason,
      cancelledAt: new Date().toISOString(),
    });

    return saved;
  }

  /**
   * Get pending transactions count for a player
   */
  async getPendingTransactionsCount(playerId: string, tenantId: string): Promise<number> {
    return this.transactionRepo.count({
      where: {
        userId: playerId,
        tenantId,
        status: In(this.CANCELLABLE_STATUSES),
      },
    });
  }

  /**
   * Get pending transactions for a player
   */
  async getPendingTransactions(playerId: string, tenantId: string): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        userId: playerId,
        tenantId,
        status: In(this.CANCELLABLE_STATUSES),
      },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check if player has any pending transactions
   */
  async hasPendingTransactions(playerId: string, tenantId: string): Promise<boolean> {
    const count = await this.getPendingTransactionsCount(playerId, tenantId);
    return count > 0;
  }

  /**
   * Block new payment operations for player (updates transaction attempts)
   */
  async blockPaymentOperations(playerId: string, tenantId: string, reason: string): Promise<void> {
    // This is handled via the PlayerLimitsService (status = SUSPENDED)
    // But we emit an event for any services that need to know
    this.eventEmitter.emit('player.payments.blocked', {
      playerId,
      tenantId,
      reason,
      blockedAt: new Date().toISOString(),
    });

    this.logger.warn(`Payment operations blocked for player ${playerId}: ${reason}`);
  }

  /**
   * Get recent transactions for audit
   */
  async getRecentTransactions(
    playerId: string,
    tenantId: string,
    limit = 50,
  ): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        userId: playerId,
        tenantId,
      },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
