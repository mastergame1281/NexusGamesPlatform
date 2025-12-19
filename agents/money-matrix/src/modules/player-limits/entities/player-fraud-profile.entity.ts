import { Entity, Column, Index, Unique } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('player_fraud_profiles')
@Index(['playerId', 'tenantId'])
@Unique(['playerId', 'tenantId'])
export class PlayerFraudProfile extends BaseEntity {
  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({
    name: 'risk_level',
    type: 'enum',
    enum: RiskLevel,
    default: RiskLevel.LOW,
  })
  riskLevel: RiskLevel;

  @Column({ name: 'risk_score', type: 'int', default: 0 })
  riskScore: number;

  // Velocity tracking
  @Column({ name: 'total_transactions', type: 'int', default: 0 })
  totalTransactions: number;

  @Column({ name: 'failed_transactions', type: 'int', default: 0 })
  failedTransactions: number;

  @Column({ name: 'flagged_transactions', type: 'int', default: 0 })
  flaggedTransactions: number;

  @Column({ name: 'chargeback_count', type: 'int', default: 0 })
  chargebackCount: number;

  @Column({ name: 'total_deposit_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalDepositAmount: string;

  @Column({ name: 'total_withdrawal_amount', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalWithdrawalAmount: string;

  // Device tracking
  @Column({ name: 'known_devices', type: 'jsonb', default: [] })
  knownDevices: string[];

  @Column({ name: 'known_ips', type: 'jsonb', default: [] })
  knownIps: string[];

  @Column({ name: 'suspicious_ips', type: 'jsonb', default: [] })
  suspiciousIps: string[];

  // Behavioral patterns
  @Column({ name: 'avg_transaction_amount', type: 'decimal', precision: 18, scale: 2, nullable: true })
  avgTransactionAmount?: string;

  @Column({ name: 'typical_transaction_time', type: 'jsonb', nullable: true })
  typicalTransactionTime?: { hourOfDay: number[]; dayOfWeek: number[] };

  @Column({ name: 'payment_methods_used', type: 'jsonb', default: [] })
  paymentMethodsUsed: string[];

  // Flags and alerts
  @Column({ name: 'active_flags', type: 'jsonb', default: [] })
  activeFlags: Array<{
    flag: string;
    reason: string;
    addedAt: string;
    expiresAt?: string;
  }>;

  @Column({ name: 'is_blocked', default: false })
  isBlocked: boolean;

  @Column({ name: 'blocked_reason', nullable: true })
  blockedReason?: string;

  @Column({ name: 'blocked_at', nullable: true })
  blockedAt?: Date;

  // Last assessment
  @Column({ name: 'last_assessment_at', nullable: true })
  lastAssessmentAt?: Date;

  @Column({ name: 'last_transaction_at', nullable: true })
  lastTransactionAt?: Date;

  // Audit trail
  @Column({ name: 'risk_history', type: 'jsonb', default: [] })
  riskHistory: Array<{
    date: string;
    previousScore: number;
    newScore: number;
    reason: string;
  }>;
}
