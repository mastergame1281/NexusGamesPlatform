import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AlertType {
  VELOCITY_BREACH = 'VELOCITY_BREACH',
  THRESHOLD_BREACH = 'THRESHOLD_BREACH',
  SUSPICIOUS_PATTERN = 'SUSPICIOUS_PATTERN',
  HIGH_RISK_PLAYER = 'HIGH_RISK_PLAYER',
  PEP_MATCH = 'PEP_MATCH',
  SANCTIONS_MATCH = 'SANCTIONS_MATCH',
  SOF_REQUIRED = 'SOF_REQUIRED',
  STRUCTURING_SUSPECTED = 'STRUCTURING_SUSPECTED',
  UNUSUAL_ACTIVITY = 'UNUSUAL_ACTIVITY',
  MANUAL_FLAG = 'MANUAL_FLAG',
}

export enum AlertSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum AlertStatus {
  OPEN = 'OPEN',
  UNDER_REVIEW = 'UNDER_REVIEW',
  ESCALATED = 'ESCALATED',
  DISMISSED = 'DISMISSED',
  SAR_FILED = 'SAR_FILED',
  CLOSED = 'CLOSED',
}

@Entity('aml_alerts')
@Index(['tenantId', 'status', 'createdAt'])
@Index(['playerId', 'tenantId'])
@Index(['severity', 'status'])
export class AmlAlert {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @Column()
  @Index()
  playerId: string;

  @Column({
    type: 'enum',
    enum: AlertType,
  })
  alertType: AlertType;

  @Column({
    type: 'enum',
    enum: AlertSeverity,
  })
  severity: AlertSeverity;

  @Column({
    type: 'enum',
    enum: AlertStatus,
    default: AlertStatus.OPEN,
  })
  status: AlertStatus;

  @Column({ type: 'int', default: 0 })
  riskScore: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  triggeredRules: Array<{
    ruleId: string;
    ruleName: string;
    severity: string;
    score: number;
    reason: string;
    details: Record<string, any>;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  transactionDetails: {
    transactionId?: string;
    type?: string;
    amount?: number;
    currency?: string;
    method?: string;
    timestamp?: Date;
  };

  @Column({ type: 'jsonb', nullable: true })
  playerSnapshot: {
    email?: string;
    kycStatus?: string;
    accountAge?: number;
    totalDeposits?: number;
    totalWithdrawals?: number;
    previousRiskScore?: number;
  };

  @Column({ nullable: true })
  jurisdiction: string;

  @Column({ nullable: true })
  assignedTo: string;

  @Column({ type: 'timestamp', nullable: true })
  assignedAt: Date;

  @Column({ nullable: true })
  reviewedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes: string;

  @Column({ nullable: true })
  sarReferenceNumber: string;

  @Column({ type: 'timestamp', nullable: true })
  sarFiledAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: string;
    performedBy: string;
    timestamp: Date;
    notes?: string;
    previousStatus?: string;
    newStatus?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  relatedAlerts: string[]; // IDs of related alerts

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date;
}
