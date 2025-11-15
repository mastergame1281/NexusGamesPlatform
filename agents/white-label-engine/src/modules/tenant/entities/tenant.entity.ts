import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany, OneToOne } from 'typeorm';
import { TenantDomain } from './tenant-domain.entity';
import { TenantTheme } from './tenant-theme.entity';
import { TenantConfig } from './tenant-config.entity';
import { TenantAsset } from './tenant-asset.entity';

export enum TenantStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
  TRIAL = 'TRIAL',
  CANCELLED = 'CANCELLED',
}

export enum TenantTier {
  FREE = 'FREE',
  STARTER = 'STARTER',
  PROFESSIONAL = 'PROFESSIONAL',
  ENTERPRISE = 'ENTERPRISE',
}

@Entity('tenants')
@Index(['subdomain'], { unique: true })
@Index(['slug'], { unique: true })
export class Tenant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ unique: true })
  subdomain: string;

  @Column({ type: 'enum', enum: TenantStatus, default: TenantStatus.PENDING })
  status: TenantStatus;

  @Column({ type: 'enum', enum: TenantTier, default: TenantTier.FREE })
  tier: TenantTier;

  @Column({ name: 'owner_email' })
  @Index()
  ownerEmail: string;

  @Column({ name: 'owner_name' })
  ownerName: string;

  @Column({ name: 'owner_phone', nullable: true })
  ownerPhone: string;

  @Column({ name: 'company_name', nullable: true })
  companyName: string;

  @Column({ name: 'company_registration', nullable: true })
  companyRegistration: string;

  @Column({ name: 'tax_id', nullable: true })
  taxId: string;

  @Column({ nullable: true })
  country: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', default: {} })
  metadata: Record<string, any>;

  // Resource quotas
  @Column({ type: 'jsonb', name: 'resource_limits' })
  resourceLimits: {
    maxPlayers?: number;
    maxApiCallsPerDay?: number;
    maxStorageMB?: number;
    maxCustomDomains?: number;
    maxAdminUsers?: number;
    features?: string[];
  };

  // Billing
  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  balance: number;

  @Column({ name: 'billing_email', nullable: true })
  billingEmail: string;

  @Column({ type: 'timestamp', nullable: true, name: 'trial_ends_at' })
  trialEndsAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'subscription_ends_at' })
  subscriptionEndsAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'last_payment_at' })
  lastPaymentAt: Date;

  // Activation
  @Column({ name: 'is_active', default: false })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true, name: 'activated_at' })
  activatedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  // Relations
  @OneToMany(() => TenantDomain, domain => domain.tenant)
  domains: TenantDomain[];

  @OneToOne(() => TenantTheme, theme => theme.tenant)
  theme: TenantTheme;

  @OneToOne(() => TenantConfig, config => config.tenant)
  config: TenantConfig;

  @OneToMany(() => TenantAsset, asset => asset.tenant)
  assets: TenantAsset[];
}
