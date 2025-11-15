import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DealService {
  constructor(private prisma: PrismaService) {}

  async createDeal(data: any) {
    return this.prisma.commissionDeal.create({
      data: {
        affiliateId: data.affiliateId,
        name: data.name,
        dealType: data.dealType,
        revSharePercentage: data.revSharePercentage,
        cpaAmount: data.cpaAmount,
        turnoverPercentage: data.turnoverPercentage,
        hybridConfig: data.hybridConfig,
        currency: data.currency || 'USD',
        negativeCarryover: data.negativeCarryover || false,
        highRollerExclusion: data.highRollerExclusion || false,
        highRollerThreshold: data.highRollerThreshold,
        productRates: data.productRates,
        tieredRates: data.tieredRates,
        deductions: data.deductions,
        validFrom: data.validFrom || new Date(),
        validTo: data.validTo,
        isActive: true,
      },
    });
  }

  async updateDeal(dealId: string, data: any) {
    return this.prisma.commissionDeal.update({
      where: { id: dealId },
      data,
    });
  }

  async getDeals(affiliateId: string) {
    return this.prisma.commissionDeal.findMany({
      where: { affiliateId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getActiveDeal(affiliateId: string) {
    const deal = await this.prisma.commissionDeal.findFirst({
      where: {
        affiliateId,
        isActive: true,
      },
    });

    if (!deal) {
      throw new NotFoundException('No active deal found');
    }

    return deal;
  }

  async deactivateDeal(dealId: string) {
    return this.prisma.commissionDeal.update({
      where: { id: dealId },
      data: { isActive: false },
    });
  }

  async createRevShareDeal(
    affiliateId: string,
    percentage: number,
    options?: any,
  ) {
    return this.createDeal({
      affiliateId,
      name: `RevShare ${percentage}%`,
      dealType: 'REVENUE_SHARE',
      revSharePercentage: percentage,
      currency: 'USD',
      ...options,
    });
  }

  async createCPADeal(affiliateId: string, amount: number, options?: any) {
    return this.createDeal({
      affiliateId,
      name: `CPA $${amount}`,
      dealType: 'CPA',
      cpaAmount: amount,
      currency: 'USD',
      ...options,
    });
  }

  async createHybridDeal(
    affiliateId: string,
    config: { cpa: number; revShare: number },
    options?: any,
  ) {
    return this.createDeal({
      affiliateId,
      name: `Hybrid CPA $${config.cpa} + ${config.revShare}%`,
      dealType: 'HYBRID',
      hybridConfig: {
        cpaEnabled: true,
        cpaAmount: config.cpa,
        revSharePercentage: config.revShare,
      },
      currency: 'USD',
      ...options,
    });
  }
}
