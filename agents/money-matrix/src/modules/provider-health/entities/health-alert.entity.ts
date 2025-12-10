import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum AlertType {
  SUCCESS_RATE_LOW = 'success_rate_low',
  RESPONSE_TIME_HIGH = 'response_time_high',
  ERROR_SPIKE = 'error_spike',
  CIRCUIT_OPENED = 'circuit_opened',
  CIRCUIT_HALF_OPEN = 'circuit_half_open',
  CIRCUIT_CLOSED = 'circuit_closed',
  PROVIDER_DOWN = 'provider_down',
  PROVIDER_RECOVERED = 'provider_recovered',
  THROUGHPUT_LOW = 'throughput_low',
  TIMEOUT_SPIKE = 'timeout_spike',
}

export enum AlertSeverity {
  INFO = 'info',
  WARNING = 'warning',
  ERROR = 'error',
  CRITICAL = 'critical',
}

export enum AlertStatus {
  ACTIVE = 'active',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVED = 'resolved',
  SUPPRESSED = 'suppressed',
}

@Entity('health_alerts')
@Index(['providerId', 'status', 'createdAt'])
@Index(['type', 'severity', 'status'])
export class HealthAlert extends BaseEntity {
  @Column({ name: 'provider_id' })
  @Index()
  providerId: string;

  @Column({ name: 'provider_name' })
  providerName: string;

  @Column({ name: 'alert_reference', unique: true })
  alertReference: string;

  @Column({
    type: 'enum',
    enum: AlertType,
  })
  type: AlertType;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.ACTIVE,
  })
  status: AlertStatus;

  @Column()
  title: string;

  @Column({ type: 'text' })
  message: string;

  // Threshold values
  @Column({ name: 'threshold_value', type: 'decimal', precision: 10, scale: 2, nullable: true })
  thresholdValue: string;

  @Column({ name: 'actual_value', type: 'decimal', precision: 10, scale: 2, nullable: true })
  actualValue: string;

  @Column({ nullable: true })
  unit: string;

  // Timing
  @Column({ name: 'triggered_at' })
  triggeredAt: Date;

  @Column({ name: 'acknowledged_at', nullable: true })
  acknowledgedAt: Date;

  @Column({ name: 'acknowledged_by', nullable: true })
  acknowledgedBy: string;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy: string;

  @Column({ name: 'auto_resolved', default: false })
  autoResolved: boolean;

  // Suppression
  @Column({ name: 'suppressed_until', nullable: true })
  suppressedUntil: Date;

  @Column({ name: 'suppressed_by', nullable: true })
  suppressedBy: string;

  @Column({ name: 'suppression_reason', nullable: true })
  suppressionReason: string;

  // Related metrics
  @Column({ type: 'jsonb', nullable: true })
  relatedMetrics: {
    successRate?: string;
    errorRate?: string;
    avgResponseTime?: string;
    totalRequests?: number;
    failedRequests?: number;
  };

  // Notification tracking
  @Column({ name: 'notifications_sent', type: 'jsonb', nullable: true })
  notificationsSent: Array<{
    channel: string;
    sentAt: Date;
    recipient: string;
    status: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
