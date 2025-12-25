import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { PaymentProvider } from './provider.entity';

export enum PaymentMethodType {
  CREDIT_CARD = 'credit_card',
  DEBIT_CARD = 'debit_card',
  BANK_TRANSFER = 'bank_transfer',
  E_WALLET = 'e_wallet',
  CRYPTO = 'crypto',
  PREPAID_CARD = 'prepaid_card',
  MOBILE_PAYMENT = 'mobile_payment',
  VOUCHER = 'voucher',
}

export enum PaymentMethodStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DEPRECATED = 'deprecated',
}

@Entity('payment_methods')
@Index(['providerId', 'code'], { unique: true })
@Index(['status', 'displayOrder'])
export class PaymentMethod extends BaseEntity {
  @Column({ name: 'provider_id' })
  providerId: string;

  @ManyToOne(() => PaymentProvider, { eager: true })
  @JoinColumn({ name: 'provider_id' })
  provider: PaymentProvider;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 100 })
  name: string;

  @Column({ name: 'display_name', length: 100 })
  displayName: string;

  @Column({ nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: PaymentMethodType,
  })
  type: PaymentMethodType;

  @Column({
    type: 'enum',
    enum: PaymentMethodStatus,
    default: PaymentMethodStatus.ACTIVE,
  })
  status: PaymentMethodStatus;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ type: 'simple-array', name: 'supported_currencies' })
  supportedCurrencies: string[];

  @Column({ type: 'simple-array', name: 'supported_countries', default: '' })
  supportedCountries: string[];

  // Deposit limits
  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'min_deposit', default: 0 })
  minDeposit: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'max_deposit', nullable: true })
  maxDeposit: string;

  // Withdrawal limits
  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'min_withdrawal', default: 0 })
  minWithdrawal: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'max_withdrawal', nullable: true })
  maxWithdrawal: string;

  // Fees
  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'deposit_fee_percent', default: 0 })
  depositFeePercent: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'deposit_fee_fixed', default: 0 })
  depositFeeFixed: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, name: 'withdrawal_fee_percent', default: 0 })
  withdrawalFeePercent: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, name: 'withdrawal_fee_fixed', default: 0 })
  withdrawalFeeFixed: string;

  // Processing times
  @Column({ name: 'deposit_processing_time', nullable: true })
  depositProcessingTime: string; // e.g., "Instant", "1-2 hours", "1-3 business days"

  @Column({ name: 'withdrawal_processing_time', nullable: true })
  withdrawalProcessingTime: string;

  // Display
  @Column({ name: 'display_order', default: 100 })
  displayOrder: number;

  @Column({ name: 'icon_url', nullable: true })
  iconUrl: string;

  @Column({ name: 'logo_url', nullable: true })
  logoUrl: string;

  // Features
  @Column({ name: 'supports_deposit', default: true })
  supportsDeposit: boolean;

  @Column({ name: 'supports_withdrawal', default: true })
  supportsWithdrawal: boolean;

  @Column({ name: 'requires_kyc', default: false })
  requiresKyc: boolean;

  @Column({ name: 'kyc_level_required', nullable: true })
  kycLevelRequired: string; // 'basic', 'intermediate', 'advanced'

  // Configuration
  @Column({ type: 'jsonb', name: 'form_fields', nullable: true })
  formFields: {
    name: string;
    label: string;
    type: 'text' | 'number' | 'select' | 'date' | 'hidden';
    required: boolean;
    validation?: string;
    options?: { value: string; label: string }[];
  }[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  // Restrictions
  @Column({ type: 'jsonb', nullable: true })
  restrictions: {
    blockedCountries?: string[];
    allowedUserTiers?: string[];
    maxDailyDeposit?: number;
    maxDailyWithdrawal?: number;
    maxMonthlyDeposit?: number;
    maxMonthlyWithdrawal?: number;
    newUserOnly?: boolean;
    firstDepositOnly?: boolean;
  };
}
