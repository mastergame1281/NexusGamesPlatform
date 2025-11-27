import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { nanoid } from 'nanoid';
import { TenantService } from '../tenant/tenant.service';
import { ThemeService } from '../tenant/theme.service';
import { BillingService } from '../billing/billing.service';
import { ProvisioningService } from '../provisioning/provisioning.service';
import { TenantTier } from '../tenant/entities/tenant.entity';

export interface OnboardingSession {
  tenantId: string;
  status: string;
  nextStep: string | null;
  dashboardUrl?: string;
}

export interface OnboardingDto {
  brandName: string;
  email: string;
  name: string;
  phone?: string;
  companyName?: string;
  country?: string;
  selectedTier?: TenantTier;
}

export interface BrandingDto {
  brandName: string;
  tagline?: string;
  colors?: Record<string, string>;
  logoUrl?: string;
  faviconUrl?: string;
}

export interface PaymentSetupDto {
  paymentMethodId: string;
}

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);
  private verificationTokens: Map<string, { tenantId: string; expiresAt: Date }> = new Map();

  constructor(
    private tenantService: TenantService,
    private themeService: ThemeService,
    private billingService: BillingService,
    private provisioningService: ProvisioningService,
    private config: ConfigService,
  ) {}

  async startOnboarding(dto: OnboardingDto): Promise<OnboardingSession> {
    const slug = this.generateSlug(dto.brandName);
    const subdomain = this.generateSubdomain(dto.brandName);

    const tenant = await this.tenantService.create({
      name: dto.brandName,
      slug,
      subdomain,
      ownerEmail: dto.email,
      ownerName: dto.name,
      ownerPhone: dto.phone,
      companyName: dto.companyName,
      country: dto.country,
      tier: dto.selectedTier || TenantTier.STARTER,
    });

    const verificationToken = this.generateVerificationToken(tenant.id);
    this.logger.log(`Onboarding started for tenant ${tenant.id}, verification token: ${verificationToken}`);

    // In production, send verification email here
    // await this.emailService.sendVerificationEmail(dto.email, { tenantId: tenant.id, verificationToken });

    return {
      tenantId: tenant.id,
      status: 'EMAIL_VERIFICATION_REQUIRED',
      nextStep: 'VERIFY_EMAIL',
    };
  }

  async verifyEmail(tenantId: string, token: string): Promise<OnboardingSession> {
    const valid = await this.verifyToken(tenantId, token);
    if (!valid) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    return {
      tenantId,
      status: 'EMAIL_VERIFIED',
      nextStep: 'CONFIGURE_BRANDING',
    };
  }

  async configureBranding(tenantId: string, dto: BrandingDto): Promise<OnboardingSession> {
    const tenant = await this.tenantService.findOne(tenantId);

    await this.themeService.update(tenantId, {
      brandName: dto.brandName,
      tagline: dto.tagline || '',
    });

    return {
      tenantId,
      status: 'BRANDING_CONFIGURED',
      nextStep: 'SETUP_PAYMENT',
    };
  }

  async setupPayment(tenantId: string, dto: PaymentSetupDto): Promise<OnboardingSession> {
    const tenant = await this.tenantService.findOne(tenantId);

    if (tenant.tier !== TenantTier.FREE) {
      await this.billingService.createSubscription(tenantId, tenant.tier, dto.paymentMethodId);
    }

    return {
      tenantId,
      status: 'PAYMENT_CONFIGURED',
      nextStep: 'PROVISION',
    };
  }

  async skipPayment(tenantId: string): Promise<OnboardingSession> {
    // For free tier or trial, skip payment
    const tenant = await this.tenantService.findOne(tenantId);

    if (tenant.tier !== TenantTier.FREE) {
      // Start trial without payment method
      await this.billingService.createSubscription(tenantId, tenant.tier);
    }

    return {
      tenantId,
      status: 'PAYMENT_SKIPPED',
      nextStep: 'PROVISION',
    };
  }

  async completeOnboarding(tenantId: string): Promise<OnboardingSession> {
    await this.provisioningService.provisionTenant(tenantId);

    const tenant = await this.tenantService.findOne(tenantId);
    const baseDomain = this.config.get<string>('BASE_DOMAIN', 'nexusgames.xyz');

    // In production, send welcome email here
    // await this.emailService.sendWelcomeEmail(tenant.ownerEmail, {
    //   brandName: tenant.name,
    //   dashboardUrl: `https://${tenant.subdomain}.${baseDomain}/admin`,
    // });

    return {
      tenantId,
      status: 'COMPLETE',
      nextStep: null,
      dashboardUrl: `https://${tenant.subdomain}.${baseDomain}/admin`,
    };
  }

  async getOnboardingStatus(tenantId: string): Promise<OnboardingSession> {
    const tenant = await this.tenantService.findOne(tenantId);
    const subscription = await this.billingService.getSubscription(tenantId);
    const provisioningStatus = await this.provisioningService.getProvisioningStatus(tenantId);

    let status: string;
    let nextStep: string | null;

    if (provisioningStatus.status === 'COMPLETED' || tenant.isActive) {
      status = 'COMPLETE';
      nextStep = null;
    } else if (provisioningStatus.status !== 'NOT_FOUND') {
      status = 'PROVISIONING';
      nextStep = 'WAIT';
    } else if (subscription) {
      status = 'PAYMENT_CONFIGURED';
      nextStep = 'PROVISION';
    } else if (tenant.theme?.brandName) {
      status = 'BRANDING_CONFIGURED';
      nextStep = 'SETUP_PAYMENT';
    } else {
      status = 'EMAIL_VERIFIED';
      nextStep = 'CONFIGURE_BRANDING';
    }

    const baseDomain = this.config.get<string>('BASE_DOMAIN', 'nexusgames.xyz');

    return {
      tenantId,
      status,
      nextStep,
      dashboardUrl: tenant.isActive ? `https://${tenant.subdomain}.${baseDomain}/admin` : undefined,
    };
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 50);
  }

  private generateSubdomain(name: string): string {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '')
      .substring(0, 20);
    return `${base}-${nanoid(6)}`;
  }

  private generateVerificationToken(tenantId: string): string {
    const token = nanoid(32);
    this.verificationTokens.set(token, {
      tenantId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
    });
    return token;
  }

  private async verifyToken(tenantId: string, token: string): Promise<boolean> {
    const stored = this.verificationTokens.get(token);
    if (!stored) return false;
    if (stored.tenantId !== tenantId) return false;
    if (stored.expiresAt < new Date()) {
      this.verificationTokens.delete(token);
      return false;
    }
    this.verificationTokens.delete(token);
    return true;
  }
}
