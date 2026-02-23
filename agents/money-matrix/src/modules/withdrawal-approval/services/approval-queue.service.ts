import {
  Injectable,
  Logger,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan } from 'typeorm';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
} from '../entities/withdrawal-approval.entity';
import { ApprovalStatsService, ApprovalQueueStats } from './approval-stats.service';
import {
  ApprovalActionsService,
  ApproveWithdrawalDto,
  RejectWithdrawalDto,
  EscalateWithdrawalDto,
  AssignWithdrawalDto,
} from './approval-actions.service';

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

// Re-export for backward compatibility
export { ApprovalQueueStats } from './approval-stats.service';
export {
  ApproveWithdrawalDto,
  RejectWithdrawalDto,
  EscalateWithdrawalDto,
  AssignWithdrawalDto,
} from './approval-actions.service';

@Injectable()
export class ApprovalQueueService {
  private readonly logger = new Logger(ApprovalQueueService.name);

  constructor(
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    private readonly statsService: ApprovalStatsService,
    private readonly actionsService: ApprovalActionsService,
  ) {}

  /**
   * Get approval queue with filters
   */
  async getQueue(
    filters: ApprovalQueueFilters,
    page = 0,
    limit = 20,
  ): Promise<{ items: WithdrawalApproval[]; total: number; page: number; pages: number }> {
    const query = this.approvalRepo.createQueryBuilder('approval')
      .leftJoinAndSelect('approval.transaction', 'transaction');

    this.applyFilters(query, filters);

    // Order by priority (desc) and creation date
    query.orderBy('approval.priority', 'DESC')
      .addOrderBy('approval.createdAt', 'ASC');

    const total = await query.getCount();
    const items = await query
      .skip(page * limit)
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
   * Apply filters to query builder
   */
  private applyFilters(query: any, filters: ApprovalQueueFilters): void {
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
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(tenantId?: string): Promise<ApprovalQueueStats> {
    return this.statsService.getQueueStats(tenantId);
  }

  /**
   * Get a single approval by ID, optionally enforcing tenant isolation
   */
  async getApprovalById(id: string, tenantId?: string): Promise<WithdrawalApproval> {
    const approval = await this.actionsService.getApprovalById(id);
    if (tenantId && approval.tenantId !== tenantId) {
      throw new ForbiddenException('Approval does not belong to your tenant');
    }
    return approval;
  }

  /**
   * Approve a withdrawal
   */
  async approveWithdrawal(dto: ApproveWithdrawalDto): Promise<WithdrawalApproval> {
    return this.actionsService.approveWithdrawal(dto);
  }

  /**
   * Reject a withdrawal
   */
  async rejectWithdrawal(dto: RejectWithdrawalDto): Promise<WithdrawalApproval> {
    return this.actionsService.rejectWithdrawal(dto);
  }

  /**
   * Find approval by transaction ID
   */
  async findByTransactionId(transactionId: string): Promise<WithdrawalApproval | null> {
    return this.approvalRepo.findOne({
      where: { transactionId },
    });
  }

  /**
   * Escalate a withdrawal
   */
  async escalateWithdrawal(dto: EscalateWithdrawalDto): Promise<WithdrawalApproval> {
    return this.actionsService.escalateWithdrawal(dto);
  }

  /**
   * Assign withdrawal to reviewer
   */
  async assignWithdrawal(dto: AssignWithdrawalDto): Promise<WithdrawalApproval> {
    return this.actionsService.assignWithdrawal(dto);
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
    return this.actionsService.addComment(approvalId, userId, userName, comment, isInternal);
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
        await this.actionsService.escalateWithdrawal({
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
    tenantId: string,
    status?: ApprovalStatus[],
  ): Promise<WithdrawalApproval[]> {
    const where: any = { userId, tenantId };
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
    return this.actionsService.cancelApproval(approvalId, cancelledBy, reason);
  }
}
