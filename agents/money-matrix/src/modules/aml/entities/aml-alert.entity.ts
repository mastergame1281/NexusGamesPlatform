import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ALERT = 'alert',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  OPEN = 'open',
  UNDER_REVIEW = 'under_review',
  RESOLVED = 'resolved',
  ESCALATED = 'escalated',
  SAR_FILED = 'sar_filed',
}

@Entity('aml_alerts')
@Index(['playerId', 'tenantId', 'createdAt'])
@Index(['tenantId', 'status', 'severity'])
@Index(['alertCode', 'tenantId'])
export class AMLAlert extends BaseEntity {
  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'transaction_id', nullable: true })
  @Index()
  transactionId?: string;

  @Column({ name: 'alert_code' })
  alertCode: string;

  @Column({ name: 'alert_name' })
  alertName: string;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
    default: AlertSeverity.INFO,
  })
  severity: AlertSeverity;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.OPEN,
  })
  status: AlertStatus;

  @Column({ name: 'assigned_to', nullable: true })
  assignedTo?: string;

  @Column({ type: 'text', nullable: true })
  resolution?: string;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt?: Date;

  @Column({ name: 'risk_score', type: 'int', default: 0 })
  riskScore: number;

  @Column({ name: 'requires_edd', default: false })
  requiresEDD: boolean;

  @Column({ name: 'requires_sar', default: false })
  requiresSAR: boolean;
}
