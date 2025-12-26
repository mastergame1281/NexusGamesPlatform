import { Injectable, UnauthorizedException, BadRequestException, ConflictException, NotFoundException, Logger } from '@nestjs/common';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { Affiliate, AffiliateStatus, AffiliateType } from '@prisma/client';
import { nanoid } from 'nanoid';

export interface RegisterInput {
  email: string;
  password: string;
  companyName: string;
  contactPhone?: string;
  website?: string;
  referralCode?: string;
  tenantId: string;  // Required for tenant-scoped registration
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data: {
    affiliateId: string;
    code: string;
    email: string;
    companyName: string;
    status: string;
    createdAt: Date;
  };
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface LoginResponse extends AuthTokens {
  affiliate: {
    id: string;
    code: string;
    companyName: string;
    type: string;
    status: string;
    tenantId: string;
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private configService: ConfigService,
    private authServiceClient: AuthServiceClient,
  ) {}

  async validateAffiliate(email: string, password: string, tenantId: string): Promise<Affiliate | null> {
    // Find affiliate by email AND tenant (case-insensitive email)
    const affiliate = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        contactEmail: { equals: email, mode: 'insensitive' },
      },
    });

    if (!affiliate || !affiliate.passwordHash) {
      this.logger.warn(`Login failed: affiliate not found for ${email} in tenant ${tenantId}`);
      return null;
    }

    const isValid = await bcrypt.compare(password, affiliate.passwordHash);
    if (!isValid) {
      this.logger.warn(`Login failed: invalid password for ${email} in tenant ${tenantId}`);
      return null;
    }

    if (affiliate.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active. Please contact support.');
    }

    this.logger.log(`Affiliate ${affiliate.id} validated successfully for tenant ${tenantId}`);
    return affiliate;
  }

  async login(affiliate: Affiliate, password: string): Promise<LoginResponse> {
    const tenantId = affiliate.tenantId || 'default';
    try {
      // Login via auth-service to get valid tokens
      const authResponse = await this.authServiceClient.login(affiliate.contactEmail, password, tenantId);

      return {
        accessToken: authResponse.accessToken,
        refreshToken: authResponse.refreshToken,
        expiresIn: authResponse.expiresIn,
        affiliate: {
          id: affiliate.id,
          code: affiliate.code,
          companyName: affiliate.companyName,
          type: affiliate.type,
          status: affiliate.status,
          tenantId: affiliate.tenantId,
        },
      };
    } catch (error) {
      // If auth-service login fails, try to sync affiliate and retry
      if (error.response?.status === 401 && affiliate.passwordHash) {
        this.logger.warn(`Auth-service login failed, attempting to sync affiliate ${affiliate.id}`);
        try {
          await this.authServiceClient.syncUser({
            id: affiliate.id,
            email: affiliate.contactEmail,
            username: affiliate.contactEmail,
            passwordHash: affiliate.passwordHash,
            type: 'affiliate',
            status: affiliate.status.toLowerCase(),
            tenantId: affiliate.tenantId || 'default',
            metadata: { affiliateCode: affiliate.code, companyName: affiliate.companyName },
          });
          this.logger.log(`Synced affiliate ${affiliate.id} to auth-service, retrying login`);

          // Retry login after sync
          const authResponse = await this.authServiceClient.login(affiliate.contactEmail, password, tenantId);
          return {
            accessToken: authResponse.accessToken,
            refreshToken: authResponse.refreshToken,
            expiresIn: authResponse.expiresIn,
            affiliate: {
              id: affiliate.id,
              code: affiliate.code,
              companyName: affiliate.companyName,
              type: affiliate.type,
              status: affiliate.status,
              tenantId: affiliate.tenantId,
            },
          };
        } catch (syncError) {
          this.logger.error(`Failed to sync affiliate: ${syncError.message}`);
        }
      }
      this.logger.error(`Auth-service login failed: ${error.message}`);
      throw new UnauthorizedException('Authentication failed');
    }
  }

  async refreshToken(token: string): Promise<AuthTokens> {
    try {
      // Refresh via auth-service
      const authResponse = await this.authServiceClient.refreshToken(token);

      return {
        accessToken: authResponse.accessToken,
        refreshToken: authResponse.refreshToken,
        expiresIn: authResponse.expiresIn,
      };
    } catch (error) {
      this.logger.error(`Token refresh failed: ${error.message}`);
      throw new UnauthorizedException('Invalid or expired refresh token');
    }
  }

  async validateApiKey(apiKey: string): Promise<Affiliate | null> {
    if (!apiKey) return null;

    const affiliate = await this.prisma.affiliate.findUnique({
      where: { apiKey },
    });

    if (!affiliate || affiliate.status !== 'ACTIVE') {
      return null;
    }

    return affiliate;
  }

  async setPassword(affiliateId: string, password: string): Promise<void> {
    if (password.length < 8) {
      throw new BadRequestException('Password must be at least 8 characters');
    }

    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const affiliate = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { passwordHash },
    });

    // Update password in auth-service
    try {
      await this.authServiceClient.syncUser({
        id: affiliate.id,
        email: affiliate.contactEmail,
        username: affiliate.contactEmail,
        passwordHash,
        type: 'affiliate',
        status: affiliate.status.toLowerCase(),
        tenantId: 'default',
      });
    } catch (error) {
      this.logger.error(`Failed to sync password to auth-service: ${error.message}`);
    }

    this.logger.log(`Password set for affiliate ${affiliateId}`);
  }

  async changePassword(affiliateId: string, currentPassword: string, newPassword: string): Promise<void> {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
    });

    if (!affiliate || !affiliate.passwordHash) {
      throw new BadRequestException('Unable to change password');
    }

    const isValid = await bcrypt.compare(currentPassword, affiliate.passwordHash);
    if (!isValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    await this.setPassword(affiliateId, newPassword);
  }

  async regenerateApiKey(affiliateId: string): Promise<string> {
    const newApiKey = `pm_${nanoid(32)}`;

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { apiKey: newApiKey },
    });

    this.logger.log(`API key regenerated for affiliate ${affiliateId}`);
    return newApiKey;
  }

  async getAffiliateById(id: string): Promise<Affiliate | null> {
    return this.prisma.affiliate.findUnique({
      where: { id },
    });
  }

  async register(input: RegisterInput): Promise<RegisterResponse> {
    const { email, password, companyName, contactPhone, website, referralCode, tenantId } = input;

    // Tenant is required for registration
    if (!tenantId) {
      throw new BadRequestException('Tenant context required for registration');
    }

    // Check email uniqueness within tenant (case-insensitive)
    const existingAffiliate = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        contactEmail: { equals: email, mode: 'insensitive' },
      },
    });

    if (existingAffiliate) {
      throw new ConflictException({
        success: false,
        error: 'EMAIL_EXISTS',
        message: 'An account with this email already exists in this tenant.',
        details: [{ field: 'email', issue: `Email ${email} is already registered` }],
      });
    }

    // Validate referral code if provided (must be from same tenant)
    let parentAffiliate: Affiliate | null = null;
    if (referralCode) {
      parentAffiliate = await this.prisma.affiliate.findFirst({
        where: {
          tenantId,  // Referral must be from same tenant
          code: { equals: referralCode, mode: 'insensitive' },
        },
      });

      if (!parentAffiliate) {
        throw new NotFoundException({
          success: false,
          error: 'INVALID_REFERRAL_CODE',
          message: 'The referral code provided does not exist in this tenant.',
          details: [{ field: 'referralCode', issue: `Code ${referralCode} not found` }],
        });
      }
    }

    // Generate unique affiliate code within tenant
    const affiliateCode = await this.generateAffiliateCode(tenantId);

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Generate API key
    const apiKey = `pm_${nanoid(32)}`;

    // Generate affiliate ID
    const affiliateId = crypto.randomUUID();

    // Create user in auth-service FIRST (this is the source of truth for authentication)
    try {
      await this.authServiceClient.syncUser({
        id: affiliateId,
        email: email.toLowerCase(),
        username: email.toLowerCase(),
        passwordHash,
        type: 'affiliate',
        status: 'active',
        tenantId,  // Use provided tenantId
        metadata: {
          affiliateCode,
          companyName,
        },
      });
      this.logger.log(`Created affiliate ${affiliateId} in auth-service for tenant ${tenantId}`);
    } catch (error) {
      this.logger.error(`Failed to create affiliate in auth-service: ${error.message}`);
      throw new BadRequestException('Registration failed. Please try again.');
    }

    // Create affiliate record in partner-matrix with tenantId
    const affiliate = await this.prisma.affiliate.create({
      data: {
        id: affiliateId,
        tenantId,  // Bind to tenant
        code: affiliateCode,
        type: AffiliateType.AFFILIATE,
        ...(parentAffiliate && { parent: { connect: { id: parentAffiliate.id } } }),
        companyName,
        contactEmail: email.toLowerCase(),
        contactPhone: contactPhone || null,
        website: website || null,
        status: AffiliateStatus.ACTIVE,
        tierLevel: 1,
        kycStatus: 'PENDING',
        passwordHash,
        apiKey,
        defaultCurrency: 'USD',
        timezone: 'UTC',
        language: 'en',
        metadata: {},
        tags: [],
      },
    });

    // Log registration with tenant context
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        entityType: 'AFFILIATE',
        entityId: affiliate.id,
        action: 'REGISTER',
        newState: { email, companyName, referralCode: referralCode || null, tenantId },
      },
    });

    this.logger.log(`New affiliate registered: ${affiliate.code} (${email}) in tenant ${tenantId}`);

    return {
      success: true,
      message: 'Registration successful. Your account is now active.',
      data: {
        affiliateId: affiliate.id,
        code: affiliate.code,
        email: affiliate.contactEmail,
        companyName: affiliate.companyName,
        status: affiliate.status,
        createdAt: affiliate.createdAt,
      },
    };
  }

  /**
   * Generate unique affiliate code within tenant
   */
  private async generateAffiliateCode(tenantId: string): Promise<string> {
    const prefix = 'AFF';
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      // Generate 6-character alphanumeric code
      const randomPart = nanoid(6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      const code = `${prefix}${randomPart}`;

      // Check uniqueness within tenant
      const exists = await this.prisma.affiliate.findFirst({
        where: { tenantId, code },
        select: { id: true },
      });

      if (!exists) {
        return code;
      }

      attempts++;
    }

    // Fallback with timestamp
    return `${prefix}${Date.now().toString(36).toUpperCase()}`;
  }

}

