import { Entity, Column } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum ProviderType {
  CARD_PROCESSOR = 'card_processor',
  WALLET = 'wallet',
  BANK_TRANSFER = 'bank_transfer',
  CRYPTO = 'crypto',
  PREPAID_CARD = 'prepaid_card',
  MOBILE_PAYMENT = 'mobile_payment'
}

export enum ProviderStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEGRADED = 'degraded'
}

@Entity('payment_providers')
export class PaymentProvider extends BaseEntity {
  @Column({ unique: true })
  code: string;

  @Column()
  name: string;

  @Column({
    type: 'enum',
    enum: ProviderType
  })
  type: ProviderType;

  @Column({
    type: 'enum',
    enum: ProviderStatus,
    default: ProviderStatus.ACTIVE
  })
  status: ProviderStatus;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'jsonb' })
  config: {
    apiKey?: string;
    apiSecret?: string;
    webhookSecret?: string;
    endpoint?: string;
    [key: string]: any;
  };

  @Column({ type: 'simple-array' })
  supportedCurrencies: string[];

  @Column({ type: 'simple-array' })
  supportedCountries: string[];

  @Column({ type: 'simple-array' })
  supportedMethods: string[];

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  depositFeePercent: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  depositFeeFixed: string;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  withdrawalFeePercent: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  withdrawalFeeFixed: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  minDepositAmount: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  maxDepositAmount: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  minWithdrawalAmount: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  maxWithdrawalAmount: string;

  @Column({ name: 'priority', default: 100 })
  priority: number;

  @Column({ name: 'success_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: string;

  @Column({ name: 'avg_processing_time', type: 'int', default: 0 })
  avgProcessingTime: number;

  @Column({ name: 'daily_volume', type: 'decimal', precision: 18, scale: 2, default: 0 })
  dailyVolume: string;

  @Column({ name: 'daily_limit', type: 'decimal', precision: 18, scale: 2, nullable: true })
  dailyLimit: string;

  @Column({ name: 'monthly_volume', type: 'decimal', precision: 18, scale: 2, default: 0 })
  monthlyVolume: string;

  @Column({ name: 'monthly_limit', type: 'decimal', precision: 18, scale: 2, nullable: true })
  monthlyLimit: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
