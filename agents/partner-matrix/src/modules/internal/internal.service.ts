import { Injectable, Logger, ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAffiliateFromAuthDto } from './dto/create-affiliate.dto';
import { nanoid } from 'nanoid';

@Injectable()
export class InternalService {
  private readonly logger = new Logger(InternalService.name);

  constructor(private prisma: PrismaService) {}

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

    this.logger.log(`Created affiliate from auth-service: ${affiliate.id} (${dto.email}), code: ${code}`);

    return {
      id: affiliate.id,
      code: affiliate.code,
      email: affiliate.contactEmail,
      companyName: affiliate.companyName,
      apiKey: affiliate.apiKey,
      tierLevel: affiliate.tierLevel,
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
