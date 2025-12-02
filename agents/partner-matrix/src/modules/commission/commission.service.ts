import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CommissionEngineService, PlayerActivity } from './commission-engine.service';
import { InjectQueue } from '@nestjs/bull';
import { Queue } from 'bull';

@Injectable()
export class CommissionService {
  constructor(
    private prisma: PrismaService,
    private commissionEngine: CommissionEngineService,
    private eventEmitter: EventEmitter2,
    @InjectQueue('commission-calculation') private commissionQueue: Queue,
  ) {}

  async calculateForPlayer(
    playerId: string,
    activity: PlayerActivity,
    period: string,
  ) {
    // Get player attribution
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
      include: { affiliate: { include: { deals: true } } },
    });

    if (!attribution || !attribution.affiliate) {
      return { success: false, reason: 'No attribution found' };
    }

    const calculations = [];

    // Get active deal for affiliate
    const activeDeal = attribution.affiliate.deals.find((d: any) => d.isActive);
    if (!activeDeal) {
      return { success: false, reason: 'No active deal' };
    }

    // Calculate for direct affiliate
    const commission = await this.commissionEngine.calculate({
      dealId: activeDeal.id,
      affiliateId: attribution.affiliateId,
      playerId,
      period,
      activity,
    });

    if (commission.amount > 0) {
      const stored = await this.storeCommission(commission);
      calculations.push(stored);
    }

    // Calculate for sub-affiliates in chain
    const chain = attribution.attributionChain as any[];
    if (chain && chain.length > 0) {
      for (const tier of chain) {
        const tierCommission = await this.calculateTierCommission(
          tier,
          playerId,
          activity,
          period,
        );
        if (tierCommission && tierCommission.amount > 0) {
          const stored = await this.storeCommission(tierCommission);
          calculations.push(stored);
        }
      }
    }

    // Emit event
    await this.eventEmitter.emitAsync('commissions.calculated', calculations);

    return { success: true, commissions: calculations };
  }

  private async calculateTierCommission(
    tier: any,
    playerId: string,
    activity: PlayerActivity,
    period: string,
  ) {
    // Get tier affiliate's active deal
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: tier.affiliateId },
      include: { deals: { where: { isActive: true } } },
    });

    if (!affiliate || affiliate.deals.length === 0) {
      return null;
    }

    const deal = affiliate.deals[0];

    // Apply tier reduction (e.g., sub-affiliates get reduced commission)
    const tierActivity = {
      ...activity,
      netRevenue: activity.netRevenue * 0.5, // 50% for sub-affiliates
    };

    return this.commissionEngine.calculate({
      dealId: deal.id,
      affiliateId: tier.affiliateId,
      playerId,
      period,
      activity: tierActivity,
    });
  }

  private async storeCommission(commission: any) {
    return this.prisma.commission.create({
      data: {
        affiliateId: commission.affiliateId,
        playerId: commission.playerId,
        calculationDate: new Date(),
        period: commission.period,
        commissionType: commission.type,
        grossRevenue: commission.grossRevenue,
        netRevenue: commission.netRevenue,
        commissionRate: commission.rate || 0,
        commissionAmount: commission.amount,
        currency: 'USD', // Should come from deal
        productBreakdown: commission.productBreakdown || {},
        status: 'PENDING',
        carryoverAmount: commission.carryover || 0,
      },
    });
  }

  async getCommissions(filters: {
    affiliateId?: string;
    playerId?: string;
    status?: string;
    startDate?: Date;
    endDate?: Date;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page || 1;
    const limit = Math.min(filters.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where = {
      affiliateId: filters.affiliateId,
      playerId: filters.playerId,
      status: filters.status as any,
      calculationDate: {
        gte: filters.startDate,
        lte: filters.endDate,
      },
    };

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

  async approveCommission(commissionId: string) {
    return this.prisma.commission.update({
      where: { id: commissionId },
      data: { status: 'APPROVED' },
    });
  }

  async approveCommissionsBatch(commissionIds: string[]) {
    return this.prisma.commission.updateMany({
      where: { id: { in: commissionIds } },
      data: { status: 'APPROVED' },
    });
  }

  async getCommissionSummary(affiliateId: string, period: string) {
    const commissions = await this.prisma.commission.findMany({
      where: {
        affiliateId,
        period,
      },
    });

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
      total,
      count: commissions.length,
      currency: commissions[0]?.currency || 'USD',
      byStatus,
      byType,
    };
  }

  async queueBatchCalculation(period: string) {
    // Queue calculation for all active affiliates
    const affiliates = await this.prisma.affiliate.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });

    for (const affiliate of affiliates) {
      await this.commissionQueue.add('calculate-affiliate', {
        affiliateId: affiliate.id,
        period,
      });
    }

    return { queued: affiliates.length };
  }

  /**
   * Check and award CPA commission based on trigger event
   */
  async checkCpaCommission(
    affiliateId: string,
    playerId: string,
    trigger: 'REGISTRATION' | 'FTD' = 'FTD',
  ): Promise<void> {
    // Get affiliate's active deal
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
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

    // Check if CPA already awarded for this player
    const existingCpa = await this.prisma.commission.findFirst({
      where: {
        affiliateId,
        playerId,
        commissionType: 'CPA',
      },
    });

    if (existingCpa) {
      return;
    }

    // Award CPA commission
    await this.prisma.commission.create({
      data: {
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
    affiliateId: string,
    playerId: string,
    activity: { bets: number; wins: number; netRevenue: number },
  ): Promise<void> {
    const period = new Date().toISOString().slice(0, 7); // YYYY-MM format

    // Upsert activity accumulation
    await this.prisma.playerActivity.upsert({
      where: {
        playerId_affiliateId_period: {
          playerId,
          affiliateId,
          period,
        },
      },
      create: {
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
}
