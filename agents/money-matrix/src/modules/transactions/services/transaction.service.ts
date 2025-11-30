import { Injectable, BadRequestException, NotFoundException, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus, TransactionType } from '../entities/transaction.entity';
import { CreateTransactionDto, UpdateTransactionStatusDto } from '../dto/create-transaction.dto';
import { FraudService } from '@modules/fraud/services/fraud.service';
import { RoutingService } from '@modules/routing/services/routing.service';
import { ProviderService } from '@modules/providers/services/provider.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import {
  createDepositEventPayload,
  createWithdrawalEventPayload,
  createFailedTransactionEventPayload,
  createFraudAlertEventPayload,
} from '@common/kafka/events';
import { createHash } from 'crypto';
import Decimal from 'decimal.js';

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly fraudService: FraudService,
    private readonly routingService: RoutingService,
    private readonly providerService: ProviderService,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
    private readonly gammatrixClient: GammatrixCoreClient,
  ) {}

  async createTransaction(dto: CreateTransactionDto, idempotencyKey?: string): Promise<Transaction> {
    // Generate or use provided idempotency key
    const effectiveIdempotencyKey = idempotencyKey || this.generateIdempotencyKey(dto);

    // Check for duplicate transaction
    const existing = await this.checkIdempotency(effectiveIdempotencyKey);
    if (existing) {
      this.logger.log(`Returning existing transaction for idempotency key: ${effectiveIdempotencyKey}`);
      return existing;
    }

    // Check for recent duplicates (time-window based)
    const recentDuplicate = await this.checkRecentDuplicate(dto);
    if (recentDuplicate) {
      throw new ConflictException({
        message: 'Potential duplicate transaction detected within the last 5 minutes',
        existingTransactionId: recentDuplicate.id,
        status: recentDuplicate.status,
        createdAt: recentDuplicate.createdAt,
      });
    }

    // Calculate fees
    const fee = await this.calculateFee(dto.amount, dto.paymentMethod);
    const netAmount = new Decimal(dto.amount).minus(fee).toString();

    const transaction = this.transactionRepo.create({
      userId: dto.userId,
      type: dto.type,
      amount: dto.amount.toString(),
      currency: dto.currency,
      fee: fee.toString(),
      netAmount,
      paymentMethod: dto.paymentMethod,
      paymentDetails: dto.paymentDetails,
      userIp: dto.userIp,
      userAgent: dto.userAgent,
      deviceFingerprint: dto.deviceFingerprint,
      metadata: dto.metadata,
      status: TransactionStatus.PENDING,
      idempotencyKey: effectiveIdempotencyKey,
    });

    const saved = await this.transactionRepo.save(transaction);

    this.eventEmitter.emit('transaction.created', saved);

    return saved;
  }

  /**
   * Generate idempotency key from transaction data
   */
  private generateIdempotencyKey(dto: CreateTransactionDto): string {
    const keyData = {
      userId: dto.userId,
      amount: dto.amount.toFixed(8),
      currency: dto.currency,
      paymentMethod: dto.paymentMethod,
      type: dto.type,
      timestamp: Math.floor(Date.now() / 60000), // 1-minute window
    };

    return createHash('sha256')
      .update(JSON.stringify(keyData))
      .digest('hex');
  }

  /**
   * Check if transaction with idempotency key exists
   */
  private async checkIdempotency(idempotencyKey: string): Promise<Transaction | null> {
    return this.transactionRepo.findOne({
      where: { idempotencyKey },
    });
  }

  /**
   * Check for recent duplicate transactions (5-minute window)
   */
  private async checkRecentDuplicate(dto: CreateTransactionDto): Promise<Transaction | null> {
    const windowStart = new Date();
    windowStart.setMinutes(windowStart.getMinutes() - 5);

    return this.transactionRepo
      .createQueryBuilder('t')
      .where('t.userId = :userId', { userId: dto.userId })
      .andWhere('t.amount = :amount', { amount: dto.amount.toString() })
      .andWhere('t.currency = :currency', { currency: dto.currency })
      .andWhere('t.paymentMethod = :paymentMethod', { paymentMethod: dto.paymentMethod })
      .andWhere('t.type = :type', { type: dto.type })
      .andWhere('t.createdAt >= :windowStart', { windowStart })
      .andWhere('t.status != :failed', { failed: TransactionStatus.FAILED })
      .orderBy('t.createdAt', 'DESC')
      .getOne();
  }

  async processTransaction(transactionId: string, tenantId?: string): Promise<Transaction> {
    const transaction = await this.findById(transactionId);

    if (transaction.status !== TransactionStatus.PENDING) {
      throw new BadRequestException('Transaction already processed');
    }

    // Get tenant ID from transaction metadata or parameter
    const effectiveTenantId = tenantId || transaction.metadata?.tenantId || 'default';
    let cascadeAttempted = false;
    let providersAttempted = 0;

    // Update status to processing
    await this.updateStatus(transactionId, TransactionStatus.PROCESSING);

    try {
      // 1. Fraud check
      const fraudCheck = await this.fraudService.checkTransaction(transaction);

      if (!fraudCheck.passed) {
        await this.updateStatus(transactionId, TransactionStatus.FAILED);
        transaction.errorMessage = 'Failed fraud check';
        transaction.errorCode = 'FRAUD_DETECTED';
        transaction.fraudScore = fraudCheck.score;
        transaction.isFlagged = true;
        transaction.flaggedReason = fraudCheck.reason || 'Unknown reason';
        await this.transactionRepo.save(transaction);

        // Emit fraud alert to Kafka
        await this.kafkaProducer.emitFraudAlert({
          payload: createFraudAlertEventPayload(
            transaction,
            effectiveTenantId,
            {
              score: fraudCheck.score,
              checks: (fraudCheck as any).checks || {},
              flags: [(fraudCheck as any).reason || 'fraud_check_failed'],
              requiresReview: fraudCheck.requiresReview,
            },
            true,
          ),
        });

        // Emit failed transaction event
        await this.kafkaProducer.emitTransactionFailedEvent({
          payload: createFailedTransactionEventPayload(
            transaction,
            effectiveTenantId,
            false,
            0,
          ),
        });

        this.eventEmitter.emit('transaction.failed', transaction);
        return transaction;
      }

      // Check if fraud score requires review but passed
      if (fraudCheck.requiresReview) {
        await this.kafkaProducer.emitFraudAlert({
          payload: createFraudAlertEventPayload(
            transaction,
            effectiveTenantId,
            {
              score: fraudCheck.score,
              checks: (fraudCheck as any).checks || {},
              flags: ['requires_review'],
              requiresReview: true,
            },
            false,
          ),
        });
      }

      // Update fraud score
      transaction.fraudScore = fraudCheck.score;
      await this.transactionRepo.save(transaction);

      // 2. Get best provider via routing engine
      const provider = await this.routingService.selectProvider(transaction);

      if (!provider) {
        throw new Error('No suitable provider found');
      }

      transaction.providerId = provider.id;
      await this.transactionRepo.save(transaction);
      providersAttempted = 1;

      // 3. Process with provider
      const result = await this.providerService.processPayment(transaction, provider);

      if (result.success) {
        transaction.externalTransactionId = result.externalId || '';

        // Check if this is a redirect-based payment (e.g., Pay2Local, 3DS)
        if (result.redirectUrl) {
          // Payment initiated but requires user action (redirect to complete)
          transaction.status = TransactionStatus.AUTHORIZED;
          transaction.metadata = {
            ...transaction.metadata,
            redirectUrl: result.redirectUrl,
            actionType: 'redirect',
            actionData: result.metadata,
          };
          this.logger.log(`Transaction ${transaction.id} requires redirect: ${result.redirectUrl}`);
        } else {
          // Immediate completion (no redirect required)
          transaction.status = TransactionStatus.SUCCESS;
          transaction.completedAt = new Date();
        }
      } else {
        // Try cascading to next provider
        cascadeAttempted = true;
        const cascadeResult = await this.cascadeToNextProvider(transaction);
        if (cascadeResult) {
          transaction.status = TransactionStatus.SUCCESS;
          transaction.externalTransactionId = cascadeResult.externalId || '';
          transaction.completedAt = new Date();
          providersAttempted = cascadeResult.providersAttempted || providersAttempted + 1;
        } else {
          transaction.status = TransactionStatus.FAILED;
          transaction.errorCode = result.errorCode || 'UNKNOWN_ERROR';
          transaction.errorMessage = result.errorMessage || 'Unknown error occurred';
        }
      }

      transaction.processedAt = new Date();
      const updated = await this.transactionRepo.save(transaction);

      // 4. Post-processing based on result
      if (transaction.status === TransactionStatus.SUCCESS) {
        await this.handleSuccessfulTransaction(updated, effectiveTenantId);
        this.eventEmitter.emit('transaction.success', updated);
      } else if (transaction.status === TransactionStatus.AUTHORIZED) {
        // Redirect-based payment - don't credit wallet yet, wait for webhook
        this.logger.log(`Transaction ${updated.id} authorized, awaiting user redirect completion`);
        this.eventEmitter.emit('transaction.authorized', updated);
      } else {
        await this.handleFailedTransaction(updated, effectiveTenantId, cascadeAttempted, providersAttempted);
        this.eventEmitter.emit('transaction.failed', updated);
      }

      return updated;
    } catch (error) {
      this.logger.error(`Transaction processing failed: ${error.message}`, error.stack);

      await this.updateStatus(transactionId, TransactionStatus.FAILED);
      transaction.errorMessage = error.message;
      transaction.errorCode = 'PROCESSING_ERROR';
      await this.transactionRepo.save(transaction);

      await this.handleFailedTransaction(transaction, effectiveTenantId, cascadeAttempted, providersAttempted);

      this.eventEmitter.emit('transaction.failed', transaction);
      throw error;
    }
  }

  /**
   * Handle successful transaction - credit wallet and emit events
   */
  private async handleSuccessfulTransaction(
    transaction: Transaction,
    tenantId: string,
  ): Promise<void> {
    this.logger.log(`Handling successful ${transaction.type} transaction: ${transaction.id}`);

    try {
      // Get or determine wallet ID
      let walletId = transaction.metadata?.walletId;

      if (!walletId) {
        // Find wallet by user ID and currency
        const wallets = await this.gammatrixClient.getPlayerWallets(transaction.userId);
        const wallet = wallets.find(
          (w) => w.currency === transaction.currency && w.walletType === 'REAL_MONEY',
        );

        if (wallet) {
          walletId = wallet.id;
          // Store for future reference
          transaction.metadata = { ...transaction.metadata, walletId };
          await this.transactionRepo.save(transaction);
        }
      }

      if (transaction.type === TransactionType.DEPOSIT && walletId) {
        // Credit wallet in Gammatrix Core
        await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.netAmount), {
          transactionId: transaction.id,
          source: 'DEPOSIT',
          providerCode: transaction.provider?.code || 'unknown',
          externalTransactionId: transaction.externalTransactionId,
          description: `Deposit via ${transaction.paymentMethod}`,
        });

        this.logger.log(`Wallet ${walletId} credited with ${transaction.netAmount}`);

        // Emit Kafka deposit event
        await this.kafkaProducer.emitDepositEvent({
          payload: createDepositEventPayload(transaction, walletId, tenantId, {
            isFirstDeposit: await this.isFirstDeposit(transaction.userId),
          }),
        });
      } else if (transaction.type === TransactionType.WITHDRAWAL && walletId) {
        // For withdrawals, funds should have been reserved - now they're released
        // The actual payout is handled by the provider

        // Emit Kafka withdrawal event
        await this.kafkaProducer.emitWithdrawalEvent({
          payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'COMPLETED'),
        });
      }
    } catch (error) {
      this.logger.error(`Failed to handle successful transaction: ${error.message}`, error.stack);
      // Don't throw - the payment was successful, just log the error
      // This should be handled by a reconciliation process
    }
  }

  /**
   * Handle failed transaction - emit events and release reserved funds if needed
   */
  private async handleFailedTransaction(
    transaction: Transaction,
    tenantId: string,
    cascadeAttempted: boolean,
    providersAttempted: number,
  ): Promise<void> {
    this.logger.log(`Handling failed ${transaction.type} transaction: ${transaction.id}`);

    try {
      const walletId = transaction.metadata?.walletId;

      // Emit failed transaction event
      await this.kafkaProducer.emitTransactionFailedEvent({
        payload: createFailedTransactionEventPayload(
          transaction,
          tenantId,
          cascadeAttempted,
          providersAttempted,
        ),
      });

      // If withdrawal failed, release reserved funds
      if (transaction.type === TransactionType.WITHDRAWAL && walletId) {
        try {
          await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));
          this.logger.log(`Released reserved funds for failed withdrawal: ${transaction.id}`);
        } catch (releaseError) {
          this.logger.error(`Failed to release funds: ${releaseError.message}`);
        }

        // Emit withdrawal failed event
        await this.kafkaProducer.emitWithdrawalEvent({
          payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'FAILED'),
        });
      }
    } catch (error) {
      this.logger.error(`Failed to handle failed transaction: ${error.message}`, error.stack);
    }
  }

  /**
   * Check if this is the user's first successful deposit
   */
  private async isFirstDeposit(userId: string): Promise<boolean> {
    const count = await this.transactionRepo.count({
      where: {
        userId,
        type: TransactionType.DEPOSIT,
        status: TransactionStatus.SUCCESS,
      },
    });
    return count <= 1; // Current deposit might already be counted
  }

  private async cascadeToNextProvider(transaction: Transaction): Promise<any> {
    const alternativeProviders = await this.routingService.getCascadeProviders(transaction);

    for (const provider of alternativeProviders) {
      try {
        const result = await this.providerService.processPayment(transaction, provider);
        if (result.success) {
          transaction.providerId = provider.id;
          return result;
        }
      } catch (error) {
        continue;
      }
    }

    return null;
  }

  async updateStatus(transactionId: string, status: TransactionStatus): Promise<void> {
    await this.transactionRepo.update(transactionId, { status });
  }

  async findById(id: string): Promise<Transaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id },
      relations: ['provider']
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return transaction;
  }

  async findAll(limit = 50, offset = 0): Promise<{ transactions: Transaction[]; total: number }> {
    const [transactions, total] = await this.transactionRepo.findAndCount({
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
      relations: ['provider']
    });

    return { transactions, total };
  }

  async findByUserId(userId: string, limit = 50): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      relations: ['provider']
    });
  }

  async getUserTransactionStats(userId: string): Promise<any> {
    const transactions = await this.findByUserId(userId, 1000);

    const totalDeposits = transactions
      .filter(t => t.type === 'deposit' && t.status === TransactionStatus.SUCCESS)
      .reduce((sum, t) => sum.plus(t.amount), new Decimal(0));

    const totalWithdrawals = transactions
      .filter(t => t.type === 'withdrawal' && t.status === TransactionStatus.SUCCESS)
      .reduce((sum, t) => sum.plus(t.amount), new Decimal(0));

    return {
      totalDeposits: totalDeposits.toString(),
      totalWithdrawals: totalWithdrawals.toString(),
      netBalance: totalDeposits.minus(totalWithdrawals).toString(),
      transactionCount: transactions.length,
      successRate: transactions.filter(t => t.status === TransactionStatus.SUCCESS).length / transactions.length
    };
  }

  private async calculateFee(amount: number, paymentMethod: string): Promise<Decimal> {
    // Simple fee calculation - can be made more complex
    const feePercent = 0.029; // 2.9%
    const feeFixed = 0.30;

    return new Decimal(amount).times(feePercent).plus(feeFixed);
  }

  /**
   * Refund a completed transaction (full or partial)
   */
  async refundTransaction(
    transactionId: string,
    amount?: number,
    reason?: string,
    tenantId?: string,
  ): Promise<Transaction> {
    const transaction = await this.findById(transactionId);

    if (transaction.status !== TransactionStatus.SUCCESS) {
      throw new BadRequestException('Only successful transactions can be refunded');
    }

    if (transaction.type !== TransactionType.DEPOSIT) {
      throw new BadRequestException('Only deposit transactions can be refunded');
    }

    // Check if already refunded
    const existingRefund = await this.transactionRepo.findOne({
      where: {
        metadata: { originalTransactionId: transactionId } as any,
        type: TransactionType.REFUND,
      },
    });

    if (existingRefund) {
      throw new BadRequestException('Transaction has already been refunded');
    }

    const refundAmount = amount || parseFloat(transaction.netAmount);
    const maxRefundable = parseFloat(transaction.netAmount);

    if (refundAmount > maxRefundable) {
      throw new BadRequestException(
        `Refund amount cannot exceed original amount of ${maxRefundable}`,
      );
    }

    const effectiveTenantId = tenantId || transaction.metadata?.tenantId || 'default';
    const walletId = transaction.metadata?.walletId;

    // Create refund transaction
    const refundTransaction = this.transactionRepo.create({
      userId: transaction.userId,
      type: TransactionType.REFUND,
      amount: refundAmount.toString(),
      currency: transaction.currency,
      fee: '0',
      netAmount: refundAmount.toString(),
      paymentMethod: transaction.paymentMethod,
      providerId: transaction.providerId,
      status: TransactionStatus.PROCESSING,
      metadata: {
        originalTransactionId: transactionId,
        reason: reason || 'Customer refund request',
        tenantId: effectiveTenantId,
        walletId,
      },
    });

    const savedRefund = await this.transactionRepo.save(refundTransaction);

    try {
      // Debit the wallet
      if (walletId) {
        await this.gammatrixClient.debitWallet(walletId, refundAmount, {
          transactionId: savedRefund.id,
          source: 'REFUND',
          providerCode: transaction.provider?.code || 'unknown',
          description: `Refund for transaction ${transactionId}`,
        });
      }

      // Process refund with provider
      const provider = await this.providerService.getProviderById(transaction.providerId);
      const result = await this.providerService.processRefund(transaction, provider, refundAmount);

      if (result.success) {
        savedRefund.status = TransactionStatus.SUCCESS;
        savedRefund.externalTransactionId = result.externalId || '';
        savedRefund.completedAt = new Date();

        // Mark original transaction as refunded
        transaction.metadata = {
          ...transaction.metadata,
          refunded: true,
          refundTransactionId: savedRefund.id,
          refundAmount: refundAmount,
          refundReason: reason,
        };
        await this.transactionRepo.save(transaction);
      } else {
        // Refund failed - re-credit wallet
        if (walletId) {
          await this.gammatrixClient.creditWallet(walletId, refundAmount, {
            transactionId: savedRefund.id,
            source: 'REFUND_REVERSAL',
            description: 'Refund failed - reverting debit',
          });
        }
        savedRefund.status = TransactionStatus.FAILED;
        savedRefund.errorCode = result.errorCode || 'REFUND_FAILED';
        savedRefund.errorMessage = result.errorMessage || 'Refund processing failed';
      }

      savedRefund.processedAt = new Date();
      await this.transactionRepo.save(savedRefund);

      this.logger.log(
        `Refund ${savedRefund.id} for transaction ${transactionId}: ${savedRefund.status}`,
      );

      this.eventEmitter.emit('transaction.refund', savedRefund);

      return savedRefund;
    } catch (error) {
      this.logger.error(`Refund processing failed: ${error.message}`, error.stack);

      savedRefund.status = TransactionStatus.FAILED;
      savedRefund.errorCode = 'PROCESSING_ERROR';
      savedRefund.errorMessage = error.message;
      await this.transactionRepo.save(savedRefund);

      throw error;
    }
  }

  /**
   * Cancel a pending transaction
   */
  async cancelTransaction(transactionId: string, reason?: string): Promise<Transaction> {
    const transaction = await this.findById(transactionId);

    if (transaction.status !== TransactionStatus.PENDING) {
      throw new BadRequestException('Only pending transactions can be cancelled');
    }

    const walletId = transaction.metadata?.walletId;

    // If withdrawal with reserved funds, release them
    if (transaction.type === TransactionType.WITHDRAWAL && walletId) {
      try {
        await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));
        this.logger.log(`Released reserved funds for cancelled withdrawal: ${transactionId}`);
      } catch (error) {
        this.logger.error(`Failed to release funds on cancel: ${error.message}`);
        // Continue with cancellation even if release fails
      }
    }

    transaction.status = TransactionStatus.CANCELLED;
    transaction.metadata = {
      ...transaction.metadata,
      cancelledAt: new Date().toISOString(),
      cancelReason: reason || 'User requested cancellation',
    };

    const updated = await this.transactionRepo.save(transaction);

    this.eventEmitter.emit('transaction.cancelled', updated);
    this.logger.log(`Transaction ${transactionId} cancelled: ${reason || 'No reason provided'}`);

    return updated;
  }

  /**
   * Get pending withdrawals for admin approval
   */
  async getPendingWithdrawals(limit = 50, offset = 0) {
    const [data, total] = await this.transactionRepo.findAndCount({
      where: {
        type: TransactionType.WITHDRAWAL,
        status: TransactionStatus.PENDING,
      },
      order: { createdAt: 'ASC' },
      take: limit,
      skip: offset,
      relations: ['provider'],
    });

    return { data, total, limit, offset };
  }

  /**
   * Update withdrawal status (approve/reject)
   */
  async updateWithdrawalStatus(
    transactionId: string,
    status: 'APPROVED' | 'REJECTED',
    approvedBy: string,
    reason?: string,
  ): Promise<Transaction> {
    const transaction = await this.findById(transactionId);

    if (transaction.type !== TransactionType.WITHDRAWAL) {
      throw new BadRequestException('Transaction is not a withdrawal');
    }

    if (transaction.status !== TransactionStatus.PENDING) {
      throw new BadRequestException('Only pending withdrawals can be approved/rejected');
    }

    const tenantId = transaction.metadata?.tenantId || 'default';
    const walletId = transaction.metadata?.walletId;

    if (status === 'APPROVED') {
      // Process the withdrawal
      transaction.status = TransactionStatus.PROCESSING;
      transaction.metadata = {
        ...transaction.metadata,
        approvedBy,
        approvedAt: new Date().toISOString(),
      };
      await this.transactionRepo.save(transaction);

      // Trigger actual processing
      return this.processTransaction(transactionId, tenantId);
    } else {
      // Reject the withdrawal - release reserved funds
      if (walletId) {
        try {
          await this.gammatrixClient.releaseFunds(walletId, parseFloat(transaction.amount));
          this.logger.log(`Released reserved funds for rejected withdrawal: ${transactionId}`);
        } catch (error) {
          this.logger.error(`Failed to release funds on rejection: ${error.message}`);
        }
      }

      transaction.status = TransactionStatus.FAILED;
      transaction.errorCode = 'REJECTED';
      transaction.errorMessage = reason || 'Withdrawal rejected by admin';
      transaction.metadata = {
        ...transaction.metadata,
        rejectedBy: approvedBy,
        rejectedAt: new Date().toISOString(),
        rejectionReason: reason,
      };

      const updated = await this.transactionRepo.save(transaction);

      // Emit rejection event
      if (walletId) {
        await this.kafkaProducer.emitWithdrawalEvent({
          payload: createWithdrawalEventPayload(transaction, walletId, tenantId, 'REJECTED'),
        });
      }

      this.eventEmitter.emit('transaction.rejected', updated);
      this.logger.log(`Withdrawal ${transactionId} rejected by ${approvedBy}: ${reason || 'No reason'}`);

      return updated;
    }
  }
}
