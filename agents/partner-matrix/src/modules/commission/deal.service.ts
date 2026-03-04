import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../../prisma/prisma.service';
import { CommissionDeal } from '@prisma/client';
import { DealConfig, EffectiveDealResponse } from './interfaces/deal-config.interface';

@Injectable()
export class DealService {
  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  async createDeal(tenantId: string, data: any) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate affiliate belongs to tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: data.affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found in this tenant');
    }

    return this.prisma.commissionDeal.create({
      data: {
        tenantId,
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

  async updateDeal(tenantId: string, dealId: string, data: any) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify deal belongs to tenant
    const deal = await this.prisma.commissionDeal.findFirst({
      where: { id: dealId, tenantId },
    });

    if (!deal) {
      throw new NotFoundException('Deal not found');
    }

    // Convert date strings if provided
    const updateData = { ...data };
    if (updateData.validFrom) updateData.validFrom = new Date(updateData.validFrom);
    if (updateData.validTo) updateData.validTo = new Date(updateData.validTo);

    // Prevent tenantId modification
    delete updateData.tenantId;

    return this.prisma.commissionDeal.update({
      where: { id: dealId },
      data: updateData,
      include: {
        affiliate: true,
      },
    });
  }

  async getDealById(tenantId: string, dealId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const deal = await this.prisma.commissionDeal.findFirst({
      where: { id: dealId, tenantId },
      include: {
        affiliate: true,
      },
    });

    if (!deal) {
      throw new NotFoundException(`Deal ${dealId} not found`);
    }

    return deal;
  }

  async getAllDeals(tenantId: string, filters?: {
    affiliateId?: string;
    dealType?: string;
    isActive?: boolean;
    page?: number;
    limit?: number;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const where: any = {
      tenantId,
    };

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

  async getDeals(tenantId: string, affiliateId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    return this.prisma.commissionDeal.findMany({
      where: { tenantId, affiliateId },
      include: {
        affiliate: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getActiveDeal(tenantId: string, affiliateId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const deal = await this.prisma.commissionDeal.findFirst({
      where: {
        tenantId,
        affiliateId,
        isActive: true,
      },
    });

    if (!deal) {
      throw new NotFoundException('No active deal found');
    }

    return deal;
  }

  async deactivateDeal(tenantId: string, dealId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify deal belongs to tenant
    const deal = await this.prisma.commissionDeal.findFirst({
      where: { id: dealId, tenantId },
    });

    if (!deal) {
      throw new NotFoundException('Deal not found');
    }

    return this.prisma.commissionDeal.update({
      where: { id: dealId },
      data: { isActive: false },
    });
  }

  async createRevShareDeal(
    tenantId: string,
    affiliateId: string,
    percentage: number,
    options?: any,
  ) {
    return this.createDeal(tenantId, {
      affiliateId,
      name: `RevShare ${percentage}%`,
      dealType: 'REVENUE_SHARE',
      revSharePercentage: percentage,
      currency: 'USD',
      ...options,
    });
  }

  async createCPADeal(tenantId: string, affiliateId: string, amount: number, options?: any) {
    return this.createDeal(tenantId, {
      affiliateId,
      name: `CPA $${amount}`,
      dealType: 'CPA',
      cpaAmount: amount,
      currency: 'USD',
      ...options,
    });
  }

  async createHybridDeal(
    tenantId: string,
    affiliateId: string,
    config: { cpa: number; revShare: number },
    options?: any,
  ) {
    return this.createDeal(tenantId, {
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

  /**
   * Get effective deal for affiliate - checks custom override first, then tier
   * Returns the resolved deal configuration with source information
   */
  async getEffectiveDeal(tenantId: string, affiliateId: string): Promise<EffectiveDealResponse> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // 1. Check for active custom deal (isCustomOverride = true)
    const customDeal = await this.prisma.commissionDeal.findFirst({
      where: {
        tenantId,
        affiliateId,
        isActive: true,
        isCustomOverride: true,
      },
    });

    if (customDeal) {
      return {
        deal: this.mapDealToConfig(customDeal),
        source: 'custom',
        sourceId: customDeal.id,
        sourceName: customDeal.name,
      };
    }

    // 2. Fall back to tier deal
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { tier: true },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    if (!affiliate.tier) {
      throw new NotFoundException('Affiliate has no tier assigned');
    }

    return {
      deal: affiliate.tier.dealConfig as unknown as DealConfig,
      source: 'tier',
      sourceId: affiliate.tier.id,
      sourceName: affiliate.tier.name,
    };
  }

  /**
   * Remove custom deal for affiliate (revert to tier-based deal)
   * Deactivates all custom override deals for the affiliate
   */
  async removeCustomDeal(tenantId: string, affiliateId: string): Promise<{ removed: number; effectiveDeal: EffectiveDealResponse }> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate affiliate exists and belongs to tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { tier: true },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    if (!affiliate.tier) {
      throw new NotFoundException('Affiliate has no tier assigned - cannot revert to tier deal');
    }

    // Deactivate all custom override deals for this affiliate
    const result = await this.prisma.commissionDeal.updateMany({
      where: {
        tenantId,
        affiliateId,
        isCustomOverride: true,
        isActive: true,
      },
      data: {
        isActive: false,
      },
    });

    // Emit event for deal change
    await this.eventEmitter.emitAsync('deal.custom.removed', {
      tenantId,
      affiliateId,
      removedCount: result.count,
      newDealSource: 'tier',
      tierId: affiliate.tier.id,
      tierName: affiliate.tier.name,
    });

    // Return the new effective deal (tier-based)
    const effectiveDeal = await this.getEffectiveDeal(tenantId, affiliateId);

    return {
      removed: result.count,
      effectiveDeal,
    };
  }

  /**
   * Helper to map CommissionDeal entity to DealConfig interface
   */
  private mapDealToConfig(deal: CommissionDeal): DealConfig {
    return {
      dealType: deal.dealType as DealConfig['dealType'],
      revSharePercentage: deal.revSharePercentage?.toNumber(),
      turnoverPercentage: deal.turnoverPercentage?.toNumber(),
      cpaAmount: deal.cpaAmount?.toNumber(),
      cpaQualifyingDeposit: deal.cpaQualifyingDeposit?.toNumber(),
      hybridConfig: deal.hybridConfig as DealConfig['hybridConfig'],
      currency: deal.currency,
      calculationPeriod: deal.calculationPeriod as DealConfig['calculationPeriod'],
      negativeCarryover: deal.negativeCarryover,
      highRollerExclusion: deal.highRollerExclusion,
      productRates: deal.productRates as DealConfig['productRates'],
      deductions: deal.deductions as DealConfig['deductions'],
    };
  }
}
