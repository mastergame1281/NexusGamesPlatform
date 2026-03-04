import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface CommissionContext {
  dealId: string;
  affiliateId: string;
  playerId: string;
  period: string;
  activity: PlayerActivity;
}

export interface PlayerActivity {
  playerId: string;
  grossRevenue: number;
  netRevenue: number;
  deposits: number;
  withdrawals: number;
  bonusCosts: number;
  productBreakdown: ProductActivity[];
  isNewPlayer: boolean;
  isHighRoller: boolean;
  totalBets: number;
}

export interface ProductActivity {
  product: string;
  ggr: number;
  ngr: number;
  bets: number;
  wins: number;
}

export interface Commission {
  affiliateId: string;
  playerId: string;
  dealId: string;
  type: string;
  amount: number;
  rate?: number;
  period: string;
  grossRevenue: number;
  netRevenue: number;
  productBreakdown: any;
  carryover?: number;
}

@Injectable()
export class CommissionEngineService {
  constructor(private prisma: PrismaService) {}

  async calculate(context: CommissionContext): Promise<Commission> {
    const deal = await this.prisma.commissionDeal.findUnique({
      where: { id: context.dealId },
    });

    if (!deal) {
      throw new Error('Commission deal not found');
    }

    // Check high roller exclusion
    if (deal.highRollerExclusion && context.activity.isHighRoller) {
      return this.createZeroCommission(context, 'HIGH_ROLLER_EXCLUDED');
    }

    // Calculate based on deal type
    switch (deal.dealType) {
      case 'REVENUE_SHARE':
        return this.calculateRevShare(context, deal);
      case 'CPA':
        return this.calculateCPA(context, deal);
      case 'HYBRID':
        return this.calculateHybrid(context, deal);
      case 'TURNOVER':
        return this.calculateTurnover(context, deal);
      case 'CUSTOM':
        return this.calculateCustom(context, deal);
      default:
        throw new Error(`Unknown deal type: ${deal.dealType}`);
    }
  }

  private async calculateRevShare(
    context: CommissionContext,
    deal: any,
  ): Promise<Commission> {
    let netRevenue = context.activity.netRevenue;

    // Apply deductions
    if (deal.deductions) {
      netRevenue = this.applyDeductions(netRevenue, deal.deductions);
    }

    // Determine rate (tiered or flat)
    const rate = this.determineRevShareRate(
      context.activity.grossRevenue,
      deal,
    );

    // Carryover is applied to net revenue (not commission).
    // If net revenue is negative, the full negative net revenue carries forward.
    let commission = 0;
    let newCarryover = 0;

    if (deal.negativeCarryover) {
      const result = await this.prisma.$transaction(async (tx) => {
        const co = await this.getCarryover(context.affiliateId, context.period, deal.tenantId, tx);
        const adjustedNetRevenue = netRevenue + co;
        let comm = 0;
        let nco = 0;
        if (adjustedNetRevenue < 0) {
          // Net revenue still negative after carryover — carry forward the full net revenue
          nco = adjustedNetRevenue;
          comm = 0;
          await this.updateCarryover(context.affiliateId, context.period, nco, deal.tenantId, tx);
        } else {
          comm = adjustedNetRevenue * (rate / 100);
        }
        return { commission: comm, carryover: nco };
      });
      commission = result.commission;
      newCarryover = result.carryover;
    } else {
      commission = netRevenue * (rate / 100);
    }

    // Calculate product breakdown
    const productBreakdown = this.calculateProductBreakdown(
      context.activity.productBreakdown,
      rate,
      deal.productRates,
    );

    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: 'REVENUE_SHARE',
      amount: commission,
      rate,
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: context.activity.netRevenue,
      productBreakdown,
      carryover: newCarryover,
    };
  }

  private async calculateCPA(
    context: CommissionContext,
    deal: any,
  ): Promise<Commission> {
    // CPA only paid for new players with first deposit
    if (!context.activity.isNewPlayer || context.activity.deposits === 0) {
      return this.createZeroCommission(context, 'NOT_ELIGIBLE_CPA');
    }

    // Check if CPA already paid for this player
    const existingCpa = await this.prisma.commission.findFirst({
      where: {
        tenantId: deal.tenantId,
        playerId: context.playerId,
        affiliateId: context.affiliateId,
        commissionType: 'CPA',
      },
    });

    if (existingCpa) {
      return this.createZeroCommission(context, 'CPA_ALREADY_PAID');
    }

    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: 'CPA',
      amount: parseFloat(deal.cpaAmount.toString()),
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: context.activity.netRevenue,
      productBreakdown: {},
    };
  }

  private async calculateHybrid(
    context: CommissionContext,
    deal: any,
  ): Promise<Commission> {
    const config = deal.hybridConfig as any;

    // Calculate CPA component
    let cpaAmount = 0;
    if (
      context.activity.isNewPlayer &&
      context.activity.deposits > 0 &&
      config.cpaEnabled
    ) {
      const existingCpa = await this.prisma.commission.findFirst({
        where: {
          tenantId: deal.tenantId,
          playerId: context.playerId,
          affiliateId: context.affiliateId,
          commissionType: 'HYBRID',
        },
      });

      if (!existingCpa) {
        cpaAmount = parseFloat(config.cpaAmount || 0);
      }
    }

    // Calculate RevShare component
    const revShareRate = config.revSharePercentage || 0;
    const revShareAmount =
      context.activity.netRevenue * (revShareRate / 100);

    const totalAmount = cpaAmount + revShareAmount;

    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: 'HYBRID',
      amount: totalAmount,
      rate: revShareRate,
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: context.activity.netRevenue,
      productBreakdown: {
        cpa: cpaAmount,
        revShare: revShareAmount,
      },
    };
  }

  private async calculateTurnover(
    context: CommissionContext,
    deal: any,
  ): Promise<Commission> {
    const turnoverRate = parseFloat(deal.turnoverPercentage?.toString() || '0');
    const totalBets = context.activity.totalBets;

    const commission = totalBets * (turnoverRate / 100);

    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: 'TURNOVER',
      amount: commission,
      rate: turnoverRate,
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: totalBets,
      productBreakdown: this.calculateProductBreakdown(
        context.activity.productBreakdown,
        turnoverRate,
        deal.productRates,
      ),
    };
  }

  private async calculateCustom(
    context: CommissionContext,
    deal: any,
  ): Promise<Commission> {
    const config = deal.calculationSettings as any;
    if (!config || !config.formula) {
      return this.createZeroCommission(context, 'CUSTOM_NO_CONFIG');
    }

    const base = config.formula === 'TURNOVER'
      ? context.activity.totalBets
      : context.activity.netRevenue;
    const rate = parseFloat(config.rate?.toString() || '0');
    let amount = base * (rate / 100);

    if (config.deductions) {
      amount = this.applyDeductions(amount, config.deductions);
    }
    if (config.maxCommission && amount > config.maxCommission) {
      amount = config.maxCommission;
    }
    if (config.minCommission && amount < config.minCommission) {
      amount = config.minCommission;
    }

    let newCarryover = 0;

    if (deal.negativeCarryover) {
      const result = await this.prisma.$transaction(async (tx) => {
        const co = await this.getCarryover(context.affiliateId, context.period, deal.tenantId, tx);
        const adjustedBase = base + co;
        let comm = 0;
        let nco = 0;
        if (adjustedBase < 0) {
          nco = adjustedBase;
          comm = 0;
          await this.updateCarryover(context.affiliateId, context.period, nco, deal.tenantId, tx);
        } else {
          comm = adjustedBase * (rate / 100);
          if (config.maxCommission && comm > config.maxCommission) {
            comm = config.maxCommission;
          }
          if (config.minCommission && comm < config.minCommission) {
            comm = config.minCommission;
          }
        }
        return { amount: comm, carryover: nco };
      });
      amount = result.amount;
      newCarryover = result.carryover;
    }

    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: 'CUSTOM',
      amount,
      rate,
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: context.activity.netRevenue,
      productBreakdown: this.calculateProductBreakdown(
        context.activity.productBreakdown, rate, config.productRates,
      ),
      carryover: newCarryover,
    };
  }

  private determineRevShareRate(grossRevenue: number, deal: any): number {
    // Check for tiered rates
    if (deal.tieredRates) {
      const tiers = deal.tieredRates as any[];
      for (const tier of tiers) {
        if (
          grossRevenue >= tier.from &&
          (tier.to === null || grossRevenue <= tier.to)
        ) {
          return tier.rate;
        }
      }
    }

    // Return flat rate
    return parseFloat(deal.revSharePercentage?.toString() || '0');
  }

  private applyDeductions(revenue: number, deductions: any): number {
    let result = revenue;

    // Percentage-based fees
    if (deductions.platformFeePercentage) {
      result -= revenue * (deductions.platformFeePercentage / 100);
    }
    if (deductions.paymentProcessingPercentage) {
      result -= revenue * (deductions.paymentProcessingPercentage / 100);
    }

    // Flat amount deductions
    if (typeof deductions.chargebacks === 'number') {
      result -= deductions.chargebacks;
    }
    if (typeof deductions.bonuses === 'number') {
      result -= deductions.bonuses;
    }
    if (typeof deductions.adminFees === 'number') {
      result -= deductions.adminFees;
    }

    return result;
  }

  private calculateProductBreakdown(
    products: ProductActivity[],
    baseRate: number,
    productRates?: any,
  ): any {
    const breakdown: any = {};

    for (const product of products) {
      const rate = productRates?.[product.product] || baseRate;
      breakdown[product.product] = {
        revenue: product.ngr,
        rate,
        commission: product.ngr * (rate / 100),
      };
    }

    return breakdown;
  }

  async getCarryover(
    affiliateId: string,
    period: string,
    tenantId?: string,
    tx?: any,
  ): Promise<number> {
    const prisma = tx || this.prisma;
    const where: any = {
      affiliateId,
      period: { lt: period },
      carryoverAmount: { not: 0 },
    };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const lastCommission = await prisma.commission.findFirst({
      where,
      orderBy: { calculationDate: 'desc' },
    });

    return parseFloat(lastCommission?.carryoverAmount?.toString() || '0');
  }

  private async updateCarryover(
    affiliateId: string,
    period: string,
    amount: number,
    tenantId?: string,
    tx?: any,
  ): Promise<void> {
    const prisma = tx || this.prisma;
    // Find the most recent commission for this affiliate/period to store carryover
    const where: any = { affiliateId, period };
    if (tenantId) {
      where.tenantId = tenantId;
    }

    const existing = await prisma.commission.findFirst({
      where,
      orderBy: { calculationDate: 'desc' },
    });

    if (existing) {
      await prisma.commission.update({
        where: { id: existing.id },
        data: { carryoverAmount: amount },
      });
    } else if (tenantId) {
      // Create a carryover-only record to persist negative balance
      await prisma.commission.create({
        data: {
          tenantId,
          affiliateId,
          playerId: 'SYSTEM_CARRYOVER',
          calculationDate: new Date(),
          period,
          commissionType: 'CARRYOVER',
          grossRevenue: 0,
          netRevenue: 0,
          commissionRate: 0,
          commissionAmount: 0,
          currency: 'USD',
          productBreakdown: {},
          status: 'PENDING',
          carryoverAmount: amount,
        },
      });
    }
  }

  private createZeroCommission(
    context: CommissionContext,
    reason: string,
  ): Commission {
    return {
      affiliateId: context.affiliateId,
      playerId: context.playerId,
      dealId: context.dealId,
      type: reason,
      amount: 0,
      period: context.period,
      grossRevenue: context.activity.grossRevenue,
      netRevenue: context.activity.netRevenue,
      productBreakdown: {},
    };
  }
}
