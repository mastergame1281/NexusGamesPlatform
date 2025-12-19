import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, LessThan, Between } from 'typeorm';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
} from '../entities/withdrawal-approval.entity';

export interface ApprovalQueueStats {
  total: number;
  byStatus: Record<ApprovalStatus, number>;
  byTier: Record<ApprovalTier, number>;
  overdueSla: number;
  avgProcessingTimeMinutes: number;
  todayApproved: number;
  todayRejected: number;
}

/**
 * Service for computing approval queue statistics
 */
@Injectable()
export class ApprovalStatsService {
  private readonly logger = new Logger(ApprovalStatsService.name);

  constructor(
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
  ) {}

  /**
   * Get queue statistics
   */
  async getQueueStats(tenantId?: string): Promise<ApprovalQueueStats> {
    const baseQuery = this.approvalRepo.createQueryBuilder('approval');

    if (tenantId) {
      baseQuery.where('approval.tenantId = :tenantId', { tenantId });
    }

    const total = await baseQuery.getCount();

    const byStatus = await this.getStatusCounts(tenantId);
    const byTier = await this.getTierCounts(tenantId);
    const overdueSla = await this.getOverdueSlaCount(tenantId);
    const { todayApproved, todayRejected } = await this.getTodayCounts(tenantId);
    const avgProcessingTimeMinutes = await this.getAvgProcessingTime(tenantId);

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
   * Get counts by status
   */
  private async getStatusCounts(tenantId?: string): Promise<Record<ApprovalStatus, number>> {
    const query = this.approvalRepo.createQueryBuilder('approval');

    if (tenantId) {
      query.where('approval.tenantId = :tenantId', { tenantId });
    }

    const statusCounts = await query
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

    return byStatus;
  }

  /**
   * Get counts by tier
   */
  private async getTierCounts(tenantId?: string): Promise<Record<ApprovalTier, number>> {
    const query = this.approvalRepo.createQueryBuilder('approval');

    if (tenantId) {
      query.where('approval.tenantId = :tenantId', { tenantId });
    }

    const tierCounts = await query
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

    return byTier;
  }

  /**
   * Get count of approvals overdue on SLA
   */
  private async getOverdueSlaCount(tenantId?: string): Promise<number> {
    return this.approvalRepo.count({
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
  }

  /**
   * Get today's approved/rejected counts
   */
  private async getTodayCounts(tenantId?: string): Promise<{ todayApproved: number; todayRejected: number }> {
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

    return { todayApproved, todayRejected };
  }

  /**
   * Get average processing time for completed approvals today
   */
  private async getAvgProcessingTime(tenantId?: string): Promise<number> {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const completedToday = await this.approvalRepo.find({
      where: {
        ...(tenantId ? { tenantId } : {}),
        status: In([ApprovalStatus.APPROVED, ApprovalStatus.REJECTED]),
        reviewedAt: Between(todayStart, new Date()),
      },
    });

    if (completedToday.length === 0) {
      return 0;
    }

    const totalMinutes = completedToday.reduce((sum, approval) => {
      const processingTime = (approval.reviewedAt?.getTime() || 0) - approval.createdAt.getTime();
      return sum + (processingTime / (1000 * 60));
    }, 0);

    return Math.round(totalMinutes / completedToday.length);
  }

  /**
   * Get pending count for a specific assignee
   */
  async getPendingCountForAssignee(assignedTo: string, tenantId?: string): Promise<number> {
    return this.approvalRepo.count({
      where: {
        ...(tenantId ? { tenantId } : {}),
        assignedTo,
        status: In([ApprovalStatus.PENDING, ApprovalStatus.UNDER_REVIEW]),
      },
    });
  }

  /**
   * Get SLA breach risk approvals (within 30 minutes of deadline)
   */
  async getSlaBreachRiskCount(tenantId?: string): Promise<number> {
    const thirtyMinutesFromNow = new Date(Date.now() + 30 * 60 * 1000);

    return this.approvalRepo.count({
      where: {
        ...(tenantId ? { tenantId } : {}),
        slaDeadline: Between(new Date(), thirtyMinutesFromNow),
        status: In([
          ApprovalStatus.PENDING,
          ApprovalStatus.UNDER_REVIEW,
          ApprovalStatus.AWAITING_SENIOR_APPROVAL,
        ]),
      },
    });
  }
}
