import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

/**
 * GLI-19 §2.10 Compliant Audit Events for Bonus Engine
 */
export enum BonusAuditAction {
  // Bonus Lifecycle
  BONUS_CREATED = 'BONUS_CREATED',
  BONUS_ACTIVATED = 'BONUS_ACTIVATED',
  BONUS_COMPLETED = 'BONUS_COMPLETED',
  BONUS_CANCELLED = 'BONUS_CANCELLED',
  BONUS_EXPIRED = 'BONUS_EXPIRED',
  BONUS_FORFEITED = 'BONUS_FORFEITED',

  // Wagering
  WAGERING_STARTED = 'WAGERING_STARTED',
  WAGERING_PROGRESS = 'WAGERING_PROGRESS',
  WAGERING_COMPLETED = 'WAGERING_COMPLETED',
  WAGERING_FAILED = 'WAGERING_FAILED',
  WAGERING_CONTRIBUTION = 'WAGERING_CONTRIBUTION',

  // Abuse Prevention
  ABUSE_FLAG_RAISED = 'ABUSE_FLAG_RAISED',
  ABUSE_FLAG_CLEARED = 'ABUSE_FLAG_CLEARED',
  ABUSE_PATTERN_DETECTED = 'ABUSE_PATTERN_DETECTED',
  PLAYER_BLOCKED = 'PLAYER_BLOCKED',

  // Template Management
  TEMPLATE_CREATED = 'TEMPLATE_CREATED',
  TEMPLATE_UPDATED = 'TEMPLATE_UPDATED',
  TEMPLATE_DISABLED = 'TEMPLATE_DISABLED',
  TEMPLATE_ENABLED = 'TEMPLATE_ENABLED',

  // Admin Actions
  BONUS_MANUAL_GRANT = 'BONUS_MANUAL_GRANT',
  BONUS_MANUAL_CANCEL = 'BONUS_MANUAL_CANCEL',
  WAGERING_ADJUSTED = 'WAGERING_ADJUSTED',

  // System Events
  BONUS_BATCH_EXPIRED = 'BONUS_BATCH_EXPIRED',
  CLEANUP_EXECUTED = 'CLEANUP_EXECUTED',
}

export enum AuditLevel {
  INFO = 'INFO',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

@Entity('bonus_audit_logs')
@Index(['tenantId', 'createdAt'])
@Index(['playerId', 'createdAt'])
@Index(['bonusId'])
@Index(['action', 'createdAt'])
export class BonusAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ type: 'enum', enum: BonusAuditAction })
  action: BonusAuditAction;

  @Column({ type: 'enum', enum: AuditLevel, default: AuditLevel.INFO })
  level: AuditLevel;

  @Column({ name: 'player_id', nullable: true })
  @Index()
  playerId: string;

  @Column({ name: 'bonus_id', nullable: true })
  bonusId: string;

  @Column({ name: 'template_id', nullable: true })
  templateId: string;

  @Column({ name: 'admin_id', nullable: true })
  adminId: string;

  @Column({ name: 'request_id', nullable: true })
  requestId: string;

  @Column({ type: 'inet', name: 'ip_address', nullable: true })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true, type: 'text' })
  userAgent: string;

  @Column({ type: 'jsonb', nullable: true, name: 'previous_state' })
  previousState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'new_state' })
  newState: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true, type: 'text' })
  description: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true })
  amount: number;

  @Column({ nullable: true })
  currency: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
