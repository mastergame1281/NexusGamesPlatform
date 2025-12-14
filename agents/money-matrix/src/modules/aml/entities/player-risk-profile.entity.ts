import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

@Entity('player_risk_profiles')
@Index(['playerId', 'tenantId'], { unique: true })
@Index(['tenantId', 'riskLevel'])
export class PlayerRiskProfile extends BaseEntity {
  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'overall_score', type: 'int', default: 0 })
  overallScore: number;

  @Column({
    type: 'enum',
    enum: RiskLevel,
    default: RiskLevel.LOW,
  })
  riskLevel: RiskLevel;

  @Column({ type: 'jsonb', nullable: true })
  riskFactors: Array<{
    name: string;
    weight: number;
    score: number;
    description: string;
  }>;

  @Column({ name: 'total_deposits', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalDeposits: string;

  @Column({ name: 'total_withdrawals', type: 'decimal', precision: 18, scale: 2, default: 0 })
  totalWithdrawals: string;

  @Column({ name: 'deposit_count', type: 'int', default: 0 })
  depositCount: number;

  @Column({ name: 'withdrawal_count', type: 'int', default: 0 })
  withdrawalCount: number;

  @Column({ name: 'alert_count', type: 'int', default: 0 })
  alertCount: number;

  @Column({ name: 'high_severity_alert_count', type: 'int', default: 0 })
  highSeverityAlertCount: number;

  @Column({ name: 'last_alert_date', nullable: true })
  lastAlertDate?: Date;

  @Column({ name: 'countries_used', type: 'jsonb', default: [] })
  countriesUsed: string[];

  @Column({ name: 'payment_methods_used', type: 'jsonb', default: [] })
  paymentMethodsUsed: string[];

  @Column({ name: 'last_calculated_at', nullable: true })
  lastCalculatedAt?: Date;
}
