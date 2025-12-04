import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToOne, JoinColumn } from 'typeorm';
import { Tenant } from './tenant.entity';

@Entity('tenant_configs')
export class TenantConfig {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', unique: true })
  tenantId: string;

  // Feature flags
  @Column({ type: 'jsonb', name: 'feature_flags' })
  featureFlags: {
    kyc: boolean;
    multiCurrency: boolean;
    bonusEngine: boolean;
    sportsbook: boolean;
    casino: boolean;
    lottery: boolean;
    poker: boolean;
    liveDealer: boolean;
    virtualSports: boolean;
    affiliates: boolean;
    loyalty: boolean;
    tournaments: boolean;
    socialFeatures: boolean;
    mobileApp: boolean;
    apiAccess: boolean;
  };

  // Product catalog
  @Column({ type: 'jsonb', name: 'products' })
  products: {
    id: string;
    name: string;
    enabled: boolean;
    config: Record<string, any>;
  }[];

  // Pricing configuration
  @Column({ type: 'jsonb', name: 'pricing' })
  pricing: {
    currency: string;
    commissionRate: number;
    minDeposit: number;
    maxDeposit: number;
    minWithdrawal: number;
    maxWithdrawal: number;
    withdrawalFee: number;
    depositFee: number;
  };

  // Limits configuration
  @Column({ type: 'jsonb', name: 'limits' })
  limits: {
    dailyDepositLimit: number;
    weeklyDepositLimit: number;
    monthlyDepositLimit: number;
    dailyWithdrawalLimit: number;
    weeklyWithdrawalLimit: number;
    monthlyWithdrawalLimit: number;
    maxBetAmount: number;
    maxWinAmount: number;
  };

  // Jurisdiction settings
  @Column({ type: 'jsonb', name: 'jurisdictions' })
  jurisdictions: {
    allowed: string[];
    blocked: string[];
    requiresLicense: string[];
    licenses: {
      jurisdiction: string;
      licenseNumber: string;
      issuer: string;
      expiresAt: Date;
    }[];
  };

  // Language settings
  @Column({ type: 'jsonb', name: 'languages' })
  languages: {
    default: string;
    supported: string[];
    fallback: string;
  };

  // Currency settings
  @Column({ type: 'jsonb', name: 'currencies' })
  currencies: {
    default: string;
    supported: string[];
    displayFormat: {
      symbolPosition: 'before' | 'after';
      decimalSeparator: string;
      thousandsSeparator: string;
    };
    rates?: Record<string, number>; // Exchange rates relative to default currency
    displayFormats?: Record<string, {
      symbol: string;
      symbolPosition: 'before' | 'after';
      decimalSeparator: string;
      thousandsSeparator: string;
      decimalPlaces: number;
    }>;
  };

  // Payment methods
  @Column({ type: 'jsonb', name: 'payment_methods' })
  paymentMethods: {
    deposits: {
      provider: string;
      enabled: boolean;
      minAmount: number;
      maxAmount: number;
      fee: number;
      config: Record<string, any>;
    }[];
    withdrawals: {
      provider: string;
      enabled: boolean;
      minAmount: number;
      maxAmount: number;
      fee: number;
      processingTime: string;
      config: Record<string, any>;
    }[];
  };

  // Communication settings
  @Column({ type: 'jsonb', name: 'communication' })
  communication: {
    email: {
      fromName: string;
      fromEmail: string;
      replyTo: string;
      smtp: {
        host: string;
        port: number;
        secure: boolean;
        user: string;
        password: string;
      };
    };
    sms: {
      provider: string;
      config: Record<string, any>;
    };
    push: {
      enabled: boolean;
      config: Record<string, any>;
    };
  };

  // Compliance settings
  @Column({ type: 'jsonb', name: 'compliance' })
  compliance: {
    kycRequired: boolean;
    kycThreshold: number;
    amlEnabled: boolean;
    responsibleGaming: {
      selfExclusion: boolean;
      depositLimits: boolean;
      sessionLimits: boolean;
      realityChecks: boolean;
      coolingOffPeriod: boolean;
    };
    gdpr: {
      enabled: boolean;
      dataRetentionDays: number;
      cookieConsent: boolean;
    };
  };

  // Integration settings
  @Column({ type: 'jsonb', name: 'integrations' })
  integrations: {
    analytics: {
      googleAnalytics?: string;
      mixpanel?: string;
      segment?: string;
    };
    support: {
      intercom?: string;
      zendesk?: string;
      freshdesk?: string;
    };
    marketing: {
      mailchimp?: string;
      sendgrid?: string;
    };
  };

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToOne(() => Tenant, tenant => tenant.config)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;
}
