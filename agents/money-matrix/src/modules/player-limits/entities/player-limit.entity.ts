import { Entity, Column, Index, Unique } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum KycLevel {
  NONE = 'none',
  BASIC = 'basic',
  VERIFIED = 'verified',
  ENHANCED = 'enhanced',
}

export enum PlayerStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  BLOCKED = 'blocked',
}

@Entity('player_limits')
@Index(['playerId', 'tenantId'])
@Unique(['playerId', 'tenantId'])
export class PlayerLimit extends BaseEntity {
  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ nullable: true })
  country: string;

  @Column({ default: 'USD' })
  currency: string;

  @Column({
    name: 'kyc_level',
    type: 'enum',
    enum: KycLevel,
    default: KycLevel.NONE,
  })
  kycLevel: KycLevel;

  @Column({
    type: 'enum',
    enum: PlayerStatus,
    default: PlayerStatus.ACTIVE,
  })
  status: PlayerStatus;

  // Deposit limits
  @Column({ name: 'daily_deposit_limit', type: 'decimal', precision: 18, scale: 2, default: 1000 })
  dailyDepositLimit: string;

  @Column({ name: 'weekly_deposit_limit', type: 'decimal', precision: 18, scale: 2, default: 5000 })
  weeklyDepositLimit: string;

  @Column({ name: 'monthly_deposit_limit', type: 'decimal', precision: 18, scale: 2, default: 10000 })
  monthlyDepositLimit: string;

  // Withdrawal limits
  @Column({ name: 'daily_withdrawal_limit', type: 'decimal', precision: 18, scale: 2, default: 500 })
  dailyWithdrawalLimit: string;

  @Column({ name: 'weekly_withdrawal_limit', type: 'decimal', precision: 18, scale: 2, default: 2500 })
  weeklyWithdrawalLimit: string;

  @Column({ name: 'monthly_withdrawal_limit', type: 'decimal', precision: 18, scale: 2, default: 5000 })
  monthlyWithdrawalLimit: string;

  // Transaction limits
  @Column({ name: 'min_deposit', type: 'decimal', precision: 18, scale: 2, default: 10 })
  minDeposit: string;

  @Column({ name: 'max_deposit', type: 'decimal', precision: 18, scale: 2, default: 5000 })
  maxDeposit: string;

  @Column({ name: 'min_withdrawal', type: 'decimal', precision: 18, scale: 2, default: 20 })
  minWithdrawal: string;

  @Column({ name: 'max_withdrawal', type: 'decimal', precision: 18, scale: 2, default: 2500 })
  maxWithdrawal: string;

  // Usage tracking
  @Column({ name: 'daily_deposit_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  dailyDepositUsed: string;

  @Column({ name: 'weekly_deposit_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  weeklyDepositUsed: string;

  @Column({ name: 'monthly_deposit_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  monthlyDepositUsed: string;

  @Column({ name: 'daily_withdrawal_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  dailyWithdrawalUsed: string;

  @Column({ name: 'weekly_withdrawal_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  weeklyWithdrawalUsed: string;

  @Column({ name: 'monthly_withdrawal_used', type: 'decimal', precision: 18, scale: 2, default: 0 })
  monthlyWithdrawalUsed: string;

  // Reset timestamps
  @Column({ name: 'daily_reset_at', type: 'timestamp', nullable: true })
  dailyResetAt: Date;

  @Column({ name: 'weekly_reset_at', type: 'timestamp', nullable: true })
  weeklyResetAt: Date;

  @Column({ name: 'monthly_reset_at', type: 'timestamp', nullable: true })
  monthlyResetAt: Date;

  // Custom limits override
  @Column({ name: 'custom_limits', type: 'jsonb', nullable: true })
  customLimits: Record<string, any>;

  @Column({ name: 'limits_updated_at', nullable: true })
  limitsUpdatedAt: Date;

  @Column({ name: 'suspension_reason', nullable: true })
  suspensionReason: string;

  @Column({ name: 'suspended_at', nullable: true })
  suspendedAt: Date;
}
