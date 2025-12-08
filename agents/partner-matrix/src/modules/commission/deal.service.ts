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
        description: data.description,
        dealType: data.dealType,
        revSharePercentage: data.revSharePercentage,
        useTieredRates: data.useTieredRates || false,
        cpaAmount: data.cpaAmount,
        cpaQualifyingDeposit: data.cpaQualifyingDeposit,
        turnoverPercentage: data.turnoverPercentage,
        hybridConfig: data.hybridConfig,
        currency: data.currency || 'USD',
        calculationPeriod: data.calculationPeriod || 'MONTHLY',
        calculationSettings: data.calculationSettings,
        negativeCarryover: data.negativeCarryover ?? true,
        carryoverConfig: data.carryoverConfig,
        highRollerExclusion: data.highRollerExclusion || false,
        highRollerThreshold: data.highRollerThreshold,
        highRollerConfig: data.highRollerConfig,
        productRates: data.productRates,
        useProductRates: data.useProductRates || false,
        tieredRates: data.tieredRates,
        deductions: data.deductions,
        validFrom: data.validFrom ? new Date(data.validFrom) : new Date(),
        validTo: data.validTo ? new Date(data.validTo) : null,
        notes: data.notes,
        isActive: true,
      },
      include: {
        affiliate: true,
      },
    });
  }

  async updateDeal(dealId: string, data: any) {
    // Convert date strings if provided
    const updateData = { ...data };
    if (updateData.validFrom) updateData.validFrom = new Date(updateData.validFrom);
    if (updateData.validTo) updateData.validTo = new Date(updateData.validTo);

    return this.prisma.commissionDeal.update({
      where: { id: dealId },
      data: updateData,
      include: {
        affiliate: true,
      },
    });
  }

  async getDealById(dealId: string) {
    const deal = await this.prisma.commissionDeal.findUnique({
      where: { id: dealId },
      include: {
        affiliate: true,
      },
    });

    if (!deal) {
      throw new NotFoundException(`Deal ${dealId} not found`);
    }

    return deal;
  }

  async getAllDeals(filters?: {
    affiliateId?: string;
    dealType?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }) {
    const where: any = {};

    if (filters?.affiliateId) where.affiliateId = filters.affiliateId;
    if (filters?.dealType) where.dealType = filters.dealType;
    if (filters?.isActive !== undefined) where.isActive = filters.isActive;

    const page = filters?.page || 1;
    const limit = filters?.limit || 50;
    const skip = (page - 1) * limit;

    const [deals, total] = await Promise.all([
      this.prisma.commissionDeal.findMany({
        where,
        include: {
          affiliate: true,
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.commissionDeal.count({ where }),
    ]);

    return {
      data: deals,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getDeals(affiliateId: string) {
    return this.prisma.commissionDeal.findMany({
      where: { affiliateId },
      include: {
        affiliate: true,
      },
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
