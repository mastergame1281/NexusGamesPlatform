import { Injectable, Logger, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAffiliateFromAuthDto } from './dto/create-affiliate.dto';
import { PlayerRegisteredDto } from './dto/player-registered.dto';
import { CommissionService } from '../commission/commission.service';
import { nanoid } from 'nanoid';

@Injectable()
export class InternalService {
  private readonly logger = new Logger(InternalService.name);

  constructor(
    private prisma: PrismaService,
    private commissionService: CommissionService,
  ) {}

  /**
   * Create affiliate from auth-service registration
   * Called by auth-service after creating user identity
   */
  async createAffiliateFromAuth(tenantId: string, dto: CreateAffiliateFromAuthDto) {
    // Check if affiliate already exists
    const existing = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        OR: [{ id: dto.userId }, { contactEmail: dto.email }],
      },
    });

    if (existing) {
      throw new ConflictException(`Affiliate already exists: ${dto.email}`);
    }

    // Generate unique affiliate code
    const code = await this.generateUniqueCode(tenantId);

    // Generate API key
    const apiKey = `pm_${nanoid(32)}`;

    // Handle parent referral
    let parentId: string | null = null;
    let tierLevel = 1;

    if (dto.referralCode) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { code: dto.referralCode, tenantId },
      });
      if (parent) {
        parentId = parent.id;
        tierLevel = parent.tierLevel + 1;
      }
    }

    // Resolve default tier for tenant (auto-create if missing)
    const defaultTier = await this.getOrCreateDefaultTier(tenantId);

    // Create affiliate with auth-service UUID
    const affiliate = await this.prisma.affiliate.create({
      data: {
        id: dto.userId, // Use same UUID as auth-service
        tenantId,
        code,
        companyName: dto.companyName,
        contactEmail: dto.email,
        website: dto.website,
        type: 'AFFILIATE',
        parentId,
        tierId: defaultTier.id,
        status: 'ACTIVE', // Active since auth-service verified
        kycStatus: 'NOT_STARTED',
        passwordHash: null, // No password - auth-service handles auth
        apiKey,
        tierLevel,
        defaultCurrency: 'USD',
        timezone: 'UTC',
        language: 'en',
      },
    });

    this.logger.log(`Created affiliate from auth-service: ${affiliate.id} (${dto.email}), code: ${code}, tier: ${defaultTier.name}`);

    return {
      id: affiliate.id,
      code: affiliate.code,
      email: affiliate.contactEmail,
      companyName: affiliate.companyName,
      apiKey: affiliate.apiKey,
      tierLevel: affiliate.tierLevel,
      tierId: defaultTier.id,
    };
  }

  /**
   * Get affiliate by ID for auth-service
   */
  async getAffiliate(tenantId: string, affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: {
        parent: {
          select: { id: true, code: true, companyName: true },
        },
      },
    });

    if (!affiliate) {
      throw new NotFoundException(`Affiliate ${affiliateId} not found`);
    }

    return affiliate;
  }

  /**
   * Get affiliate claims for token enrichment
   */
  async getAffiliateClaims(tenantId: string, affiliateId: string): Promise<Record<string, any> | null> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) return null;

    return {
      tenantId: affiliate.tenantId,
      code: affiliate.code,
      tierLevel: affiliate.tierLevel,
      type: affiliate.type,
      status: affiliate.status,
    };
  }

  /**
   * Handle player registration for affiliate attribution
   * Called by gammatrix-core after creating a player with an affiliate code
   */
  async handlePlayerRegistered(dto: PlayerRegisteredDto): Promise<{
    success: boolean;
    affiliateId?: string;
    attributionType?: string;
    reason?: string;
  }> {
    const { tenantId, playerId, affiliateCode, clickId } = dto;

    // Check if attribution already exists (idempotency)
    const existing = await this.prisma.playerAttribution.findFirst({
      where: { playerId, tenantId },
    });

    if (existing) {
      this.logger.debug(`Attribution already exists for player ${playerId}`);
      return { success: true, affiliateId: existing.affiliateId, attributionType: existing.attributionType };
    }

    // Resolve affiliate from code or clickId
    let affiliateId: string | null = null;
    let attributionType = 'DIRECT_CODE';

    if (affiliateCode) {
      const affiliate = await this.prisma.affiliate.findFirst({
        where: { code: affiliateCode, tenantId },
        select: { id: true, status: true },
      });

      if (!affiliate) {
        this.logger.warn(`Affiliate code ${affiliateCode} not found in tenant ${tenantId}`);
        return { success: false, reason: `Affiliate code ${affiliateCode} not found` };
      }

      if (affiliate.status !== 'ACTIVE') {
        this.logger.warn(`Affiliate ${affiliateCode} is not active (status: ${affiliate.status})`);
        return { success: false, reason: `Affiliate not active` };
      }

      affiliateId = affiliate.id;
    }

    // Try clickId-based attribution if no affiliate code
    if (!affiliateId && clickId) {
      const click = await this.prisma.trackingClick.findUnique({
        where: { clickId },
        select: { affiliateId: true },
      });

      if (click) {
        affiliateId = click.affiliateId;
        attributionType = 'LAST_CLICK';
        this.logger.log(`Resolved clickId ${clickId} to affiliate ${affiliateId}`);
      }
    }

    if (!affiliateId) {
      this.logger.debug(`Player ${playerId} registered without affiliate attribution`);
      return { success: false, reason: 'No affiliate attribution data' };
    }

    // Build attribution chain
    const attributionChain = await this.buildAttributionChain(affiliateId);

    // Create attribution record
    try {
      await this.prisma.playerAttribution.create({
        data: {
          tenantId,
          playerId,
          affiliateId,
          clickId: clickId || null,
          attributionType,
          registrationDate: new Date(),
          source: dto.source || null,
          medium: dto.medium || null,
          campaign: dto.campaign || null,
          attributionChain,
        },
      });

      this.logger.log(`Created attribution: player ${playerId} -> affiliate ${affiliateId} (${attributionType}) in tenant ${tenantId}`);
    } catch (error) {
      this.logger.error(`Failed to create attribution for player ${playerId}: ${error.message}`);
      return { success: false, reason: `Attribution creation failed: ${error.message}` };
    }

    // Mark click as converted if applicable
    if (clickId) {
      try {
        await this.prisma.trackingClick.update({
          where: { clickId },
          data: { converted: true, convertedAt: new Date() },
        });
      } catch (error) {
        this.logger.warn(`Failed to mark click ${clickId} as converted: ${error.message}`);
      }
    }

    // Check for CPA commission on registration
    try {
      await this.commissionService.checkCpaCommission(tenantId, affiliateId, playerId, 'REGISTRATION');
    } catch (error) {
      this.logger.warn(`CPA commission check failed for player ${playerId}: ${error.message}`);
    }

    return { success: true, affiliateId, attributionType };
  }

  /**
   * Build attribution chain for affiliate hierarchy
   */
  private async buildAttributionChain(affiliateId: string): Promise<any[]> {
    const chain: Array<{ affiliateId: string; code: string; type: string; level: number }> = [];
    let currentId: string | null = affiliateId;
    const visited = new Set<string>();

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);

      const result = await this.prisma.affiliate.findUnique({
        where: { id: currentId },
        select: { id: true, code: true, type: true, tierLevel: true, parentId: true },
      }) as { id: string; code: string; type: string; tierLevel: number; parentId: string | null } | null;

      if (!result) break;

      chain.push({
        affiliateId: result.id,
        code: result.code,
        type: result.type,
        level: result.tierLevel,
      });

      currentId = result.parentId;
    }

    return chain;
  }

  /**
   * Get or create the default tier for a tenant
   * Uses TenantAffiliateConfig to build deal config if auto-creating
   */
  private async getOrCreateDefaultTier(tenantId: string) {
    const existing = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });

    if (existing) return existing;

    // Auto-create default tier from tenant config
    const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({
      where: { tenantId },
    });

    const dealConfig = {
      dealType: tenantConfig?.commissionType || 'REVENUE_SHARE',
      revSharePercentage: tenantConfig ? Number(tenantConfig.revenueSharePercent) : 25,
      cpaAmount: tenantConfig ? Number(tenantConfig.cpaAmount) : 50,
      currency: 'USD',
      negativeCarryover: true,
      ...(tenantConfig?.defaultDealTemplate as object || {}),
    };

    const tier = await this.prisma.affiliateTier.create({
      data: {
        tenantId,
        name: 'Default',
        level: 1,
        isDefault: true,
        isActive: true,
        dealConfig,
      },
    });

    this.logger.log(`Auto-created default tier for tenant ${tenantId}: ${tier.id}`);
    return tier;
  }

  /**
   * Generate unique affiliate code
   */
  private async generateUniqueCode(tenantId: string): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = `AFF${nanoid(6).toUpperCase()}`;
      const existing = await this.prisma.affiliate.findFirst({
        where: { code, tenantId },
      });
      exists = !!existing;
    }

    return code!;
  }
}
