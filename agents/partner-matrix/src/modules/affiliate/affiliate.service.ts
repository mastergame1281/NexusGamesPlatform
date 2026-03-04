import { Injectable, NotFoundException, ConflictException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import * as bcrypt from 'bcrypt';
import { nanoid } from 'nanoid';

@Injectable()
export class AffiliateService {
  private readonly logger = new Logger(AffiliateService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Create affiliate scoped to tenant
   */
  async create(tenantId: string, createAffiliateDto: CreateAffiliateDto) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Check if email already exists within tenant
    const existing = await this.prisma.affiliate.findFirst({
      where: { tenantId, contactEmail: createAffiliateDto.contactEmail },
    });

    if (existing) {
      throw new ConflictException('Affiliate with this email already exists in this tenant');
    }

    // Validate parent belongs to same tenant (if provided)
    if (createAffiliateDto.parentId) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { id: createAffiliateDto.parentId, tenantId },
      });
      if (!parent) {
        throw new BadRequestException('Parent affiliate not found in this tenant');
      }
    }

    // Find default tier for tenant
    const defaultTier = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });

    if (!defaultTier) {
      throw new BadRequestException('No default tier configured for tenant');
    }

    // Generate unique code for this tenant
    const code = await this.generateUniqueCode(tenantId);

    // Hash password
    const passwordHash = await bcrypt.hash(createAffiliateDto.password, 10);

    // Generate API key
    const apiKey = nanoid(32);

    // Determine tier level (deprecated, kept for backward compatibility)
    let tierLevel = 1;
    if (createAffiliateDto.parentId) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { id: createAffiliateDto.parentId, tenantId },
      });
      tierLevel = (parent?.tierLevel || 0) + 1;
    }

    const affiliate = await this.prisma.affiliate.create({
      data: {
        tenantId,
        code,
        companyName: createAffiliateDto.companyName,
        contactEmail: createAffiliateDto.contactEmail,
        contactPhone: createAffiliateDto.contactPhone,
        website: createAffiliateDto.website,
        type: createAffiliateDto.type,
        parentId: createAffiliateDto.parentId,
        tierId: defaultTier.id,  // Auto-assign to default tier
        status: 'PENDING',
        kycStatus: 'NOT_STARTED',
        passwordHash,
        apiKey,
        tierLevel,
        defaultCurrency: createAffiliateDto.defaultCurrency || 'USD',
        timezone: createAffiliateDto.timezone || 'UTC',
        language: createAffiliateDto.language || 'en',
      },
      include: {
        parent: true,
        tier: true,
      },
    });

    this.logger.log(`Created affiliate ${affiliate.code} in tenant ${tenantId} with tier ${defaultTier.name}`);

    // Auto-generate default affiliate link
    try {
      const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({
        where: { tenantId },
      });

      const domain = tenantConfig?.trackingDomain || 'www.example.com';
      const keywords = `default-${affiliate.code.toLowerCase()}`;
      const trackingUrl = `https://${domain}/register?ref=${keywords}&aff=${affiliate.code}`;

      await this.prisma.affiliateLink.create({
        data: {
          tenantId,
          affiliateId: affiliate.id,
          domain,
          keywords,
          landingPage: '/',
          trackingUrl,
          status: 'ACTIVE',
        },
      });

      this.logger.log(`Created default affiliate link for ${affiliate.code}`);
    } catch (linkError) {
      // Don't fail affiliate creation if link creation fails
      this.logger.warn(`Failed to create default affiliate link: ${linkError.message}`);
    }

    // Remove sensitive data
    const { passwordHash: _, ...result } = affiliate;
    return result;
  }

  /**
   * Find all affiliates for tenant
   */
  async findAll(tenantId: string, filters?: {
    status?: string;
    type?: string;
    parentId?: string;
    search?: string;
  }) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const where: any = {
      tenantId,  // ALWAYS filter by tenant
    };

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.type) {
      where.type = filters.type;
    }

    if (filters?.parentId) {
      where.parentId = filters.parentId;
    }

    if (filters?.search) {
      where.OR = [
        { companyName: { contains: filters.search, mode: 'insensitive' } },
        { contactEmail: { contains: filters.search, mode: 'insensitive' } },
        { code: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.affiliate.findMany({
      where,
      include: {
        parent: {
          select: {
            id: true,
            code: true,
            companyName: true,
          },
        },
        tier: {
          select: {
            id: true,
            name: true,
            level: true,
          },
        },
        _count: {
          select: {
            children: true,
            attributions: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  /**
   * Find single affiliate with tenant validation
   */
  async findOne(tenantId: string, id: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id, tenantId },  // Double-key lookup for security
      include: {
        parent: true,
        children: true,
        tier: true,
        deals: {
          where: { isActive: true },
        },
        agentCredit: true,
        _count: {
          select: {
            attributions: true,
            commissions: true,
            clicks: true,
          },
        },
      },
    });

    if (!affiliate) {
      throw new NotFoundException(`Affiliate not found`);
    }

    const { passwordHash, ...result } = affiliate;
    return result;
  }

  /**
   * Update affiliate with tenant validation
   */
  async update(tenantId: string, id: string, updateAffiliateDto: UpdateAffiliateDto) {
    // Verify affiliate belongs to tenant
    const affiliate = await this.findOne(tenantId, id);

    const updateData: any = { ...updateAffiliateDto };

    // Prevent tenantId modification
    delete updateData.tenantId;

    // Validate new parent if changing
    if (updateAffiliateDto.parentId && updateAffiliateDto.parentId !== affiliate.parentId) {
      const parent = await this.prisma.affiliate.findFirst({
        where: { id: updateAffiliateDto.parentId, tenantId },
      });
      if (!parent) {
        throw new BadRequestException('Parent affiliate not found in this tenant');
      }
      // Prevent circular reference
      if (await this.wouldCreateCircularReference(id, updateAffiliateDto.parentId, tenantId)) {
        throw new BadRequestException('Cannot set parent: would create circular reference');
      }
    }

    // Hash new password if provided
    if (updateAffiliateDto.password) {
      updateData.passwordHash = await bcrypt.hash(updateAffiliateDto.password, 10);
      delete updateData.password;
    }

    const updated = await this.prisma.affiliate.update({
      where: { id },
      data: updateData,
      include: {
        parent: true,
      },
    });

    const { passwordHash, ...result } = updated;
    return result;
  }

  /**
   * Check if setting parentId would create circular reference
   */
  private async wouldCreateCircularReference(affiliateId: string, newParentId: string, tenantId: string): Promise<boolean> {
    let currentId = newParentId;
    const visited = new Set<string>();

    while (currentId) {
      if (currentId === affiliateId) {
        return true;
      }
      if (visited.has(currentId)) {
        return true;
      }
      visited.add(currentId);

      const parent = await this.prisma.affiliate.findFirst({
        where: { id: currentId, tenantId },
        select: { parentId: true },
      });
      currentId = parent?.parentId || '';
    }

    return false;
  }

  /**
   * Activate affiliate with tenant validation
   */
  async activate(tenantId: string, id: string) {
    await this.findOne(tenantId, id);  // Validate tenant access

    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        activatedAt: new Date(),
      },
    });
  }

  /**
   * Suspend affiliate with tenant validation
   */
  async suspend(tenantId: string, id: string, reason?: string) {
    await this.findOne(tenantId, id);  // Validate tenant access

    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'SUSPENDED',
        metadata: {
          suspensionReason: reason,
          suspendedAt: new Date(),
        },
      },
    });
  }

  /**
   * Terminate affiliate with tenant validation
   */
  async terminate(tenantId: string, id: string, reason?: string) {
    await this.findOne(tenantId, id);  // Validate tenant access

    return this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'TERMINATED',
        metadata: {
          terminationReason: reason,
          terminatedAt: new Date(),
        },
      },
    });
  }

  /**
   * Regenerate API key with tenant validation
   */
  async regenerateApiKey(tenantId: string, id: string) {
    await this.findOne(tenantId, id);  // Validate tenant access

    const apiKey = nanoid(32);

    return this.prisma.affiliate.update({
      where: { id },
      data: { apiKey },
      select: { id: true, apiKey: true },
    });
  }

  /**
   * Generate unique affiliate code within tenant
   */
  private async generateUniqueCode(tenantId: string): Promise<string> {
    let code: string;
    let exists = true;

    while (exists) {
      code = `AFF${Math.random().toString(36).substr(2, 8).toUpperCase()}`;
      const existing = await this.prisma.affiliate.findFirst({
        where: { tenantId, code },
      });
      exists = !!existing;
    }

    return code!;
  }

  /**
   * Find affiliate by API key (used for API authentication)
   */
  async findByApiKey(apiKey: string) {
    return this.prisma.affiliate.findUnique({
      where: { apiKey },
    });
  }

  /**
   * Find affiliate by email within tenant
   */
  async findByEmail(tenantId: string, email: string) {
    return this.prisma.affiliate.findFirst({
      where: { tenantId, contactEmail: email },
    });
  }

  /**
   * Find affiliate by email (cross-tenant lookup for login)
   * Used only by auth service where tenant is derived from affiliate
   */
  async findByEmailGlobal(email: string) {
    return this.prisma.affiliate.findFirst({
      where: { contactEmail: email },
    });
  }

  /**
   * Update social media links for an affiliate
   */
  async updateSocialMedia(tenantId: string, id: string, socialMedia: {
    facebook?: string;
    twitter?: string;
    instagram?: string;
    linkedin?: string;
    youtube?: string;
    tiktok?: string;
  }) {
    await this.findOne(tenantId, id);

    const affiliate = await this.prisma.affiliate.findUnique({ where: { id } });
    const metadata = affiliate?.metadata as Record<string, any> || {};
    metadata.socialMedia = socialMedia;

    return this.prisma.affiliate.update({
      where: { id },
      data: { metadata },
      select: { id: true, metadata: true },
    });
  }

  /**
   * Get earnings summary by currency for an affiliate
   */
  async getEarnings(tenantId: string, id: string, period: string, startDate?: string, endDate?: string) {
    await this.findOne(tenantId, id);

    const where: any = { affiliateId: id, tenantId };

    if (period) {
      where.period = period;
    }

    if (startDate || endDate) {
      where.calculationDate = {};
      if (startDate) where.calculationDate.gte = new Date(startDate);
      if (endDate) where.calculationDate.lte = new Date(endDate);
    }

    const commissions = await this.prisma.commission.groupBy({
      by: ['currency'],
      where,
      _sum: { commissionAmount: true, grossRevenue: true },
    });

    return {
      period,
      currencies: commissions.map(c => ({
        currency: c.currency,
        earnings: c._sum.commissionAmount || 0,
        totalRevenue: c._sum.grossRevenue || 0,
      })),
    };
  }

  /**
   * Assign affiliate to a tier
   */
  async assignTier(tenantId: string, affiliateId: string, tierId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    // Validate affiliate exists and belongs to tenant
    const affiliate = await this.findOne(tenantId, affiliateId);

    // Validate tier exists and belongs to tenant
    const tier = await this.prisma.affiliateTier.findFirst({
      where: { id: tierId, tenantId, isActive: true },
    });

    if (!tier) {
      throw new NotFoundException('Tier not found');
    }

    const oldTierId = affiliate.tierId;

    // Update affiliate tier
    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { tierId },
      include: {
        tier: true,
        parent: true,
      },
    });

    this.logger.log(`Affiliate ${affiliateId} tier changed from ${oldTierId} to ${tierId}`);

    // Emit tier changed event
    this.eventEmitter.emit('affiliate.tierChanged', {
      affiliateId,
      tenantId,
      oldTierId,
      newTierId: tierId,
      oldTierName: affiliate.tier?.name,
      newTierName: tier.name,
    });

    const { passwordHash, ...result } = updated;
    return result;
  }
}
