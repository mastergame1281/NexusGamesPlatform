import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
  RejectionReason,
} from '../entities/withdrawal-approval.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export interface ApproveWithdrawalDto {
  approvalId: string;
  approvedBy: string;
  comment?: string;
}

export interface RejectWithdrawalDto {
  approvalId: string;
  rejectedBy: string;
  reason: RejectionReason;
  details?: string;
  comment?: string;
}

export interface EscalateWithdrawalDto {
  approvalId: string;
  escalatedBy: string;
  escalateTo?: string;
  reason: string;
}

export interface AssignWithdrawalDto {
  approvalId: string;
  assignTo: string;
  assignedBy: string;
}

/**
 * Service for approval queue actions (approve, reject, escalate, assign, cancel)
 */
@Injectable()
export class ApprovalActionsService {
  private readonly logger = new Logger(ApprovalActionsService.name);

  constructor(
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Approve a withdrawal
   */
  async approveWithdrawal(dto: ApproveWithdrawalDto): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(dto.approvalId);

    if (!this.canTransitionTo(approval.status, ApprovalStatus.APPROVED)) {
      throw new BadRequestException(
        `Cannot approve withdrawal in status ${approval.status}`
      );
    }

    const previousStatus = approval.status;

    approval.status = ApprovalStatus.APPROVED;
    approval.approvedBy = dto.approvedBy;
    approval.approvedAt = new Date();
    approval.reviewedBy = dto.approvedBy;
    approval.reviewedAt = new Date();

    if (dto.comment) {
      this.addCommentToApproval(approval, dto.approvedBy, dto.comment);
    }

    this.addAuditEntry(approval, 'APPROVED', dto.approvedBy, previousStatus, ApprovalStatus.APPROVED, {
      comment: dto.comment,
    });

    await this.approvalRepo.save(approval);

    // Emit event for downstream processing
    this.eventEmitter.emit('withdrawal.approved', {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      userId: approval.userId,
      amount: approval.amount,
      currency: approval.currency,
      approvedBy: dto.approvedBy,
    });

    // Publish to Kafka
    await this.kafkaProducer.emit('money-matrix.withdrawal.approved', approval.id, {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      userId: approval.userId,
      amount: approval.amount,
      currency: approval.currency,
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Withdrawal ${approval.id} approved by ${dto.approvedBy}`);

    return approval;
  }

  /**
   * Reject a withdrawal
   */
  async rejectWithdrawal(dto: RejectWithdrawalDto): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(dto.approvalId);

    if (!this.canTransitionTo(approval.status, ApprovalStatus.REJECTED)) {
      throw new BadRequestException(
        `Cannot reject withdrawal in status ${approval.status}`
      );
    }

    const previousStatus = approval.status;

    approval.status = ApprovalStatus.REJECTED;
    approval.rejectedBy = dto.rejectedBy;
    approval.rejectedAt = new Date();
    approval.rejectionReason = dto.reason;
    if (dto.details) {
      approval.rejectionDetails = dto.details;
    }
    approval.reviewedBy = dto.rejectedBy;
    approval.reviewedAt = new Date();

    if (dto.comment) {
      this.addCommentToApproval(approval, dto.rejectedBy, dto.comment);
    }

    this.addAuditEntry(approval, 'REJECTED', dto.rejectedBy, previousStatus, ApprovalStatus.REJECTED, {
      reason: dto.reason,
      details: dto.details,
      comment: dto.comment,
    });

    await this.approvalRepo.save(approval);

    // Emit event
    this.eventEmitter.emit('withdrawal.rejected', {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      userId: approval.userId,
      amount: approval.amount,
      reason: dto.reason,
      rejectedBy: dto.rejectedBy,
    });

    // Publish to Kafka
    await this.kafkaProducer.emit('money-matrix.withdrawal.rejected', approval.id, {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      userId: approval.userId,
      reason: dto.reason,
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Withdrawal ${approval.id} rejected by ${dto.rejectedBy}: ${dto.reason}`);

    return approval;
  }

  /**
   * Escalate a withdrawal
   */
  async escalateWithdrawal(dto: EscalateWithdrawalDto): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(dto.approvalId);

    if (!this.canTransitionTo(approval.status, ApprovalStatus.ESCALATED)) {
      throw new BadRequestException(
        `Cannot escalate withdrawal in status ${approval.status}`
      );
    }

    const previousStatus = approval.status;
    const previousTier = approval.tier;

    approval.status = ApprovalStatus.ESCALATED;
    approval.escalatedAt = new Date();
    if (dto.escalateTo) {
      approval.escalatedTo = dto.escalateTo;
    }
    approval.escalationReason = dto.reason;

    // Move to higher tier
    if (approval.tier === ApprovalTier.TIER_2_REVIEW) {
      approval.tier = ApprovalTier.TIER_3_SENIOR;
      approval.status = ApprovalStatus.AWAITING_SENIOR_APPROVAL;
    } else if (approval.tier === ApprovalTier.TIER_3_SENIOR) {
      approval.tier = ApprovalTier.TIER_4_MANUAL_HOLD;
    }

    // Extend SLA
    approval.slaDeadline = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours

    // Clear assignment if escalating
    if (dto.escalateTo) {
      approval.assignedTo = dto.escalateTo;
      approval.assignedAt = new Date();
    } else {
      approval.assignedTo = undefined as any;
      approval.assignedAt = undefined as any;
    }

    this.addAuditEntry(approval, 'ESCALATED', dto.escalatedBy, previousStatus, approval.status, {
      reason: dto.reason,
      previousTier,
      newTier: approval.tier,
      escalatedTo: dto.escalateTo,
    });

    await this.approvalRepo.save(approval);

    // Emit event
    this.eventEmitter.emit('withdrawal.escalated', {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      escalatedBy: dto.escalatedBy,
      escalatedTo: dto.escalateTo,
      reason: dto.reason,
      newTier: approval.tier,
    });

    this.logger.log(`Withdrawal ${approval.id} escalated by ${dto.escalatedBy}: ${dto.reason}`);

    return approval;
  }

  /**
   * Assign withdrawal to reviewer
   */
  async assignWithdrawal(dto: AssignWithdrawalDto): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(dto.approvalId);

    if (approval.status === ApprovalStatus.APPROVED ||
        approval.status === ApprovalStatus.REJECTED ||
        approval.status === ApprovalStatus.CANCELLED) {
      throw new BadRequestException(
        `Cannot assign withdrawal in status ${approval.status}`
      );
    }

    const previousAssignee = approval.assignedTo;

    approval.assignedTo = dto.assignTo;
    approval.assignedAt = new Date();

    if (approval.status === ApprovalStatus.PENDING) {
      approval.status = ApprovalStatus.UNDER_REVIEW;
    }

    this.addAuditEntry(approval, 'ASSIGNED', dto.assignedBy, approval.status, approval.status, {
      previousAssignee,
      newAssignee: dto.assignTo,
    });

    await this.approvalRepo.save(approval);

    this.logger.log(`Withdrawal ${approval.id} assigned to ${dto.assignTo}`);

    return approval;
  }

  /**
   * Cancel a pending approval
   */
  async cancelApproval(approvalId: string, cancelledBy: string, reason: string): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(approvalId);

    if (approval.status !== ApprovalStatus.PENDING &&
        approval.status !== ApprovalStatus.UNDER_REVIEW) {
      throw new BadRequestException(
        `Cannot cancel withdrawal in status ${approval.status}`
      );
    }

    const previousStatus = approval.status;

    approval.status = ApprovalStatus.CANCELLED;

    this.addAuditEntry(approval, 'CANCELLED', cancelledBy, previousStatus, ApprovalStatus.CANCELLED, {
      reason,
    });

    await this.approvalRepo.save(approval);

    this.eventEmitter.emit('withdrawal.cancelled', {
      approvalId: approval.id,
      transactionId: approval.transactionId,
      cancelledBy,
      reason,
    });

    return approval;
  }

  /**
   * Add comment to approval
   */
  async addComment(
    approvalId: string,
    userId: string,
    userName: string,
    comment: string,
    isInternal = true,
  ): Promise<WithdrawalApproval> {
    const approval = await this.getApprovalById(approvalId);

    approval.comments = approval.comments || [];
    approval.comments.push({
      userId,
      userName,
      comment,
      timestamp: new Date(),
      isInternal,
    });

    return this.approvalRepo.save(approval);
  }

  /**
   * Get a single approval by ID
   */
  async getApprovalById(id: string): Promise<WithdrawalApproval> {
    const approval = await this.approvalRepo.findOne({
      where: { id },
      relations: ['transaction'],
    });

    if (!approval) {
      throw new NotFoundException(`Approval ${id} not found`);
    }

    return approval;
  }

  /**
   * Check if status transition is valid
   */
  canTransitionTo(currentStatus: ApprovalStatus, targetStatus: ApprovalStatus): boolean {
    const validTransitions: Record<ApprovalStatus, ApprovalStatus[]> = {
      [ApprovalStatus.PENDING]: [
        ApprovalStatus.UNDER_REVIEW,
        ApprovalStatus.APPROVED,
        ApprovalStatus.REJECTED,
        ApprovalStatus.ESCALATED,
        ApprovalStatus.CANCELLED,
      ],
      [ApprovalStatus.AUTO_APPROVED]: [],
      [ApprovalStatus.UNDER_REVIEW]: [
        ApprovalStatus.APPROVED,
        ApprovalStatus.REJECTED,
        ApprovalStatus.ESCALATED,
        ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ApprovalStatus.CANCELLED,
      ],
      [ApprovalStatus.AWAITING_SENIOR_APPROVAL]: [
        ApprovalStatus.APPROVED,
        ApprovalStatus.REJECTED,
        ApprovalStatus.ESCALATED,
        ApprovalStatus.CANCELLED,
      ],
      [ApprovalStatus.APPROVED]: [],
      [ApprovalStatus.REJECTED]: [],
      [ApprovalStatus.ESCALATED]: [
        ApprovalStatus.UNDER_REVIEW,
        ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ApprovalStatus.APPROVED,
        ApprovalStatus.REJECTED,
      ],
      [ApprovalStatus.EXPIRED]: [],
      [ApprovalStatus.CANCELLED]: [],
    };

    return validTransitions[currentStatus]?.includes(targetStatus) ?? false;
  }

  /**
   * Add comment to approval object
   */
  private addCommentToApproval(approval: WithdrawalApproval, userId: string, comment: string): void {
    approval.comments = approval.comments || [];
    approval.comments.push({
      userId,
      userName: userId,
      comment,
      timestamp: new Date(),
      isInternal: true,
    });
  }

  /**
   * Add audit trail entry
   */
  private addAuditEntry(
    approval: WithdrawalApproval,
    action: string,
    performedBy: string,
    previousStatus: ApprovalStatus,
    newStatus: ApprovalStatus,
    details?: Record<string, any>,
  ): void {
    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action,
      performedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus,
      details: details || {},
    });
  }
}
