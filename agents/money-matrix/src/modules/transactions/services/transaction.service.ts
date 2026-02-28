import { Injectable, BadRequestException, NotFoundException, ForbiddenException, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Transaction, TransactionStatus, TransactionType } from '../entities/transaction.entity';
import { CreateTransactionDto } from '../dto/create-transaction.dto';
import { FraudService } from '@modules/fraud/services/fraud.service';
import { RoutingService } from '@modules/routing/services/routing.service';
import { ProviderService } from '@modules/providers/services/provider.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { BonusEngineClient } from '@clients/bonus-engine.client';
import { IdempotencyService } from './idempotency.service';
import { TransactionPostProcessor } from './transaction-post-processor.service';
import { TransactionRefundService } from './transaction-refund.service';
import { PaymentMethodService } from '@modules/providers/services/payment-method.service';
import { WithdrawalApproval, ApprovalStatus } from '@modules/withdrawal-approval/entities/withdrawal-approval.entity';
import Decimal from 'decimal.js';

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    private readonly fraudService: FraudService,
    private readonly routingService: RoutingService,
    private readonly providerService: ProviderService,
    private readonly eventEmitter: EventEmitter2,
    private readonly gammatrixClient: GammatrixCoreClient,
    @Optional() private readonly bonusEngineClient: BonusEngineClient,
    private readonly idempotencyService: IdempotencyService,
    private readonly postProcessor: TransactionPostProcessor,
    private readonly refundService: TransactionRefundService,
    private readonly paymentMethodService: PaymentMethodService,
  ) {}

  async createTransaction(dto: CreateTransactionDto, idempotencyKey?: string): Promise<Transaction> {
    // Check bonus/wagering eligibility before processing withdrawal
    if (dto.type === TransactionType.WITHDRAWAL && this.bonusEngineClient) {
      const tenantId = dto.tenantId || dto.metadata?.tenantId || 'default';
      const eligibility = await this.bonusEngineClient.checkWithdrawalEligibility(
        dto.userId,
        tenantId,
      );

      if (!eligibility.canWithdraw) {
        this.logger.warn(
          `Withdrawal blocked for user ${dto.userId}: ${eligibility.reason || 'Wagering incomplete'}`,
        );
        throw new BadRequestException({
          code: 'WITHDRAWAL_BLOCKED',
          message: eligibility.reason || 'Withdrawal not allowed',
          details: {
            activeBonus: eligibility.activeBonus,
            depositWagering: eligibility.depositWagering,
          },
        });
      }
    }

    // Validate idempotency and check for duplicates
    const { existing, idempotencyKey: effectiveIdempotencyKey } =
      await this.idempotencyService.validateOrGetExisting(dto, idempotencyKey);

    if (existing) {
      return existing;
    }

    // Calculate fees using payment method config
    const txType = dto.type === TransactionType.WITHDRAWAL ? 'withdrawal' : 'deposit';
    const fee = await this.calculateFee(dto.amount, dto.paymentMethod, txType);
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
      tenantId: dto.tenantId || dto.metadata?.tenantId || 'default',
      metadata: dto.metadata,
      status: TransactionStatus.PENDING,
      idempotencyKey: effectiveIdempotencyKey,
    });

    const saved = await this.transactionRepo.save(transaction);

    this.eventEmitter.emit('transaction.created', {
      transactionId: saved.id,
      userId: saved.userId,
      type: saved.type,
      amount: saved.amount,
      currency: saved.currency,
      tenantId: saved.tenantId,
    });

    return saved;
  }

  /**
   * Triggered by WithdrawalApprovalHandler after auto-approve / manual approve.
   * Calls processTransaction to route the withdrawal through the payment provider.
   */
  @OnEvent('withdrawal.process-ready')
  async handleWithdrawalProcessReady(event: { transactionId: string; approvalId: string }): Promise<void> {
    this.logger.log(`Withdrawal approved — processing payment for transaction ${event.transactionId}`);
    try {
      await this.processTransaction(event.transactionId);
    } catch (error) {
      this.logger.error(`Payment processing failed for withdrawal ${event.transactionId}: ${error.message}`, error.stack);
    }
  }

  async processTransaction(transactionId: string, tenantId?: string, preloadedTransaction?: Transaction): Promise<Transaction> {
    // Use preloaded transaction to avoid read-replica lag after creation
    const transaction = preloadedTransaction || await this.findById(transactionId);

    if (transaction.status !== TransactionStatus.PENDING) {
      throw new BadRequestException('Transaction already processed');
    }

    // Gate withdrawals on approval — must have an approved/auto-approved record
    if (transaction.type === TransactionType.WITHDRAWAL) {
      const approval = await this.approvalRepo.findOne({
        where: { transactionId: transaction.id },
        order: { createdAt: 'DESC' },
      });

      if (!approval) {
        this.logger.warn(`Withdrawal ${transaction.id} has no approval record — triggering approval flow`);
        this.eventEmitter.emit('transaction.created', {
          transactionId: transaction.id,
          userId: transaction.userId,
          type: transaction.type,
          amount: transaction.amount,
          currency: transaction.currency,
          tenantId: transaction.tenantId,
        });
        throw new BadRequestException('Withdrawal requires approval before processing');
      }

      const approvedStatuses = [ApprovalStatus.AUTO_APPROVED, ApprovalStatus.APPROVED];
      if (!approvedStatuses.includes(approval.status)) {
        this.logger.warn(`Withdrawal ${transaction.id} approval status is ${approval.status} — not approved`);
        throw new BadRequestException(`Withdrawal approval status is '${approval.status}', cannot process`);
      }
    }

    // Get tenant ID from transaction column, metadata, or parameter
    const effectiveTenantId = tenantId || transaction.tenantId || transaction.metadata?.tenantId || 'default';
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

        // Emit fraud events using post processor
        await this.postProcessor.emitFraudAlert(transaction, effectiveTenantId, fraudCheck, true);
        await this.postProcessor.emitFraudFailure(transaction, effectiveTenantId);

        // Release reserved funds for failed withdrawals
        await this.postProcessor.handleFailure(transaction, effectiveTenantId, false, 0);

        this.eventEmitter.emit('transaction.failed', transaction);
        return transaction;
      }

      // Check if fraud score requires review but passed
      if (fraudCheck.requiresReview) {
        await this.postProcessor.emitFraudAlert(transaction, effectiveTenantId, fraudCheck, false);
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
        } else if (result.metadata?.actionType === 'h2h') {
          // H2H flow — requires user action (manual transfer + submit) but no redirect
          transaction.status = TransactionStatus.AUTHORIZED;
          transaction.metadata = {
            ...transaction.metadata,
            actionType: 'h2h',
            actionData: result.metadata,
          };
          this.logger.log(`Transaction ${transaction.id} requires H2H action, agent: ${result.metadata?.agentNumber}`);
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
        await this.postProcessor.handleSuccess(updated, effectiveTenantId);
        this.eventEmitter.emit('transaction.success', updated);
      } else if (transaction.status === TransactionStatus.AUTHORIZED) {
        // Redirect-based payment - don't credit wallet yet, wait for webhook
        this.logger.log(`Transaction ${updated.id} authorized, awaiting user redirect completion`);
        this.eventEmitter.emit('transaction.authorized', updated);
      } else {
        await this.postProcessor.handleFailure(updated, effectiveTenantId, cascadeAttempted, providersAttempted);
        this.eventEmitter.emit('transaction.failed', updated);
      }

      return updated;
    } catch (error) {
      this.logger.error(`Transaction processing failed: ${error.message}`, error.stack);

      await this.updateStatus(transactionId, TransactionStatus.FAILED);
      transaction.errorMessage = error.message;
      transaction.errorCode = 'PROCESSING_ERROR';
      await this.transactionRepo.save(transaction);

      await this.postProcessor.handleFailure(transaction, effectiveTenantId, cascadeAttempted, providersAttempted);

      this.eventEmitter.emit('transaction.failed', transaction);
      throw error;
    }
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

  async updateTransactionMetadata(transactionId: string, metadata: Record<string, any>): Promise<void> {
    await this.transactionRepo.update(transactionId, { metadata });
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

  async findByIdForTenant(id: string, tenantId: string): Promise<Transaction> {
    const transaction = await this.findById(id);
    if (transaction.tenantId !== tenantId) {
      throw new ForbiddenException('Access denied: transaction belongs to another tenant');
    }
    return transaction;
  }

  async findAll(limit = 50, offset = 0, playerId?: string, tenantId?: string): Promise<{ transactions: Transaction[]; total: number }> {
    try {
      const where: any = {};

      if (tenantId) {
        where.tenantId = tenantId;
      }

      // Filter by userId when playerId is provided
      if (playerId) {
        where.userId = playerId;
      }

      const queryOptions: any = {
        where,
        order: { createdAt: 'DESC' },
        take: limit,
        skip: offset,
        relations: ['provider'],
      };

      const [transactions, total] = await this.transactionRepo.findAndCount(queryOptions);

      return { transactions, total };
    } catch (error) {
      this.logger.error(`Failed to fetch transactions: ${error.message}`, error.stack);
      throw error;
    }
  }

  async findByUserId(userId: string, limit = 50, tenantId?: string): Promise<Transaction[]> {
    const where: any = { userId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    return this.transactionRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
      relations: ['provider']
    });
  }

  async getUserTransactionStats(userId: string, tenantId?: string): Promise<any> {
    const transactions = await this.findByUserId(userId, 1000, tenantId);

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

  private async calculateFee(amount: number, paymentMethod: string, transactionType: 'deposit' | 'withdrawal' = 'deposit'): Promise<Decimal> {
    // Look up payment method config for accurate fee calculation
    const method = await this.paymentMethodService.findByCode(paymentMethod);

    if (method) {
      const { totalFee } = this.paymentMethodService.calculateFee(method, amount, transactionType);
      return totalFee;
    }

    // Fallback only if payment method not found in DB
    this.logger.warn(`Payment method '${paymentMethod}' not found, using fallback fee (2.9% + 0.30)`);
    const feePercent = 0.029;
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
    return this.refundService.refund(transaction, amount, reason, tenantId);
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

    // If withdrawal with reserved funds, release them with retry
    if (transaction.type === TransactionType.WITHDRAWAL && walletId) {
      const released = await this.releaseWithRetry(
        walletId,
        parseFloat(transaction.amount),
        transactionId,
      );

      if (!released) {
        // Flag the transaction for background reconciliation
        transaction.metadata = {
          ...transaction.metadata,
          releaseRequired: true,
          releaseFailedAt: new Date().toISOString(),
        };

        // Emit alert event for monitoring
        this.eventEmitter.emit('transaction.release_failed', {
          transactionId,
          walletId,
          amount: parseFloat(transaction.amount),
          requiresManualIntervention: true,
        });

        // Continue with cancellation - the releaseRequired flag will be picked up by reconciliation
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

  /**
   * Get pending withdrawals for admin approval
   */
  async getPendingWithdrawals(limit = 50, offset = 0, tenantId?: string) {
    const where: any = {
      type: TransactionType.WITHDRAWAL,
      status: TransactionStatus.PENDING,
    };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const [data, total] = await this.transactionRepo.findAndCount({
      where,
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

    const tenantId = transaction.tenantId || transaction.metadata?.tenantId || 'default';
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
      // Reject the withdrawal - release reserved funds with retry
      if (walletId) {
        const released = await this.releaseWithRetry(
          walletId,
          parseFloat(transaction.amount),
          transactionId,
        );

        if (released) {
          transaction.metadata = {
            ...transaction.metadata,
            fundsReleased: true,
            releasedAt: new Date().toISOString(),
          };
        } else {
          // Flag for background reconciliation
          transaction.metadata = {
            ...transaction.metadata,
            releaseRequired: true,
            releaseFailedAt: new Date().toISOString(),
          };
          this.logger.error(`Failed to release funds for rejected withdrawal ${transactionId}, flagged for reconciliation`);

          this.eventEmitter.emit('transaction.release_failed', {
            transactionId,
            walletId,
            amount: parseFloat(transaction.amount),
            requiresManualIntervention: true,
          });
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
        await this.postProcessor.emitWithdrawalRejection(transaction, walletId, tenantId);
      }

      this.eventEmitter.emit('transaction.rejected', updated);
      this.logger.log(`Withdrawal ${transactionId} rejected by ${approvedBy}: ${reason || 'No reason'}`);

      return updated;
    }
  }
}
