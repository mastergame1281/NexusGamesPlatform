import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, Between, IsNull, Not } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
  RejectionReason,
} from '../entities/withdrawal-approval.entity';
import { ApprovalRule } from '../entities/approval-rule.entity';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export interface ApprovalQueueFilters {
  status?: ApprovalStatus | ApprovalStatus[];
  tier?: ApprovalTier | ApprovalTier[];
  assignedTo?: string;
  tenantId?: string;
  userId?: string;
  minAmount?: number;
  maxAmount?: number;
  currency?: string;
  fromDate?: Date;
  toDate?: Date;
  overdueSla?: boolean;
}

export interface ApprovalQueueStats {
  total: number;
  byStatus: Record<ApprovalStatus, number>;
  byTier: Record<ApprovalTier, number>;
  overdueSla: number;
  avgProcessingTimeMinutes: number;
  todayApproved: number;
  todayRejected: number;
}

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

@Injectable()
export class ApprovalQueueService {
  private readonly logger = new Logger(ApprovalQueueService.name);

  constructor(
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    @InjectRepository(ApprovalRule)
    private readonly ruleRepo: Repository<ApprovalRule>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Get approval queue with filters
   */
  async getQueue(
    filters: ApprovalQueueFilters,
    page = 1,
    limit = 20,
  ): Promise<{ items: WithdrawalApproval[]; total: number; page: number; pages: number }> {
    const query = this.approvalRepo.createQueryBuilder('approval')
      .leftJoinAndSelect('approval.transaction', 'transaction');

    // Apply filters
    if (filters.status) {
      const statuses = Array.isArray(filters.status) ? filters.status : [filters.status];
      query.andWhere('approval.status IN (:...statuses)', { statuses });
    }

    if (filters.tier) {
      const tiers = Array.isArray(filters.tier) ? filters.tier : [filters.tier];
      query.andWhere('approval.tier IN (:...tiers)', { tiers });
    }

    if (filters.assignedTo) {
      query.andWhere('approval.assignedTo = :assignedTo', { assignedTo: filters.assignedTo });
    }

    if (filters.tenantId) {
      query.andWhere('approval.tenantId = :tenantId', { tenantId: filters.tenantId });
    }

    if (filters.userId) {
      query.andWhere('approval.userId = :userId', { userId: filters.userId });
    }

    if (filters.minAmount) {
      query.andWhere('CAST(approval.amount AS DECIMAL) >= :minAmount', { minAmount: filters.minAmount });
    }

    if (filters.maxAmount) {
      query.andWhere('CAST(approval.amount AS DECIMAL) <= :maxAmount', { maxAmount: filters.maxAmount });
    }

    if (filters.currency) {
      query.andWhere('approval.currency = :currency', { currency: filters.currency });
    }

    if (filters.fromDate) {
      query.andWhere('approval.createdAt >= :fromDate', { fromDate: filters.fromDate });
    }

    if (filters.toDate) {
      query.andWhere('approval.createdAt <= :toDate', { toDate: filters.toDate });
    }

    if (filters.overdueSla) {
      query.andWhere('approval.slaDeadline < :now', { now: new Date() });
      query.andWhere('approval.status NOT IN (:...finalStatuses)', {
        finalStatuses: [
          ApprovalStatus.APPROVED,
          ApprovalStatus.REJECTED,
          ApprovalStatus.AUTO_APPROVED,
          ApprovalStatus.CANCELLED,
        ],
      });
    }

    // Order by priority (desc) and creation date
    query.orderBy('approval.priority', 'DESC')
      .addOrderBy('approval.createdAt', 'ASC');

    const total = await query.getCount();
    const items = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return {
      items,
      total,
      page,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(tenantId?: string): Promise<ApprovalQueueStats> {
    const baseQuery = this.approvalRepo.createQueryBuilder('approval');

    if (tenantId) {
      baseQuery.where('approval.tenantId = :tenantId', { tenantId });
    }

    const total = await baseQuery.getCount();

    // By status
    const statusCounts = await baseQuery
      .select('approval.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('approval.status')
      .getRawMany();

    const byStatus = Object.values(ApprovalStatus).reduce((acc, status) => {
      acc[status] = 0;
      return acc;
    }, {} as Record<ApprovalStatus, number>);

    statusCounts.forEach(row => {
      byStatus[row.status as ApprovalStatus] = parseInt(row.count);
    });

    // By tier
    const tierCounts = await this.approvalRepo.createQueryBuilder('approval')
      .where(tenantId ? 'approval.tenantId = :tenantId' : '1=1', { tenantId })
      .select('approval.tier', 'tier')
      .addSelect('COUNT(*)', 'count')
      .groupBy('approval.tier')
      .getRawMany();

    const byTier = Object.values(ApprovalTier).reduce((acc, tier) => {
      acc[tier] = 0;
      return acc;
    }, {} as Record<ApprovalTier, number>);

    tierCounts.forEach(row => {
      byTier[row.tier as ApprovalTier] = parseInt(row.count);
    });

    // Overdue SLA count
    const overdueSla = await this.approvalRepo.count({
      where: {
        ...(tenantId ? { tenantId } : {}),
        slaDeadline: LessThan(new Date()),
        status: In([
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ]),
      },
    });

    // Today's stats
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const todayApproved = await this.approvalRepo.count({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: In([ApprovalStatus.APPROVED, ApprovalStatus.AUTO_APPROVED]),
        approvedAt: Between(todayStart, new Date()),
      },
    });

    const todayRejected = await this.approvalRepo.count({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: ApprovalStatus.REJECTED,
        rejectedAt: Between(todayStart, new Date()),
      },
    });

    // Average processing time (for completed today)
    const completedToday = await this.approvalRepo.find({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: In([ApprovalStatus.APPROVED, ApprovalStatus.REJECTED]),
        reviewedAt: Between(todayStart, new Date()),
      },
    });

    let avgProcessingTimeMinutes = 0;
    if (completedToday.length > 0) {
      const totalMinutes = completedToday.reduce((sum, approval) => {
        const processingTime = (approval.reviewedAt?.getTime() || 0) - approval.createdAt.getTime();
        return sum + (processingTime / (1000 * 60));
      }, 0);
      avgProcessingTimeMinutes = Math.round(totalMinutes / completedToday.length);
    }

    return {
      total,
      byStatus,
      byTier,
      overdueSla,
      avgProcessingTimeMinutes,
      todayApproved,
      todayRejected,
    };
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
      approval.comments = approval.comments || [];
      approval.comments.push({
        userId: dto.approvedBy,
        userName: dto.approvedBy,
        comment: dto.comment,
        timestamp: new Date(),
        isInternal: true,
      });
    }

    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action: 'APPROVED',
      performedBy: dto.approvedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: ApprovalStatus.APPROVED,
      details: { comment: dto.comment },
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
      approval.comments = approval.comments || [];
      approval.comments.push({
        userId: dto.rejectedBy,
        userName: dto.rejectedBy,
        comment: dto.comment,
        timestamp: new Date(),
        isInternal: true,
      });
    }

    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action: 'REJECTED',
      performedBy: dto.rejectedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: ApprovalStatus.REJECTED,
      details: {
        reason: dto.reason,
        details: dto.details,
        comment: dto.comment,
      },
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

    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action: 'ESCALATED',
      performedBy: dto.escalatedBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: approval.status,
      details: {
        reason: dto.reason,
        previousTier,
        newTier: approval.tier,
        escalatedTo: dto.escalateTo,
      },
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

    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action: 'ASSIGNED',
      performedBy: dto.assignedBy,
      performedAt: new Date(),
      previousStatus: approval.status,
      newStatus: approval.status,
      details: {
        previousAssignee,
        newAssignee: dto.assignTo,
      },
    });

    await this.approvalRepo.save(approval);

    this.logger.log(`Withdrawal ${approval.id} assigned to ${dto.assignTo}`);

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
   * Check SLA and auto-escalate if needed
   */
  async checkAndEscalateOverdue(): Promise<number> {
    const overdueApprovals = await this.approvalRepo.find({
      where: {
        slaDeadline: LessThan(new Date()),
        status: In([
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ]),
      },
    });

    let escalatedCount = 0;

    for (const approval of overdueApprovals) {
      try {
        await this.escalateWithdrawal({
          approvalId: approval.id,
          escalatedBy: 'SYSTEM',
          reason: 'SLA deadline exceeded - auto-escalated',
        });
        escalatedCount++;
      } catch (error) {
        this.logger.error(`Failed to auto-escalate ${approval.id}: ${error.message}`);
      }
    }

    if (escalatedCount > 0) {
      this.logger.log(`Auto-escalated ${escalatedCount} overdue approvals`);
    }

    return escalatedCount;
  }

  /**
   * Get approvals for a specific user
   */
  async getApprovalsByUser(
    userId: string,
    status?: ApprovalStatus[],
  ): Promise<WithdrawalApproval[]> {
    const where: any = { userId };
    if (status && status.length > 0) {
      where.status = In(status);
    }

    return this.approvalRepo.find({
      where,
      order: { createdAt: 'DESC' },
      relations: ['transaction'],
    });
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

    approval.auditTrail = approval.auditTrail || [];
    approval.auditTrail.push({
      action: 'CANCELLED',
      performedBy: cancelledBy,
      performedAt: new Date(),
      previousStatus,
      newStatus: ApprovalStatus.CANCELLED,
      details: { reason },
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
   * Check if status transition is valid
   */
  private canTransitionTo(currentStatus: ApprovalStatus, targetStatus: ApprovalStatus): boolean {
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
}
