import { Injectable, UnauthorizedException, BadRequestException, ConflictException, NotFoundException, Logger } from '@nestjs/common';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../prisma/prisma.service';
import { Affiliate, AffiliateStatus, AffiliateType } from '@prisma/client';
import { nanoid } from 'nanoid';
import { UpdateContactDto } from './dto/update-contact.dto';

export interface RegisterInput {
  // Step 1: Account Information
  username: string;
  password: string;
  currency: string;

  // Step 2: Personal Information
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  phoneCode: string;
  phone: string;
  email: string;

  // Step 3: Additional Contact (Optional)
  otherContactType?: string;
  otherContactCode?: string;
  otherContact?: string;
  referralCode?: string;

  // Legacy fields (optional for backward compatibility)
  companyName?: string;
  website?: string;

  tenantId: string;  // Required for tenant-scoped registration
}

export interface ForgotPasswordInput {
  username: string;
  email: string;
  tenantId: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
  tenantId: string;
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

  /**
   * Validate affiliate by username (NEW - BREAKING CHANGE from email)
   */
  async validateAffiliateByUsername(username: string, password: string, tenantId: string): Promise<Affiliate | null> {
    // Find affiliate by username AND tenant (case-insensitive username)
    const affiliate = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        username: { equals: username, mode: 'insensitive' },
      },
    });

    if (!affiliate || !affiliate.passwordHash) {
      this.logger.warn(`Login failed: affiliate not found for username ${username} in tenant ${tenantId}`);
      return null;
    }

    const isValid = await bcrypt.compare(password, affiliate.passwordHash);
    if (!isValid) {
      this.logger.warn(`Login failed: invalid password for username ${username} in tenant ${tenantId}`);
      return null;
    }

    if (affiliate.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active. Please contact support.');
    }

    this.logger.log(`Affiliate ${affiliate.id} validated successfully via username for tenant ${tenantId}`);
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
          companyName: affiliate.companyName ?? '',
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
              companyName: affiliate.companyName ?? '',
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
        username: affiliate.username || affiliate.contactEmail,
        passwordHash,
        type: 'affiliate',
        status: affiliate.status.toLowerCase(),
        tenantId: affiliate.tenantId || 'default',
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
    const {
      // Step 1: Account Information
      username,
      password,
      currency,
      // Step 2: Personal Information
      firstName,
      lastName,
      dateOfBirth,
      phoneCode,
      phone,
      email,
      // Step 3: Additional Contact (Optional)
      otherContactType,
      otherContactCode,
      otherContact,
      referralCode,
      // Legacy fields
      companyName,
      website,
      tenantId,
    } = input;

    // Tenant is required for registration
    if (!tenantId) {
      throw new BadRequestException('Tenant context required for registration');
    }

    // Validate age (must be 18+)
    const birthDate = new Date(dateOfBirth);
    const today = new Date();
    const age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (age < 18 || (age === 18 && monthDiff < 0)) {
      throw new BadRequestException({
        success: false,
        error: 'AGE_RESTRICTION',
        message: 'You must be at least 18 years old to register.',
        details: [{ field: 'dateOfBirth', issue: 'Age must be 18 or older' }],
      });
    }

    // Check username uniqueness within tenant (case-insensitive)
    const existingByUsername = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        username: { equals: username, mode: 'insensitive' },
      },
    });

    if (existingByUsername) {
      throw new ConflictException({
        success: false,
        error: 'USERNAME_EXISTS',
        message: 'This username is already taken.',
        details: [{ field: 'username', issue: `Username ${username} is already registered` }],
      });
    }

    // Check email uniqueness within tenant (case-insensitive)
    const existingByEmail = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        contactEmail: { equals: email, mode: 'insensitive' },
      },
    });

    if (existingByEmail) {
      throw new ConflictException({
        success: false,
        error: 'EMAIL_EXISTS',
        message: 'An account with this email already exists.',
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
          message: 'The referral code provided does not exist.',
          details: [{ field: 'referralCode', issue: `Code ${referralCode} not found` }],
        });
      }
    }

    // Look up default tier for this tenant (new affiliates always get default tier)
    const defaultTier = await this.prisma.affiliateTier.findFirst({
      where: { tenantId, isDefault: true, isActive: true },
    });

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
        username: username.toLowerCase(), // Use username now
        passwordHash,
        type: 'affiliate',
        status: 'active',
        tenantId,
        metadata: {
          affiliateCode,
          firstName,
          lastName,
          companyName,
        },
      });
      this.logger.log(`Created affiliate ${affiliateId} in auth-service for tenant ${tenantId}`);
    } catch (error) {
      this.logger.error(`Failed to create affiliate in auth-service: ${error.message}`);
      throw new BadRequestException('Registration failed. Please try again.');
    }

    // Combine phone code and phone number for storage
    const fullPhone = `${phoneCode}${phone}`;

    // Create affiliate record in partner-matrix with tenantId
    const affiliate = await this.prisma.affiliate.create({
      data: {
        id: affiliateId,
        tenantId,
        code: affiliateCode,
        type: AffiliateType.AFFILIATE,
        ...(parentAffiliate && { parent: { connect: { id: parentAffiliate.id } } }),
        // New registration fields
        username: username.toLowerCase(),
        firstName,
        lastName,
        dateOfBirth: birthDate,
        phoneCode,
        // Legacy fields mapping
        companyName: companyName || `${firstName} ${lastName}`,
        contactEmail: email.toLowerCase(),
        contactPhone: fullPhone,
        website: website || null,
        // Additional contact
        otherContactType: otherContactType || null,
        otherContactCode: otherContactCode || null,
        otherContact: otherContact || null,
        // Status & settings
        status: AffiliateStatus.ACTIVE,
        tierLevel: 1,
        ...(defaultTier && { tier: { connect: { id: defaultTier.id } } }),
        kycStatus: 'PENDING',
        passwordHash,
        apiKey,
        defaultCurrency: currency,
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
        newState: {
          username,
          email,
          firstName,
          lastName,
          referralCode: referralCode || null,
          tenantId,
        },
      },
    });

    this.logger.log(`New affiliate registered: ${affiliate.code} (${username}) in tenant ${tenantId}`);

    return {
      success: true,
      message: 'Registration successful. Your account is now active.',
      data: {
        affiliateId: affiliate.id,
        code: affiliate.code,
        email: affiliate.contactEmail,
        companyName: affiliate.companyName || `${firstName} ${lastName}`,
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

  /**
   * Initiate forgot password flow
   * Validates username and email match, then generates reset token
   */
  async forgotPassword(input: ForgotPasswordInput): Promise<{ success: boolean; message: string }> {
    const { username, email, tenantId } = input;

    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }

    // Find affiliate by username AND email AND tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        username: { equals: username, mode: 'insensitive' },
        contactEmail: { equals: email, mode: 'insensitive' },
      },
    });

    if (!affiliate) {
      // For security, don't reveal if account exists or not
      this.logger.warn(`Forgot password: no match for username ${username} / email ${email} in tenant ${tenantId}`);
      return {
        success: true,
        message: 'If an account with this username and email exists, you will receive a password reset link.',
      };
    }

    // Generate reset token
    const resetToken = nanoid(32);
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour expiry

    // Store token in database
    await this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: {
        passwordResetToken: resetToken,
        passwordResetExpires: resetExpires,
      },
    });

    // TODO: Send email with reset link
    // await this.emailService.sendPasswordResetEmail(email, resetToken);
    this.logger.log(`Password reset token generated for affiliate ${affiliate.id} (${username})`);

    // Log the action
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        entityType: 'AFFILIATE',
        entityId: affiliate.id,
        action: 'PASSWORD_RESET_REQUESTED',
        newState: { username, email },
      },
    });

    return {
      success: true,
      message: 'If an account with this username and email exists, you will receive a password reset link.',
    };
  }

  /**
   * Reset password using token
   */
  async resetPassword(input: ResetPasswordInput): Promise<{ success: boolean; message: string }> {
    const { token, newPassword, tenantId } = input;

    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }

    // Find affiliate by reset token and tenant
    const affiliate = await this.prisma.affiliate.findFirst({
      where: {
        tenantId,
        passwordResetToken: token,
        passwordResetExpires: { gt: new Date() }, // Token must not be expired
      },
    });

    if (!affiliate) {
      throw new BadRequestException({
        success: false,
        error: 'INVALID_TOKEN',
        message: 'Invalid or expired password reset token.',
      });
    }

    // Hash new password
    const saltRounds = 12;
    const passwordHash = await bcrypt.hash(newPassword, saltRounds);

    // Update password and clear reset token
    await this.prisma.affiliate.update({
      where: { id: affiliate.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    // Sync password to auth-service
    try {
      await this.authServiceClient.syncUser({
        id: affiliate.id,
        email: affiliate.contactEmail,
        username: affiliate.username || affiliate.contactEmail,
        passwordHash,
        type: 'affiliate',
        status: affiliate.status.toLowerCase(),
        tenantId,
      });
    } catch (error) {
      this.logger.error(`Failed to sync new password to auth-service: ${error.message}`);
    }

    // Log the action
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        entityType: 'AFFILIATE',
        entityId: affiliate.id,
        action: 'PASSWORD_RESET_COMPLETED',
        newState: { username: affiliate.username },
      },
    });

    this.logger.log(`Password reset completed for affiliate ${affiliate.id}`);

    return {
      success: true,
      message: 'Password has been reset successfully. You can now login with your new password.',
    };
  }

  /**
   * Update affiliate contact information
   */
  async updateContact(tenantId: string, affiliateId: string, dto: UpdateContactDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });

    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }

    const updateData: any = {};
    if (dto.contactPhone !== undefined) updateData.contactPhone = dto.contactPhone;
    if (dto.contactEmail !== undefined) updateData.contactEmail = dto.contactEmail;

    // Store WhatsApp/Viber/Telegram in metadata
    const metadata = (affiliate.metadata || {}) as Record<string, any>;
    if (dto.whatsApp !== undefined) metadata.whatsApp = dto.whatsApp;
    if (dto.viber !== undefined) metadata.viber = dto.viber;
    if (dto.telegram !== undefined) metadata.telegram = dto.telegram;
    if (dto.whatsApp !== undefined || dto.viber !== undefined || dto.telegram !== undefined) {
      updateData.metadata = metadata;
    }

    const updated = await this.prisma.affiliate.update({
      where: { id: affiliateId },
      data: updateData,
    });

    // Log the update
    await this.prisma.auditLog.create({
      data: {
        tenantId,
        entityType: 'AFFILIATE',
        entityId: affiliateId,
        action: 'CONTACT_UPDATED',
        previousState: {
          contactPhone: affiliate.contactPhone,
          contactEmail: affiliate.contactEmail,
          whatsApp: (affiliate.metadata as Record<string, any>)?.whatsApp,
          viber: (affiliate.metadata as Record<string, any>)?.viber,
          telegram: (affiliate.metadata as Record<string, any>)?.telegram,
        },
        newState: {
          contactPhone: updated.contactPhone,
          contactEmail: updated.contactEmail,
          whatsApp: metadata.whatsApp,
          viber: metadata.viber,
          telegram: metadata.telegram,
        },
      },
    });

    this.logger.log(`Contact info updated for affiliate ${affiliateId}`);

    return {
      id: updated.id,
      contactPhone: updated.contactPhone,
      contactEmail: updated.contactEmail,
      whatsApp: metadata.whatsApp,
      viber: metadata.viber,
      updatedAt: updated.updatedAt,
    };
  }
}

