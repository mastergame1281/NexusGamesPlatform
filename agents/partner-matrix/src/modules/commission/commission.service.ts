import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { CommissionListQueryDto } from './dto/commission-list.dto';
import { CommissionSummaryResponse } from './dto/commission-summary.dto';
import { getISOWeek, getISOWeekYear, startOfISOWeek, endOfISOWeek, subWeeks, format } from 'date-fns';

@Injectable()
export class CommissionService {
  private readonly logger = new Logger(CommissionService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    @InjectQueue('commission-calculation') private commissionQueue: Queue,
  ) {}

  /**
   * Store commission with tenant context
   */
  private async storeCommission(tenantId: string, commission: any, currency?: string) {
    return this.prisma.commission.create({
      data: {
        tenantId,
        affiliateId: commission.affiliateId,
        playerId: commission.playerId,
        calculationDate: new Date(),
        period: commission.period,
        commissionType: commission.type,
        grossRevenue: commission.grossRevenue,
        netRevenue: commission.netRevenue,
        commissionRate: commission.rate || 0,
        commissionAmount: commission.amount,
        currency: currency || 'BDT',
        productBreakdown: commission.productBreakdown || {},
        status: 'PENDING',
        carryoverAmount: commission.carryover || 0,
      },
    });
  }

  /**
   * Get paginated commission list with filtering
   * Period can be: daily, weekly, monthly, yearly OR a specific period like "2026-01"
   */
  async getCommissionList(tenantId: string, query: CommissionListQueryDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const where: any = { tenantId };

    if (query.affiliateId) where.affiliateId = query.affiliateId;
    if (query.status) where.status = query.status;

    // Handle period - convert period types (daily, weekly, monthly, yearly) to date ranges
    if (query.period) {
      const periodTypes = ['daily', 'weekly', 'monthly', 'yearly'];
      if (periodTypes.includes(query.period.toLowerCase())) {
        // Convert period type to date range filter on calculationDate
        where.calculationDate = this.getPeriodDateRange(query.period.toLowerCase());
      } else {
        // Assume it's a specific period value like "2026-01" or "2026-01-17"
        where.period = query.period;
      }
    }

    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    const [data, total] = await Promise.all([
      this.prisma.commission.findMany({
        where,
        skip,
        take: limit,
        orderBy: { calculationDate: 'desc' },
      }),
      this.prisma.commission.count({ where }),
    ]);

    return {
      data: data.map(c => ({
        id: c.id,
        playerId: c.playerId,
        commissionType: c.commissionType,
        period: c.period,
        grossRevenue: parseFloat(c.grossRevenue.toString()),
        netRevenue: parseFloat(c.netRevenue.toString()),
        commissionAmount: parseFloat(c.commissionAmount.toString()),
        currency: c.currency,
        status: c.status,
        createdAt: c.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get commissions for tenant
   */
  async getCommissions(tenantId: string, filters: {
    affiliateId?: string;
    playerId?: string;
    status?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const page = filters.page || 1;
    const limit = Math.min(filters.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = {
      tenantId,  // ALWAYS filter by tenant
    };

    if (filters.affiliateId) where.affiliateId = filters.affiliateId;
    if (filters.playerId) where.playerId = filters.playerId;
    if (filters.status) where.status = filters.status;
    if (filters.startDate || filters.endDate) {
      where.calculationDate = {};
      if (filters.startDate) where.calculationDate.gte = filters.startDate;
      if (filters.endDate) where.calculationDate.lte = filters.endDate;
    }

    const [data, total] = await Promise.all([
      this.prisma.commission.findMany({
        where,
        include: {
          affiliate: {
            select: {
              id: true,
              code: true,
              companyName: true,
            },
          },
        },
        orderBy: {
          calculationDate: 'desc',
        },
        skip,
        take: limit,
      }),
      this.prisma.commission.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Approve commission with tenant validation
   */
  async approveCommission(tenantId: string, commissionId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const commission = await this.prisma.commission.findFirst({
      where: { id: commissionId, tenantId },
    });

    if (!commission) {
      throw new NotFoundException('Commission not found');
    }

    return this.prisma.commission.update({
      where: { id: commissionId },
      data: { status: 'APPROVED' },
    });
  }

  /**
   * Batch approve commissions with tenant validation
   */
  async approveCommissionsBatch(tenantId: string, commissionIds: string[]) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.commission.updateMany({
      where: { id: { in: commissionIds }, tenantId },
      data: { status: 'APPROVED' },
    });
  }

  /**
   * Get commission summary for affiliate within tenant
   * Supports optional currency filter - if not provided, uses affiliate/tenant default
   */
  async getCommissionSummary(tenantId: string, affiliateId: string, period: string, currency?: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Get affiliate for default currency
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      select: { defaultCurrency: true },
    });

    // Determine the currency to use (priority: param > affiliate default > USD)
    const effectiveCurrency = currency?.toUpperCase() ||
      affiliate?.defaultCurrency ||
      'USD';

    // Build where clause with optional currency filter
    const where: any = {
      tenantId,
      affiliateId,
      period,
    };

    // Filter by currency if specified
    if (currency) {
      where.currency = currency.toUpperCase();
    }

    const commissions = await this.prisma.commission.findMany({ where });

    const total = commissions.reduce(
      (sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()),
      0,
    );

    const byType = commissions.reduce((acc: any, c: any) => {
      acc[c.commissionType] = (acc[c.commissionType] || 0) + parseFloat(c.commissionAmount.toString());
      return acc;
    }, {} as Record<string, number>);

    // byStatus shows amounts, not counts (per frontend spec)
    const byStatus = commissions.reduce((acc: any, c: any) => {
      acc[c.status] = (acc[c.status] || 0) + parseFloat(c.commissionAmount.toString());
      return acc;
    }, {} as Record<string, number>);

    return {
      total: Math.round(total * 100) / 100,
      count: commissions.length,
      currency: effectiveCurrency,
      byStatus,
      byType,
    };
  }

  /**
   * Queue batch calculation for tenant's affiliates.
   * @param tenantId   - tenant identifier
   * @param activityPeriod  - period prefix for PlayerActivity lookups (YYYY-MM or YYYY-MM-DD)
   * @param affiliateIds    - optional pre-filtered list of affiliate IDs
   * @param commissionPeriod - granular commission key (e.g. YYYY-Www, YYYY-MM-DD).
   *                           Defaults to activityPeriod when omitted (manual triggers).
   * @param dateRange - optional explicit date range for weekly scoping
   */
  async queueBatchCalculation(
    tenantId: string,
    activityPeriod: string,
    affiliateIds?: string[],
    commissionPeriod?: string,
    dateRange?: { activityStartDate: string; activityEndDate: string },
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const resolvedCommissionPeriod = commissionPeriod || activityPeriod;

    let ids: string[];

    if (affiliateIds && affiliateIds.length > 0) {
      ids = affiliateIds;
    } else {
      const affiliates = await this.prisma.affiliate.findMany({
        where: { tenantId, status: 'ACTIVE' },
        select: { id: true },
      });
      ids = affiliates.map((a) => a.id);
    }

    for (const affiliateId of ids) {
      await this.commissionQueue.add('calculate-affiliate', {
        tenantId,
        affiliateId,
        period: resolvedCommissionPeriod,
        activityPeriod,
        commissionPeriod: resolvedCommissionPeriod,
        ...(dateRange && {
          activityStartDate: dateRange.activityStartDate,
          activityEndDate: dateRange.activityEndDate,
        }),
      });
    }

    return { queued: ids.length };
  }

  /**
   * Check and award CPA commission based on trigger event
   */
  async checkCpaCommission(
    tenantId: string,
    affiliateId: string,
    playerId: string,
    trigger: 'REGISTRATION' | 'FTD' = 'FTD',
  ): Promise<void> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Get affiliate's active deal (same tenant)
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: {
        deals: {
          where: { isActive: true },
        },
      },
    });

    if (!affiliate || affiliate.deals.length === 0) {
      return;
    }

    const deal = affiliate.deals[0];

    // Check if deal has CPA component
    if (deal.dealType !== 'CPA' && deal.dealType !== 'HYBRID') {
      return;
    }

    // Get CPA requirements from deal terms
    const terms = deal.terms as { cpaTrigger?: string; cpaAmount?: number } | null;
    const cpaTrigger = terms?.cpaTrigger || 'FTD';
    const cpaAmount = terms?.cpaAmount || deal.cpaAmount?.toNumber() || 0;

    if (cpaTrigger !== trigger || cpaAmount <= 0) {
      return;
    }

    // Check if CPA already awarded for this player (same tenant)
    const existingCpa = await this.prisma.commission.findFirst({
      where: {
        tenantId,
        affiliateId,
        playerId,
        commissionType: 'CPA',
      },
    });

    if (existingCpa) {
      return;
    }

    // Award CPA commission with tenant context
    await this.prisma.commission.create({
      data: {
        tenantId,
        affiliateId,
        playerId,
        calculationDate: new Date(),
        period: new Date().toISOString().slice(0, 10),
        commissionType: 'CPA',
        grossRevenue: 0,
        netRevenue: 0,
        commissionRate: 0,
        commissionAmount: cpaAmount,
        currency: deal.currency || 'USD',
        productBreakdown: {},
        status: 'PENDING',
        carryoverAmount: 0,
      },
    });

    await this.eventEmitter.emitAsync('commission.cpa.awarded', {
      tenantId,
      affiliateId,
      playerId,
      amount: cpaAmount,
      trigger,
    });
  }

  /**
   * Accumulate player activity for commission calculation
   */
  async accumulateActivity(
    tenantId: string,
    affiliateId: string,
    playerId: string,
    activity: { bets: number; wins: number; netRevenue: number; productType?: string },
  ): Promise<void> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const period = new Date().toISOString().slice(0, 10); // YYYY-MM-DD format (daily buckets)

    // Check for existing record to determine correct productType merge
    const existing = await this.prisma.playerActivity.findUnique({
      where: {
        playerId_affiliateId_period: {
          playerId,
          affiliateId,
          period,
        },
      },
      select: { productType: true },
    });

    // Determine merged productType: if existing and incoming differ, use 'MIXED'
    let mergedProductType: string | null = activity.productType || null;
    if (existing) {
      const existingType = existing.productType;
      if (existingType && activity.productType && existingType !== activity.productType) {
        mergedProductType = 'MIXED';
      } else if (existingType && !activity.productType) {
        mergedProductType = existingType;
      }
    }

    // Upsert activity accumulation with tenant context
    const result = await this.prisma.playerActivity.upsert({
      where: {
        playerId_affiliateId_period: {
          playerId,
          affiliateId,
          period,
        },
      },
      create: {
        tenantId,
        playerId,
        affiliateId,
        period,
        totalBets: activity.bets,
        totalWins: activity.wins,
        netRevenue: activity.bets - activity.wins, // GGR = bets - wins
        betCount: activity.bets > 0 ? 1 : 0,
        productType: activity.productType || null,
      },
      update: {
        totalBets: { increment: activity.bets },
        totalWins: { increment: activity.wins },
        betCount: activity.bets > 0 ? { increment: 1 } : undefined,
        productType: mergedProductType,
      },
    });

    // Recalculate netRevenue from authoritative bets/wins to prevent drift
    const correctGGR = Number(result.totalBets) - Number(result.totalWins);
    if (Math.abs(correctGGR - Number(result.netRevenue)) > 0.01) {
      await this.prisma.playerActivity.update({
        where: {
          playerId_affiliateId_period: {
            playerId,
            affiliateId,
            period,
          },
        },
        data: { netRevenue: correctGGR },
      });
    }
  }

  /**
   * Get full commission summary with breakdown by status, type, and activity metrics
   * Period can be: daily, weekly, monthly, yearly
   */
  async getSummary(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<CommissionSummaryResponse> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    const dateRange = this.getPeriodDateRange(period);

    const [byStatusData, byTypeData, totals, activityTotals] = await Promise.all([
      this.prisma.commission.groupBy({
        by: ['status'],
        where: { tenantId, affiliateId, calculationDate: dateRange },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.groupBy({
        by: ['commissionType'],
        where: { tenantId, affiliateId, calculationDate: dateRange },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, calculationDate: dateRange },
        _sum: { commissionAmount: true, netRevenue: true, carryoverAmount: true },
        _count: true,
      }),
      this.prisma.playerActivity.aggregate({
        where: { tenantId, affiliateId },
        _sum: { totalBets: true, netRevenue: true },
      }),
    ]);

    const byStatus = { CALCULATED: 0, PAYABLE: 0, SETTLED: 0, HELD: 0, PROCESSING: 0, PAID: 0, PENDING: 0, APPROVED: 0 };
    byStatusData.forEach((item) => {
      const status = item.status as keyof typeof byStatus;
      if (status in byStatus) {
        byStatus[status] = parseFloat(item._sum.commissionAmount?.toString() || '0');
      }
    });

    const byType = {
      PROFIT_LOSS: 0,
      BONUS: 0,
      VIP_CASH_BONUS: 0,
      REVENUE_ADJUSTMENT: 0,
      REFERRAL_COMMISSION: 0,
      PAYMENT_FEE: 0,
    };
    byTypeData.forEach((item) => {
      const commissionType = item.commissionType as keyof typeof byType;
      if (commissionType in byType) {
        byType[commissionType] = parseFloat(item._sum.commissionAmount?.toString() || '0');
      }
    });

    const total = parseFloat(totals._sum.commissionAmount?.toString() || '0');

    return {
      total,
      count: totals._count,
      currency: affiliate.defaultCurrency || 'BDT',
      byStatus,
      byType,
      negativeCarryForward: parseFloat(totals._sum.carryoverAmount?.toString() || '0'),
      earnings: total,
      turnover: parseFloat(activityTotals._sum.totalBets?.toString() || '0'),
      totalProfitLoss: parseFloat(activityTotals._sum.netRevenue?.toString() || '0'),
      revenue: parseFloat(totals._sum.netRevenue?.toString() || '0'),
    };
  }

  /**
   * Convert period string (daily, weekly, monthly, yearly) to date range
   */
  private getPeriodDateRange(period: string): { gte: Date; lte: Date } {
    const now = new Date();
    let start: Date;

    switch (period) {
      case 'daily':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'weekly':
        const dayOfWeek = now.getDay();
        start = new Date(now.getTime() - (dayOfWeek || 7) * 24 * 60 * 60 * 1000);
        break;
      case 'monthly':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'yearly':
        start = new Date(now.getFullYear(), 0, 1);
        break;
      default:
        start = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    return { gte: start, lte: now };
  }

  /**
   * Settle a week's daily CALCULATED records into a single weekly PAYABLE record per affiliate.
   * weekEndDate should be the Sunday that ends the settlement week.
   * Negative carryover carries across weeks.
   */
  async settleWeek(tenantId: string, weekEndDate: Date): Promise<{ settled: number; totalAmount: number }> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Determine the Mon-Sun date range
    const monday = startOfISOWeek(weekEndDate);
    const sunday = endOfISOWeek(weekEndDate);

    // Build the list of YYYY-MM-DD period strings for Mon-Sun
    const periodDates: string[] = [];
    const d = new Date(monday);
    while (d <= sunday) {
      periodDates.push(format(d, 'yyyy-MM-dd'));
      d.setDate(d.getDate() + 1);
    }

    // ISO week string for settlement record
    const isoWeek = getISOWeek(weekEndDate);
    const isoYear = getISOWeekYear(weekEndDate);
    const weekPeriod = `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;

    // Previous week for carryover lookup
    const prevSunday = subWeeks(weekEndDate, 1);
    const prevIsoWeek = getISOWeek(prevSunday);
    const prevIsoYear = getISOWeekYear(prevSunday);
    const prevWeekPeriod = `${prevIsoYear}-W${String(prevIsoWeek).padStart(2, '0')}`;

    // Get all affiliates with CALCULATED records this week
    const affiliateIds = await this.prisma.commission.findMany({
      where: {
        tenantId,
        period: { in: periodDates },
        status: 'CALCULATED' as any,
      },
      select: { affiliateId: true },
      distinct: ['affiliateId'],
    });

    let settled = 0;
    let totalAmount = 0;

    for (const { affiliateId } of affiliateIds) {
      try {
        // Get affiliate's deal config for carryover setting
        const affiliate = await this.prisma.affiliate.findFirst({
          where: { id: affiliateId, tenantId },
          include: { tier: true, deals: { where: { isActive: true }, take: 1 } },
        });

        const dealConfig = (affiliate?.tier?.dealConfig || affiliate?.deals?.[0]) as any;
        const negativeCarryover = dealConfig?.negativeCarryover ?? false;
        const commissionRate = dealConfig?.revSharePercentage || 0;
        const minPayoutAmount = dealConfig?.minPayoutAmount || 0;
        const currency = dealConfig?.currency || 'BDT';

        // Aggregate daily records for this week
        const dailyRecords = await this.prisma.commission.findMany({
          where: {
            tenantId,
            affiliateId,
            period: { in: periodDates },
            status: 'CALCULATED' as any,
          },
        });

        if (dailyRecords.length === 0) continue;

        const weeklyGross = dailyRecords.reduce((sum, r) => sum + Number(r.grossRevenue), 0);
        const weeklyNet = dailyRecords.reduce((sum, r) => sum + Number(r.netRevenue), 0);
        const weeklyCommission = dailyRecords.reduce((sum, r) => sum + Number(r.commissionAmount), 0);

        // Read previous week's carryover
        let previousCarryover = 0;
        if (negativeCarryover) {
          const prevSettlement = await this.prisma.commission.findFirst({
            where: {
              tenantId,
              affiliateId,
              period: prevWeekPeriod,
              status: { in: ['CALCULATED', 'PAYABLE', 'HELD'] as any[] },
            },
            orderBy: { calculationDate: 'desc' },
          });
          previousCarryover = Number(prevSettlement?.carryoverAmount || 0);
        }

        // Apply carryover to weekly commission
        let settlementAmount = weeklyCommission;
        let carryoverAmount = 0;

        if (negativeCarryover) {
          settlementAmount += previousCarryover;
          if (settlementAmount < 0) {
            carryoverAmount = settlementAmount;
            settlementAmount = 0;
          }
        }

        // Minimum payout check
        let status: string = 'PAYABLE';
        if (minPayoutAmount && settlementAmount > 0 && settlementAmount < minPayoutAmount) {
          status = 'HELD';
        }
        if (settlementAmount === 0 && carryoverAmount < 0) {
          status = 'CALCULATED'; // Negative week, not payable
        }

        // Aggregate product breakdown from daily records
        const productBreakdown = dailyRecords.reduce((acc: any, r) => {
          const pb = r.productBreakdown as any;
          if (!pb) return acc;
          acc.totalBets = (acc.totalBets || 0) + (pb.totalBets || 0);
          acc.totalWins = (acc.totalWins || 0) + (pb.totalWins || 0);
          acc.playerCount = (acc.playerCount || 0) + (pb.playerCount || 0);
          return acc;
        }, {});

        // Idempotent: delete existing settlement for this week
        await this.prisma.commission.deleteMany({
          where: { tenantId, affiliateId, period: weekPeriod },
        });

        // Create weekly settlement record
        await this.prisma.commission.create({
          data: {
            tenantId,
            affiliateId,
            playerId: dailyRecords[0].playerId,
            calculationDate: new Date(),
            period: weekPeriod,
            commissionType: dailyRecords[0].commissionType,
            grossRevenue: weeklyGross,
            netRevenue: weeklyNet,
            deductions: dailyRecords.reduce((sum, r) => sum + Number(r.deductions || 0), 0),
            commissionRate,
            commissionAmount: settlementAmount,
            currency,
            productBreakdown,
            status: status as any,
            carryoverAmount,
            metadata: {
              settlementType: 'WEEKLY',
              weekPeriod,
              dailyRecordCount: dailyRecords.length,
              previousCarryover,
              settledAt: new Date().toISOString(),
            },
          },
        });

        // Mark daily records as SETTLED
        await this.prisma.commission.updateMany({
          where: {
            tenantId,
            affiliateId,
            period: { in: periodDates },
            status: 'CALCULATED' as any,
          },
          data: { status: 'SETTLED' as any },
        });

        settled++;
        totalAmount += settlementAmount;
      } catch (error) {
        this.logger.error(`Failed to settle week for affiliate ${affiliateId}`, error);
      }
    }

    return { settled, totalAmount: Math.round(totalAmount * 100) / 100 };
  }
}
