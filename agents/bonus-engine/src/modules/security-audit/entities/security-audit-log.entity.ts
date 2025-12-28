import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import {
  SecurityEventType,
  ThreatLevel,
  RemediationStatus,
} from '../../../../../../libs/security-audit/src';

/**
 * Security Audit Log Entity for TypeORM
 * Tracks security events, threats, and remediation across the platform
 */
@Entity('security_audit_logs')
@Index(['tenantId', 'createdAt'])
@Index(['userId', 'createdAt'])
@Index(['eventType', 'createdAt'])
@Index(['threatLevel', 'createdAt'])
@Index(['ipAddress', 'createdAt'])
@Index(['isBlocked', 'createdAt'])
@Index(['remediationStatus'])
export class SecurityAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ type: 'varchar', name: 'event_type' })
  eventType: SecurityEventType;

  @Column({ type: 'varchar', name: 'threat_level', default: ThreatLevel.LOW })
  threatLevel: ThreatLevel;

  @Column({ name: 'user_id', nullable: true })
  userId?: string;

  @Column({ name: 'affiliate_id', nullable: true })
  affiliateId?: string;

  @Column({ name: 'actor_type', nullable: true })
  actorType?: string;

  @Column({ name: 'target_resource', nullable: true })
  targetResource?: string;

  @Column({ name: 'target_entity_type', nullable: true })
  targetEntityType?: string;

  @Column({ name: 'target_entity_id', nullable: true })
  targetEntityId?: string;

  @Column({ type: 'inet', name: 'ip_address', nullable: true })
  ipAddress?: string;

  @Column({ name: 'user_agent', nullable: true, type: 'text' })
  userAgent?: string;

  @Column({ nullable: true })
  country?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ name: 'request_id', nullable: true })
  requestId?: string;

  @Column({ name: 'session_id', nullable: true })
  sessionId?: string;

  @Column({ name: 'attack_signature', nullable: true, type: 'text' })
  attackSignature?: string;

  @Column({ name: 'failed_attempts', default: 0 })
  failedAttempts: number;

  @Column({ name: 'is_blocked', default: false })
  isBlocked: boolean;

  @Column({ name: 'block_duration', nullable: true })
  blockDuration?: number;

  @Column({ name: 'raw_payload', nullable: true, type: 'text' })
  rawPayload?: string;

  @Column({ type: 'jsonb', nullable: true })
  headers?: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @Column({
    type: 'varchar',
    name: 'remediation_status',
    default: RemediationStatus.PENDING,
  })
  remediationStatus: RemediationStatus;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy?: string;

  @Column({ name: 'resolved_at', nullable: true, type: 'timestamptz' })
  resolvedAt?: Date;

  @Column({ nullable: true, type: 'text' })
  resolution?: string;

  @Column({ nullable: true, type: 'text' })
  description?: string;

  @Column({ name: 'service_name', nullable: true })
  serviceName?: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
