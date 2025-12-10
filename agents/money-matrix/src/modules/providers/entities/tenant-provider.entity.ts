import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { PaymentProvider } from './provider.entity';

export enum TenantProviderStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_SETUP = 'PENDING_SETUP',
  SUSPENDED = 'SUSPENDED',
}

@Entity('tenant_payment_providers')
@Index(['tenantId', 'providerId'], { unique: true })
@Index(['tenantId', 'status'])
@Index(['tenantId', 'isDefault'])
export class TenantPaymentProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'provider_id' })
  @Index()
  providerId: string;

  @ManyToOne(() => PaymentProvider, { eager: false })
  @JoinColumn({ name: 'provider_id' })
  provider: PaymentProvider;

  @Column({
    type: 'enum',
    enum: TenantProviderStatus,
    default: TenantProviderStatus.PENDING_SETUP,
  })
  status: TenantProviderStatus;

  @Column({ name: 'is_default', default: false })
  isDefault: boolean;

  @Column({ type: 'jsonb', name: 'credentials', nullable: true })
  credentials: {
    apiKey?: string;
    apiSecret?: string;
    merchantId?: string;
    webhookSecret?: string;
    publicKey?: string;
    privateKey?: string;
    [key: string]: string | undefined;
  };

  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'deposit_fee_percent', nullable: true })
  depositFeePercent: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'deposit_fee_fixed', nullable: true })
  depositFeeFixed: string | null;

  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'withdrawal_fee_percent', nullable: true })
  withdrawalFeePercent: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'withdrawal_fee_fixed', nullable: true })
  withdrawalFeeFixed: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'min_deposit', nullable: true })
  minDeposit: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'max_deposit', nullable: true })
  maxDeposit: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'min_withdrawal', nullable: true })
  minWithdrawal: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'max_withdrawal', nullable: true })
  maxWithdrawal: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'daily_deposit_limit', nullable: true })
  dailyDepositLimit: string | null;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'daily_withdrawal_limit', nullable: true })
  dailyWithdrawalLimit: string | null;

  @Column({ type: 'simple-array', name: 'enabled_currencies', nullable: true })
  enabledCurrencies: string[] | null;

  @Column({ type: 'simple-array', name: 'enabled_countries', nullable: true })
  enabledCountries: string[] | null;

  @Column({ type: 'simple-array', name: 'enabled_methods', nullable: true })
  enabledMethods: string[] | null;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'activated_at' })
  activatedAt: Date | null;
}

export interface TenantProviderWithConfig {
  id: string;
  providerId: string;
  providerCode: string;
  providerName: string;
  providerType: string;
  status: TenantProviderStatus;
  isDefault: boolean;
  priority: number;
  depositFeePercent: string;
  depositFeeFixed: string;
  withdrawalFeePercent: string;
  withdrawalFeeFixed: string;
  minDeposit: string;
  maxDeposit: string;
  minWithdrawal: string;
  maxWithdrawal: string;
  supportedCurrencies: string[];
  supportedCountries: string[];
  supportedMethods: string[];
}
