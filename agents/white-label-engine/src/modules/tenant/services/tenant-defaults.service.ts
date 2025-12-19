import { Injectable } from '@nestjs/common';
import { TenantTier } from '../entities/tenant.entity';

/**
 * Provides default configuration objects for tenant provisioning
 */
@Injectable()
export class TenantDefaultsService {
  /**
   * Get default resource limits based on tenant tier
   */
  getResourceLimits(tier: TenantTier) {
    const limits = {
      [TenantTier.FREE]: {
        maxPlayers: 100,
        maxApiCallsPerDay: 1000,
        maxStorageMB: 100,
        maxCustomDomains: 0,
        maxAdminUsers: 1,
        features: ['casino', 'kyc'],
      },
      [TenantTier.STARTER]: {
        maxPlayers: 1000,
        maxApiCallsPerDay: 10000,
        maxStorageMB: 1000,
        maxCustomDomains: 1,
        maxAdminUsers: 3,
        features: ['casino', 'sportsbook', 'kyc', 'bonusEngine'],
      },
      [TenantTier.PROFESSIONAL]: {
        maxPlayers: 10000,
        maxApiCallsPerDay: 100000,
        maxStorageMB: 10000,
        maxCustomDomains: 5,
        maxAdminUsers: 10,
        features: ['casino', 'sportsbook', 'kyc', 'bonusEngine', 'affiliates', 'loyalty'],
      },
      [TenantTier.ENTERPRISE]: {
        maxPlayers: -1,
        maxApiCallsPerDay: -1,
        maxStorageMB: -1,
        maxCustomDomains: -1,
        maxAdminUsers: -1,
        features: ['casino', 'sportsbook', 'poker', 'kyc', 'bonusEngine', 'affiliates', 'loyalty', 'apiAccess'],
      },
    };

    return limits[tier];
  }

  /**
   * Get default tenant config object
   */
  getDefaultConfig(tenantId: string) {
    return {
      tenantId,
      featureFlags: {
        kyc: true,
        multiCurrency: false,
        bonusEngine: false,
        sportsbook: false,
        casino: true,
        lottery: false,
        poker: false,
        liveDealer: false,
        virtualSports: false,
        affiliates: false,
        loyalty: false,
        tournaments: false,
        socialFeatures: false,
        mobileApp: false,
        apiAccess: false,
      },
      products: [],
      pricing: {
        currency: 'USD',
        commissionRate: 0,
        minDeposit: 10,
        maxDeposit: 10000,
        minWithdrawal: 20,
        maxWithdrawal: 10000,
        withdrawalFee: 0,
        depositFee: 0,
      },
      limits: {
        dailyDepositLimit: 1000,
        weeklyDepositLimit: 5000,
        monthlyDepositLimit: 20000,
        dailyWithdrawalLimit: 1000,
        weeklyWithdrawalLimit: 5000,
        monthlyWithdrawalLimit: 20000,
        maxBetAmount: 1000,
        maxWinAmount: 50000,
      },
      jurisdictions: {
        allowed: [],
        blocked: [],
        requiresLicense: [],
        licenses: [],
      },
      languages: {
        default: 'en',
        supported: ['en'],
        fallback: 'en',
      },
      currencies: {
        default: 'USD',
        supported: ['USD'],
        displayFormat: {
          symbolPosition: 'before' as const,
          decimalSeparator: '.',
          thousandsSeparator: ',',
        },
      },
      paymentMethods: {
        deposits: [],
        withdrawals: [],
      },
      communication: {
        email: {
          fromName: '',
          fromEmail: '',
          replyTo: '',
          smtp: { host: '', port: 587, secure: false, user: '', password: '' },
        },
        sms: { provider: '', config: {} },
        push: { enabled: false, config: {} },
      },
      compliance: {
        kycRequired: true,
        kycThreshold: 2000,
        amlEnabled: true,
        responsibleGaming: {
          selfExclusion: true,
          depositLimits: true,
          sessionLimits: true,
          realityChecks: true,
          coolingOffPeriod: true,
        },
        gdpr: {
          enabled: true,
          dataRetentionDays: 365,
          cookieConsent: true,
        },
      },
      integrations: {
        analytics: {},
        support: {},
        marketing: {},
      },
    };
  }

  /**
   * Get default tenant theme object
   */
  getDefaultTheme(tenantId: string, brandName: string) {
    return {
      tenantId,
      brandName,
      tagline: '',
      colors: {
        primary: '#3b82f6',
        primaryHover: '#2563eb',
        secondary: '#8b5cf6',
        accent: '#f59e0b',
        background: '#ffffff',
        surface: '#f3f4f6',
        text: '#111827',
        textSecondary: '#6b7280',
        border: '#e5e7eb',
        success: '#10b981',
        warning: '#f59e0b',
        error: '#ef4444',
        info: '#3b82f6',
      },
      typography: {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontFamilyHeading: 'Inter, system-ui, sans-serif',
        fontSize: { base: '16px', sm: '14px', lg: '18px', xl: '20px' },
        fontWeight: { normal: 400, medium: 500, bold: 700 },
      },
      layout: {
        borderRadius: '8px',
        spacing: '16px',
        containerMaxWidth: '1280px',
        headerHeight: '64px',
        sidebarWidth: '256px',
      },
      emailTemplate: {
        headerColor: '#3b82f6',
        footerColor: '#111827',
        buttonColor: '#3b82f6',
        footerText: '',
        socialLinks: {},
      },
      smsTemplate: { senderName: brandName, signature: '' },
      seo: { title: brandName, description: '', keywords: [], ogImage: '' },
    };
  }

  /**
   * Get currency display name
   */
  getCurrencyName(code: string): string {
    const names: Record<string, string> = {
      USD: 'US Dollar',
      EUR: 'Euro',
      GBP: 'British Pound',
      JPY: 'Japanese Yen',
      CNY: 'Chinese Yuan',
      INR: 'Indian Rupee',
      BRL: 'Brazilian Real',
      CAD: 'Canadian Dollar',
      AUD: 'Australian Dollar',
      KRW: 'South Korean Won',
    };
    return names[code] || code;
  }
}
