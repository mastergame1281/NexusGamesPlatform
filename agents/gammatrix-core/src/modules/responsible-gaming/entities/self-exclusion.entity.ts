import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Self-Exclusion Durations
 * GLI-19 §2.6 compliant periods
 */
export enum SelfExclusionDuration {
  HOURS_24 = '24_HOURS',
  DAYS_7 = '7_DAYS',
  DAYS_30 = '30_DAYS',
  MONTHS_6 = '6_MONTHS',
  YEAR_1 = '1_YEAR',
  PERMANENT = 'PERMANENT',
}

/**
 * Self-Exclusion Status
 */
export enum SelfExclusionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  REVERSED = 'REVERSED',
  CANCELLED = 'CANCELLED',
}

/**
 * Self-Exclusion Scope
 * Determines whether exclusion applies to single tenant or all tenants
 */
export enum SelfExclusionScope {
  SINGLE_TENANT = 'SINGLE_TENANT',
  MULTI_TENANT = 'MULTI_TENANT',
}

/**
 * Self-Exclusion Entity
 * Tracks player self-exclusion records
 *
 * GLI-19 §2.6 Requirements:
 * - Players can self-exclude for predefined periods
 * - During exclusion: no deposits, no wagers, no bonus claims, no game access
 * - Exclusion starts immediately upon request
 * - Reversal requires cooling-off period and re-verification
 * - Complete audit trail of all exclusion actions
 */
@Entity('self_exclusions')
@Index(['playerId', 'tenantId'])
@Index(['playerId', 'status'])
@Index(['expiresAt'])
@Index(['createdAt'])
export class SelfExclusion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: SelfExclusionDuration,
  })
  duration: SelfExclusionDuration;

  @Column({
    type: 'enum',
    enum: SelfExclusionStatus,
    default: SelfExclusionStatus.ACTIVE,
  })
  status: SelfExclusionStatus;

  @Column({
    type: 'enum',
    enum: SelfExclusionScope,
    default: SelfExclusionScope.SINGLE_TENANT,
  })
  scope: SelfExclusionScope;

  @Column({ type: 'timestamp', name: 'started_at' })
  startedAt: Date;

  @Column({ type: 'timestamp', name: 'expires_at', nullable: true })
  expiresAt: Date | null;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'inet', nullable: true, name: 'request_ip' })
  requestIp: string | null;

  @Column({ type: 'varchar', nullable: true, name: 'request_user_agent' })
  requestUserAgent: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'reversed_at' })
  reversedAt: Date | null;

  @Column({ type: 'varchar', nullable: true, name: 'reversed_by' })
  reversedBy: string | null;

  @Column({ type: 'text', nullable: true, name: 'reversal_reason' })
  reversalReason: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
