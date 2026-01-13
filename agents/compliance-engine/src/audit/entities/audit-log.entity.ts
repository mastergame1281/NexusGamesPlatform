import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum ComplianceAuditAction {
  // AML Actions
  AML_ALERT_CREATED = 'AML_ALERT_CREATED',
  AML_ALERT_REVIEWED = 'AML_ALERT_REVIEWED',
  AML_ALERT_ESCALATED = 'AML_ALERT_ESCALATED',
  AML_ALERT_DISMISSED = 'AML_ALERT_DISMISSED',
  AML_SAR_FILED = 'AML_SAR_FILED',
  AML_TRANSACTION_FLAGGED = 'AML_TRANSACTION_FLAGGED',

  // KYC Actions
  KYC_VERIFICATION_STARTED = 'KYC_VERIFICATION_STARTED',
  KYC_VERIFICATION_COMPLETED = 'KYC_VERIFICATION_COMPLETED',
  KYC_VERIFICATION_FAILED = 'KYC_VERIFICATION_FAILED',
  KYC_DOCUMENT_UPLOADED = 'KYC_DOCUMENT_UPLOADED',
  KYC_DOCUMENT_REVIEWED = 'KYC_DOCUMENT_REVIEWED',

  // Screening Actions
  PEP_SCREENING_PERFORMED = 'PEP_SCREENING_PERFORMED',
  PEP_MATCH_FOUND = 'PEP_MATCH_FOUND',
  SANCTIONS_SCREENING_PERFORMED = 'SANCTIONS_SCREENING_PERFORMED',
  SANCTIONS_MATCH_FOUND = 'SANCTIONS_MATCH_FOUND',
  SCREENING_CLEARED = 'SCREENING_CLEARED',

  // Source of Funds
  SOF_VERIFICATION_REQUESTED = 'SOF_VERIFICATION_REQUESTED',
  SOF_DOCUMENTATION_SUBMITTED = 'SOF_DOCUMENTATION_SUBMITTED',
  SOF_VERIFICATION_APPROVED = 'SOF_VERIFICATION_APPROVED',
  SOF_VERIFICATION_REJECTED = 'SOF_VERIFICATION_REJECTED',

  // Responsible Gaming
  GAMSTOP_CHECK_PERFORMED = 'GAMSTOP_CHECK_PERFORMED',
  GAMSTOP_EXCLUSION_FOUND = 'GAMSTOP_EXCLUSION_FOUND',
  DEPOSIT_LIMIT_SET = 'DEPOSIT_LIMIT_SET',
  LOSS_LIMIT_SET = 'LOSS_LIMIT_SET',
  SESSION_LIMIT_SET = 'SESSION_LIMIT_SET',
  COOLING_OFF_ACTIVATED = 'COOLING_OFF_ACTIVATED',
  SELF_EXCLUSION_ACTIVATED = 'SELF_EXCLUSION_ACTIVATED',
  SELF_EXCLUSION_ENDED = 'SELF_EXCLUSION_ENDED',
  REALITY_CHECK_DISPLAYED = 'REALITY_CHECK_DISPLAYED',

  // Configuration Changes
  CONFIG_UPDATED = 'CONFIG_UPDATED',
  THRESHOLD_MODIFIED = 'THRESHOLD_MODIFIED',

  // Access & Admin
  ADMIN_LOGIN = 'ADMIN_LOGIN',
  REPORT_GENERATED = 'REPORT_GENERATED',
  DATA_EXPORTED = 'DATA_EXPORTED',
}

export enum AuditLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  CRITICAL = 'CRITICAL',
  REGULATORY = 'REGULATORY', // For regulatory-required logging
}

@Entity('compliance_audit_logs')
@Index(['tenantId', 'createdAt'])
@Index(['playerId', 'createdAt'])
@Index(['action', 'createdAt'])
@Index(['level', 'createdAt'])
export class ComplianceAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: ComplianceAuditAction,
  })
  action: ComplianceAuditAction;

  @Column({
    type: 'enum',
    enum: AuditLevel,
    default: AuditLevel.INFO,
  })
  level: AuditLevel;

  @Column({ nullable: true })
  @Index()
  playerId: string;

  @Column({ nullable: true })
  performedBy: string; // Admin/system user ID

  @Column({ nullable: true })
  performedByType: string; // 'admin', 'system', 'service'

  @Column({ nullable: true })
  targetId: string; // ID of the affected entity (alert, verification, etc.)

  @Column({ nullable: true })
  targetType: string; // 'aml_alert', 'kyc_verification', 'player_limit', etc.

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  previousState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  newState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true })
  ipAddress: string;

  @Column({ nullable: true })
  userAgent: string;

  @Column({ nullable: true })
  requestId: string;

  @Column({ nullable: true })
  jurisdiction: string;

  @Column({ default: true })
  success: boolean;

  @Column({ nullable: true })
  errorCode: string;

  @Column({ type: 'text', nullable: true })
  errorMessage: string;

  @CreateDateColumn()
  @Index()
  createdAt: Date;
}
