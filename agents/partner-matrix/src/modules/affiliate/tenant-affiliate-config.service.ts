import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateTenantAffiliateConfigDto,
  UpdateTenantAffiliateConfigDto,
} from './dto/tenant-affiliate-config.dto';

@Injectable()
export class TenantAffiliateConfigService {
  private readonly logger = new Logger(TenantAffiliateConfigService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Create affiliate configuration for a tenant
   */
  async create(tenantId: string, dto: CreateTenantAffiliateConfigDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Check if config already exists for this tenant
    const existing = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    if (existing) {
      throw new ConflictException('Affiliate configuration already exists for this tenant');
    }

    const config = await this.prisma.tenantAffiliateConfig.create({
      data: {
        tenantId,
        commissionType: dto.commissionType,
        revenueSharePercent: dto.revenueSharePercent,
        cpaAmount: dto.cpaAmount,
        trackingDomain: dto.trackingDomain,
        cookieDurationDays: dto.cookieDurationDays,
        postbackUrls: (dto.postbackUrls || {}) as any,
        defaultDealTemplate: (dto.defaultDealTemplate || {}) as any,
      },
    });

    this.logger.log(`Created affiliate config for tenant ${tenantId}`);

    return this.transformResponse(config);
  }

  /**
   * Find affiliate configuration by tenant ID
   */
  async findByTenantId(tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const config = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    if (!config) {
      throw new NotFoundException(`Affiliate configuration not found for tenant ${tenantId}`);
    }

    return this.transformResponse(config);
  }

  /**
   * Update affiliate configuration for a tenant
   */
  async update(tenantId: string, dto: UpdateTenantAffiliateConfigDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify config exists
    const existing = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    if (!existing) {
      throw new NotFoundException(`Affiliate configuration not found for tenant ${tenantId}`);
    }

    const updateData: any = {};

    if (dto.commissionType !== undefined) {
      updateData.commissionType = dto.commissionType;
    }
    if (dto.revenueSharePercent !== undefined) {
      updateData.revenueSharePercent = dto.revenueSharePercent;
    }
    if (dto.cpaAmount !== undefined) {
      updateData.cpaAmount = dto.cpaAmount;
    }
    if (dto.trackingDomain !== undefined) {
      updateData.trackingDomain = dto.trackingDomain;
    }
    if (dto.cookieDurationDays !== undefined) {
      updateData.cookieDurationDays = dto.cookieDurationDays;
    }
    if (dto.postbackUrls !== undefined) {
      updateData.postbackUrls = dto.postbackUrls;
    }
    if (dto.defaultDealTemplate !== undefined) {
      updateData.defaultDealTemplate = dto.defaultDealTemplate;
    }

    const config = await this.prisma.tenantAffiliateConfig.update({
      where: { tenantId },
      data: updateData,
    });

    this.logger.log(`Updated affiliate config for tenant ${tenantId}`);

    return this.transformResponse(config);
  }

  /**
   * Delete affiliate configuration for a tenant
   */
  async delete(tenantId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Verify config exists
    const existing = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    if (!existing) {
      throw new NotFoundException(`Affiliate configuration not found for tenant ${tenantId}`);
    }

    await this.prisma.tenantAffiliateConfig.delete({
      where: { tenantId },
    });

    this.logger.log(`Deleted affiliate config for tenant ${tenantId}`);

    return { success: true, message: 'Affiliate configuration deleted successfully' };
  }

  /**
   * Get or create affiliate configuration for a tenant (upsert)
   */
  async getOrCreate(tenantId: string, defaults?: CreateTenantAffiliateConfigDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const existing = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    if (existing) {
      return this.transformResponse(existing);
    }

    // Create with defaults if not found
    const config = await this.prisma.tenantAffiliateConfig.create({
      data: {
        tenantId,
        commissionType: defaults?.commissionType,
        revenueSharePercent: defaults?.revenueSharePercent,
        cpaAmount: defaults?.cpaAmount,
        trackingDomain: defaults?.trackingDomain,
        cookieDurationDays: defaults?.cookieDurationDays,
        postbackUrls: (defaults?.postbackUrls || {}) as any,
        defaultDealTemplate: (defaults?.defaultDealTemplate || {}) as any,
      },
    });

    this.logger.log(`Created default affiliate config for tenant ${tenantId}`);

    return this.transformResponse(config);
  }

  /**
   * Transform database response to API response format
   */
  private transformResponse(config: any) {
    return {
      id: config.id,
      tenantId: config.tenantId,
      commissionType: config.commissionType,
      revenueSharePercent: Number(config.revenueSharePercent),
      cpaAmount: Number(config.cpaAmount),
      trackingDomain: config.trackingDomain,
      cookieDurationDays: config.cookieDurationDays,
      postbackUrls: config.postbackUrls || {},
      defaultDealTemplate: config.defaultDealTemplate || {},
      createdAt: config.createdAt,
      updatedAt: config.updatedAt,
    };
  }
}
