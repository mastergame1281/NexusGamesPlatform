import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';
import { CommissionListQueryDto } from './dto/commission-list.dto';
import { CommissionSummaryResponse } from './dto/commission-summary.dto';

export interface PlayerActivity {
  totalBets: number;
  totalWins: number;
  netRevenue: number;
  bonusAmount?: number;
  chargebackAmount?: number;
}

@Injectable()
export class CommissionService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
    @InjectQueue('commission-calculation') private commissionQueue: Queue,
  ) {}

  /**
   * Calculate commission for player within tenant
   */
  async calculateForPlayer(
    tenantId: string,
    playerId: string,
    activity: PlayerActivity,
    period: string,
  ) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Get player attribution within tenant, including tier for fallback
    const attribution = await this.prisma.playerAttribution.findFirst({
      where: { playerId, tenantId },
      include: { affiliate: { include: { deals: true, tier: true } } },
    });

    if (!attribution || !attribution.affiliate) {
      return { success: false, reason: 'No attribution found' };
    }

    const calculations = [];

    // Resolve effective deal: tier config takes priority, custom override deals override tier,
    // regular deals are only used if no tier is assigned (matches batch processor logic).
    const tier = attribution.affiliate.tier as any;
    const customOverrideDeal = attribution.affiliate.deals.find(
      (d: any) => d.isActive && d.isCustomOverride,
    );
    const activeDeal = attribution.affiliate.deals.find((d: any) => d.isActive);

    if (customOverrideDeal) {
      // Custom override deal takes highest priority
    } else if (tier?.dealConfig) {
      // Tier-based affiliate: commissions calculated by batch processor
      return { success: true, reason: 'Using tier config (calculated by scheduler)' };
    } else if (!activeDeal) {
      return { success: false, reason: 'No active deal or tier config' };
    }

    // At this point, either customOverrideDeal or activeDeal must exist
    // (we returned early above if neither was available)
    const effectiveDeal = customOverrideDeal || activeDeal!;

    // Calculate for direct affiliate using effective deal
    const commission = this.calculateDealCommission(effectiveDeal, attribution.affiliateId, playerId, period, activity);

    if (commission.amount > 0) {
      const stored = await this.storeCommission(tenantId, commission, effectiveDeal.currency);
      calculations.push(stored);
    }

    // Calculate for sub-affiliates in chain (same tenant only)
    const chain = attribution.attributionChain as any[];
    if (chain && chain.length > 0) {
      for (const tier of chain) {
        const tierCommission = await this.calculateTierCommission(
          tenantId,
          tier,
          playerId,
          activity,
          period,
        );
        if (tierCommission && tierCommission.amount > 0) {
          const stored = await this.storeCommission(tenantId, tierCommission);
          calculations.push(stored);
        }
      }
    }

    // Emit event with tenantId
    await this.eventEmitter.emitAsync('commissions.calculated', { tenantId, calculations });

    return { success: true, commissions: calculations };
  }

  private async calculateTierCommission(
    tenantId: string,
    tier: any,
    playerId: string,
    activity: PlayerActivity,
    period: string,
  ) {
    // Get tier affiliate's active deal (same tenant only)
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: tier.affiliateId, tenantId },
      include: { deals: { where: { isActive: true } } },
    });

    if (!affiliate || affiliate.deals.length === 0) {
      return null;
    }

    const deal = affiliate.deals[0];

    // Apply tier reduction from deal terms, defaulting to 50% if not configured
    const subAffiliateShare = (deal.terms as any)?.subAffiliateSharePercent ?? 50;
    const reductionFactor = subAffiliateShare / 100;

    const tierActivity = {
      ...activity,
      netRevenue: activity.netRevenue * reductionFactor,
    };

    return this.calculateDealCommission(deal, tier.affiliateId, playerId, period, tierActivity);
  }

  /**
   * Calculate commission for a deal using pure calc functions
   */
  private calculateDealCommission(
    deal: any,
    affiliateId: string,
    playerId: string,
    period: string,
    activity: PlayerActivity,
  ) {
    const rate = deal.revSharePercentage ? Number(deal.revSharePercentage) : 0;
    let amount = 0;

    switch (deal.dealType) {
      case 'REVENUE_SHARE':
        amount = activity.netRevenue * (rate / 100);
        break;
      case 'CPA':
        amount = deal.cpaAmount ? Number(deal.cpaAmount) : 0;
        break;
      case 'HYBRID':
        amount = activity.netRevenue * (rate / 100);
        if (deal.cpaAmount) amount += Number(deal.cpaAmount);
        break;
      case 'TURNOVER':
        amount = activity.totalBets * (rate / 100);
        break;
      default:
        amount = 0;
    }

    return {
      affiliateId,
      playerId,
      period,
      type: deal.dealType,
      grossRevenue: activity.totalBets - activity.totalWins,
      netRevenue: activity.netRevenue,
      rate,
      amount: Math.max(0, amount),
      productBreakdown: {},
      carryover: 0,
    };
  }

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
   * Queue batch calculation for tenant's affiliates
   */
  async queueBatchCalculation(tenantId: string, period: string, applyCarryover = false, affiliateIds?: string[]) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Queue calculation for specified affiliates, or all active affiliates in this tenant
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
        period,
        applyCarryover,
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
        period: new Date().toISOString().slice(0, 7),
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
    activity: { bets: number; wins: number; netRevenue: number },
  ): Promise<void> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const period = new Date().toISOString().slice(0, 10); // YYYY-MM-DD format (daily granularity)

    // Upsert activity accumulation with tenant context
    await this.prisma.playerActivity.upsert({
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
        netRevenue: activity.netRevenue,
        betCount: activity.bets > 0 ? 1 : 0,
      },
      update: {
        totalBets: { increment: activity.bets },
        totalWins: { increment: activity.wins },
        netRevenue: { increment: activity.netRevenue },
        betCount: activity.bets > 0 ? { increment: 1 } : undefined,
      },
    });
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

    // Negative carry forward is calculated on a weekly cycle (Sunday midnight)
    // Get the start of the current week for activity filtering
    const now = new Date();
    const dayOfWeek = now.getDay();
    const weekStart = new Date(now.getTime() - (dayOfWeek || 7) * 24 * 60 * 60 * 1000);
    weekStart.setHours(0, 0, 0, 0);

    // Activity periods: match both legacy YYYY-MM and new YYYY-MM-DD formats
    const periodMonth = now.toISOString().slice(0, 7);
    const periodMonthEnd = `${periodMonth}-31`; // safe upper bound for string comparison

    const [byStatusData, byTypeData, totals, activityTotals, latestCarryover] = await Promise.all([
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
        _sum: { commissionAmount: true, netRevenue: true },
        _count: true,
      }),
      // Filter activity totals by current month (covers both YYYY-MM and YYYY-MM-DD formats)
      this.prisma.playerActivity.aggregate({
        where: { tenantId, affiliateId, period: { gte: periodMonth, lte: periodMonthEnd } },
        _sum: { totalBets: true, netRevenue: true },
      }),
      // Negative carry forward: weekly cycle — get the latest carryover
      // from the most recent weekly calculation (not sum of all records)
      this.prisma.commission.findFirst({
        where: {
          tenantId,
          affiliateId,
          carryoverAmount: { not: 0 },
          // Only consider carryovers calculated at or after last weekly boundary
          calculationDate: { gte: weekStart },
        },
        orderBy: { calculationDate: 'desc' },
        select: { carryoverAmount: true },
      }),
    ]);

    const byStatus = { PENDING: 0, APPROVED: 0, PROCESSING: 0, PAID: 0 };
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
    const carryForward = parseFloat(latestCarryover?.carryoverAmount?.toString() || '0');

    return {
      total,
      count: totals._count,
      currency: affiliate.defaultCurrency || 'BDT',
      byStatus,
      byType,
      negativeCarryForward: carryForward,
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
}
