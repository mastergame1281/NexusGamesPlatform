import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus, TransactionType } from '@modules/transactions/entities/transaction.entity';
import { WalletsService } from '@modules/wallets/services/wallets.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { WithdrawalApproval, ApprovalStatus } from '../entities/withdrawal-approval.entity';
import { ApprovalEngineService } from '../services/approval-engine.service';

interface WithdrawalApprovedEvent {
  approvalId: string;
  transactionId: string;
  userId: string;
  amount: string;
  currency: string;
  approvedBy: string;
}

interface WithdrawalRejectedEvent {
  approvalId: string;
  transactionId: string;
  userId: string;
  amount: string;
  reason: string;
  rejectedBy: string;
}

interface WithdrawalEscalatedEvent {
  approvalId: string;
  transactionId: string;
  escalatedBy: string;
  escalatedTo?: string;
  reason: string;
  newTier: string;
}

interface WithdrawalCancelledEvent {
  approvalId: string;
  transactionId: string;
  cancelledBy: string;
  reason: string;
}

interface TransactionCreatedEvent {
  transactionId: string;
  userId: string;
  type: TransactionType;
  amount: string;
  currency: string;
  tenantId?: string;
}

@Injectable()
export class WithdrawalApprovalHandler {
  private readonly logger = new Logger(WithdrawalApprovalHandler.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    private readonly approvalEngine: ApprovalEngineService,
    private readonly walletsService: WalletsService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Handle new withdrawal transaction - create approval record
   */
  @OnEvent('transaction.created')
  async handleTransactionCreated(event: TransactionCreatedEvent): Promise<void> {
    if (event.type !== TransactionType.WITHDRAWAL) {
      return;
    }

    this.logger.log(`Processing new withdrawal transaction: ${event.transactionId}`);

    try {
      const transaction = await this.transactionRepo.findOne({
        where: { id: event.transactionId },
      });

      if (!transaction) {
        this.logger.error(`Transaction ${event.transactionId} not found`);
        return;
      }

      // Evaluate withdrawal against rules
      const decision = await this.approvalEngine.evaluateWithdrawal(transaction);

      // Create approval record
      const approval = await this.approvalEngine.createApproval(transaction, decision);

      this.logger.log(
        `Created approval ${approval.id} for transaction ${transaction.id} - Status: ${approval.status}, Tier: ${approval.tier}`
      );

      // If auto-approved, proceed with processing
      if (approval.status === ApprovalStatus.AUTO_APPROVED) {
        await this.processApprovedWithdrawal(transaction, approval);
      } else {
        // Update transaction status to indicate approval required
        await this.transactionRepo.update(
          { id: transaction.id },
          {
            status: TransactionStatus.PROCESSING,
          }
        );

        // Emit notification for review queue
        await this.kafkaProducer.emit('money-matrix.withdrawal.pending-approval', approval.id, {
          approvalId: approval.id,
          transactionId: transaction.id,
          userId: transaction.userId,
          amount: transaction.amount,
          currency: transaction.currency,
          tier: approval.tier,
          priority: approval.priority,
          slaDeadline: approval.slaDeadline?.toISOString(),
          riskLevel: approval.riskAssessment?.overallRisk,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      this.logger.error(`Error processing withdrawal ${event.transactionId}: ${error.message}`);
    }
  }

  /**
   * Handle withdrawal approved - process the withdrawal
   */
  @OnEvent('withdrawal.approved')
  async handleWithdrawalApproved(event: WithdrawalApprovedEvent): Promise<void> {
    this.logger.log(`Withdrawal approved: ${event.approvalId}`);

    try {
      const transaction = await this.transactionRepo.findOne({
        where: { id: event.transactionId },
      });

      if (!transaction) {
        this.logger.error(`Transaction ${event.transactionId} not found`);
        return;
      }

      const approval = await this.approvalRepo.findOne({
        where: { id: event.approvalId },
      });

      if (!approval) {
        this.logger.error(`Approval ${event.approvalId} not found`);
        return;
      }

      await this.processApprovedWithdrawal(transaction, approval);
    } catch (error) {
      this.logger.error(`Error processing approved withdrawal ${event.approvalId}: ${error.message}`);
    }
  }

  /**
   * Handle withdrawal rejected - release reserved funds
   */
  @OnEvent('withdrawal.rejected')
  async handleWithdrawalRejected(event: WithdrawalRejectedEvent): Promise<void> {
    this.logger.log(`Withdrawal rejected: ${event.approvalId}`);

    try {
      const transaction = await this.transactionRepo.findOne({
        where: { id: event.transactionId },
      });

      if (!transaction) {
        this.logger.error(`Transaction ${event.transactionId} not found`);
        return;
      }

      // Update transaction status
      await this.transactionRepo.update(
        { id: transaction.id },
        {
          status: TransactionStatus.FAILED,
          errorCode: 'APPROVAL_REJECTED',
          errorMessage: `Withdrawal rejected: ${event.reason}`,
        }
      );

      // Release reserved funds with retry
      if (transaction.metadata?.walletId && transaction.metadata?.fundsReserved) {
        const released = await this.releaseWithRetry(
          transaction.metadata.walletId,
          parseFloat(transaction.amount),
          transaction.id,
        );

        if (!released) {
          // Flag for background reconciliation
          await this.transactionRepo.update(
            { id: transaction.id },
            {
              metadata: () =>
                `jsonb_set(COALESCE(metadata, '{}'), '{releaseRequired}', 'true')`,
            } as any,
          );
          this.logger.error(
            `CRITICAL: All release retries exhausted for rejected withdrawal ${transaction.id}`,
          );
        }
      }

      // Notify player
      await this.kafkaProducer.emit('notifications.send', transaction.userId, {
        userId: transaction.userId,
        type: 'WITHDRAWAL_REJECTED',
        title: 'Withdrawal Request Rejected',
        message: `Your withdrawal request of ${transaction.amount} ${transaction.currency} has been rejected.`,
        data: {
          transactionId: transaction.id,
          amount: transaction.amount,
          currency: transaction.currency,
          reason: event.reason,
        },
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Error handling rejected withdrawal ${event.approvalId}: ${error.message}`);
    }
  }

  /**
   * Handle withdrawal escalated - notify appropriate team
   */
  @OnEvent('withdrawal.escalated')
  async handleWithdrawalEscalated(event: WithdrawalEscalatedEvent): Promise<void> {
    this.logger.log(`Withdrawal escalated: ${event.approvalId} to tier ${event.newTier}`);

    try {
      // Notify escalation target
      await this.kafkaProducer.emit('notifications.internal', event.approvalId, {
        type: 'WITHDRAWAL_ESCALATED',
        targetUser: event.escalatedTo,
        targetTeam: event.newTier,
        title: 'Withdrawal Escalated',
        message: `Withdrawal ${event.approvalId} has been escalated: ${event.reason}`,
        data: {
          approvalId: event.approvalId,
          transactionId: event.transactionId,
          escalatedBy: event.escalatedBy,
          reason: event.reason,
          newTier: event.newTier,
        },
        priority: 'high',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Error handling escalated withdrawal ${event.approvalId}: ${error.message}`);
    }
  }

  /**
   * Sync approval status when a transaction fails after being approved
   */
  @OnEvent('transaction.failed')
  async handleTransactionFailed(transaction: Transaction): Promise<void> {
    if (transaction.type !== TransactionType.WITHDRAWAL) {
      return;
    }

    const approval = await this.approvalRepo.findOne({
      where: { transactionId: transaction.id },
      order: { createdAt: 'DESC' },
    });

    if (!approval) {
      return;
    }

    // Only sync if approval was in an active/approved state
    const activeStatuses = [ApprovalStatus.AUTO_APPROVED, ApprovalStatus.APPROVED, ApprovalStatus.PENDING, ApprovalStatus.UNDER_REVIEW];
    if (!activeStatuses.includes(approval.status)) {
      return;
    }

    this.logger.log(`Syncing approval ${approval.id} to cancelled — transaction ${transaction.id} failed`);

    approval.status = ApprovalStatus.CANCELLED;
    approval.metadata = {
      ...approval.metadata,
      cancelledReason: 'transaction_failed',
      transactionErrorCode: transaction.errorCode,
      transactionErrorMessage: transaction.errorMessage,
      syncedAt: new Date().toISOString(),
    };
    await this.approvalRepo.save(approval);
  }

  /**
   * Sync approval status when a transaction fails via status poll
   */
  @OnEvent('transaction.status.failed')
  async handleTransactionStatusFailed(event: { transaction: Transaction; provider: string; source: string }): Promise<void> {
    await this.handleTransactionFailed(event.transaction);
  }

  /**
   * Handle withdrawal cancelled - release reserved funds
   */
  @OnEvent('withdrawal.cancelled')
  async handleWithdrawalCancelled(event: WithdrawalCancelledEvent): Promise<void> {
    this.logger.log(`Withdrawal cancelled: ${event.approvalId}`);

    try {
      const transaction = await this.transactionRepo.findOne({
        where: { id: event.transactionId },
      });

      if (!transaction) {
        this.logger.error(`Transaction ${event.transactionId} not found`);
        return;
      }

      // Update transaction status
      await this.transactionRepo.update(
        { id: transaction.id },
        {
          status: TransactionStatus.CANCELLED,
          metadata: () => `jsonb_set(COALESCE(metadata, '{}'), '{cancelledBy}', '"${event.cancelledBy}"')`,
        } as any
      );

      // Release reserved funds
      if (transaction.metadata?.walletId && transaction.metadata?.fundsReserved) {
        try {
          await this.walletsService.releaseFunds(
            transaction.metadata.walletId,
            parseFloat(transaction.amount),
          );
          this.logger.log(`Released reserved funds for cancelled transaction ${transaction.id}`);
        } catch (error) {
          this.logger.error(`Failed to release funds for ${transaction.id}: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Error handling cancelled withdrawal ${event.approvalId}: ${error.message}`);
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
        await this.walletsService.releaseFunds(walletId, amount);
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
   * Process an approved withdrawal
   */
  private async processApprovedWithdrawal(
    transaction: Transaction,
    approval: WithdrawalApproval,
  ): Promise<void> {
    this.logger.log(`Processing approved withdrawal ${transaction.id}`);

    try {
      // Update transaction status
      await this.transactionRepo.update(
        { id: transaction.id },
        {
          status: TransactionStatus.PROCESSING,
        }
      );

      // Emit event for payment processing
      await this.kafkaProducer.emit('money-matrix.withdrawal.process', transaction.id, {
        transactionId: transaction.id,
        approvalId: approval.id,
        userId: transaction.userId,
        amount: transaction.amount,
        currency: transaction.currency,
        paymentMethod: transaction.paymentMethod,
        paymentDetails: transaction.paymentDetails,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`Withdrawal ${transaction.id} sent for processing`);
    } catch (error) {
      this.logger.error(`Error processing withdrawal ${transaction.id}: ${error.message}`);
      throw error;
    }
  }
}
