import { Injectable, UnauthorizedException, BadRequestException, ConflictException, NotFoundException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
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

export interface JwtPayload {
  sub: string;
  email: string;
  type: string;
  code: string;
  iat?: number;
  exp?: number;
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
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  async validateAffiliate(email: string, password: string): Promise<Affiliate | null> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { contactEmail: email },
    });

    if (!affiliate || !affiliate.passwordHash) {
      return null;
    }

    const isValid = await bcrypt.compare(password, affiliate.passwordHash);
    if (!isValid) {
      return null;
    }

    if (affiliate.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active. Please contact support.');
    }

    return affiliate;
  }

  async login(affiliate: Affiliate): Promise<LoginResponse> {
    const payload: JwtPayload = {
      sub: affiliate.id,
      email: affiliate.contactEmail,
      type: affiliate.type,
      code: affiliate.code,
    };

    const expiresIn = this.getExpiresInSeconds();

    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(payload, { expiresIn: '7d' }),
      expiresIn,
      affiliate: {
        id: affiliate.id,
        code: affiliate.code,
        companyName: affiliate.companyName,
        type: affiliate.type,
        status: affiliate.status,
      },
    };
  }

  async refreshToken(token: string): Promise<AuthTokens> {
    try {
      const decoded = this.jwtService.verify<JwtPayload>(token);

      const affiliate = await this.prisma.affiliate.findUnique({
        where: { id: decoded.sub },
      });

      if (!affiliate || affiliate.status !== 'ACTIVE') {
        throw new UnauthorizedException('Invalid refresh token');
      }

      const payload: JwtPayload = {
        sub: affiliate.id,
        email: affiliate.contactEmail,
        type: affiliate.type,
        code: affiliate.code,
      };

      return {
        accessToken: this.jwtService.sign(payload),
        refreshToken: this.jwtService.sign(payload, { expiresIn: '7d' }),
        expiresIn: this.getExpiresInSeconds(),
      };
    } catch (error) {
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

    await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: { passwordHash },
    });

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

  private getExpiresInSeconds(): number {
    const expiresIn = this.configService.get<string>('JWT_EXPIRES_IN', '24h');
    const match = expiresIn.match(/^(\d+)([hdms])$/);
    if (!match) return 86400; // Default 24 hours

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 'h': return value * 3600;
      case 'd': return value * 86400;
      case 'm': return value * 60;
      case 's': return value;
      default: return 86400;
    }
  }

  async register(input: RegisterInput): Promise<RegisterResponse> {
    const { email, password, companyName, contactPhone, website, referralCode } = input;

    // Check email uniqueness (case-insensitive)
    const existingAffiliate = await this.prisma.affiliate.findFirst({
      where: { contactEmail: { equals: email, mode: 'insensitive' } },
    });

    if (existingAffiliate) {
      throw new ConflictException({
        success: false,
        error: 'EMAIL_EXISTS',
        message: 'An account with this email already exists.',
        details: [{ field: 'email', issue: `Email ${email} is already registered` }],
      });
    }

    // Validate referral code if provided
    let parentAffiliate: Affiliate | null = null;
    if (referralCode) {
      parentAffiliate = await this.prisma.affiliate.findFirst({
        where: { code: { equals: referralCode, mode: 'insensitive' } },
      });

      if (!parentAffiliate) {
        throw new NotFoundException({
          success: false,
          error: 'INVALID_REFERRAL_CODE',
          message: 'The referral code provided does not exist.',
          details: [{ field: 'referralCode', issue: `Code ${referralCode} not found` }],
        });
      }
    }

    // Generate unique affiliate code
    const affiliateCode = await this.generateAffiliateCode();

    // Hash password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Generate API key
    const apiKey = `pm_${nanoid(32)}`;

    // Create affiliate
    const affiliate = await this.prisma.affiliate.create({
      data: {
        code: affiliateCode,
        type: AffiliateType.AFFILIATE,
        parentId: parentAffiliate?.id || null,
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
        attributionChain: parentAffiliate ? [parentAffiliate.id] : [],
      } as any,
    });

    // Log registration
    await this.prisma.auditLog.create({
      data: {
        entityType: 'AFFILIATE',
        entityId: affiliate.id,
        action: 'REGISTER',
        after: { email, companyName, referralCode: referralCode || null },
      },
    });

    this.logger.log(`New affiliate registered: ${affiliate.code} (${email})`);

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

  private async generateAffiliateCode(): Promise<string> {
    const prefix = 'AFF';
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      // Generate 6-character alphanumeric code
      const randomPart = nanoid(6).toUpperCase().replace(/[^A-Z0-9]/g, 'X');
      const code = `${prefix}${randomPart}`;

      const exists = await this.prisma.affiliate.findUnique({
        where: { code },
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
