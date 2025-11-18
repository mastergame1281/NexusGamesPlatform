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
  }) {
    return this.prisma.commission.findMany({
      where: {
        affiliateId: filters.affiliateId,
        playerId: filters.playerId,
        status: filters.status as any,
        calculationDate: {
          gte: filters.startDate,
          lte: filters.endDate,
        },
      },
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
    });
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

    const byStatus = commissions.reduce((acc: any, c: any) => {
      acc[c.status] = (acc[c.status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      period,
      total,
      count: commissions.length,
      byType,
      byStatus,
      currency: commissions[0]?.currency || 'USD',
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
}
