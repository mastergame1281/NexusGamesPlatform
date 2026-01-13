import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum ExclusionType {
  COOLING_OFF = 'COOLING_OFF', // Short-term break (24h - 7 days)
  SELF_EXCLUSION = 'SELF_EXCLUSION', // Long-term (6 months - 5 years)
  GAMSTOP = 'GAMSTOP', // UK national scheme
  PERMANENT = 'PERMANENT', // Lifetime exclusion
}

export enum ExclusionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED', // Only for cooling off, after period
  PENDING_END = 'PENDING_END', // Waiting for end date
}

@Entity('self_exclusions')
@Index(['tenantId', 'playerId', 'type', 'status'])
@Index(['expiresAt', 'status'])
export class SelfExclusion {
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
    enum: ExclusionType,
  })
  type: ExclusionType;

  @Column({
    type: 'enum',
    enum: ExclusionStatus,
    default: ExclusionStatus.ACTIVE,
  })
  status: ExclusionStatus;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ type: 'timestamp' })
  @Index()
  startsAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  @Index()
  expiresAt: Date;

  @Column({ type: 'int', nullable: true })
  durationDays: number;

  // For Gamstop
  @Column({ nullable: true })
  gamstopReferenceId: string;

  @Column({ type: 'timestamp', nullable: true })
  gamstopCheckedAt: Date;

  // Scope - which products are excluded
  @Column({ type: 'jsonb', default: ['all'] })
  excludedProducts: string[]; // 'all', 'casino', 'sportsbook', 'poker', etc.

  @Column({ nullable: true })
  initiatedBy: string; // Player ID or 'system' or 'gamstop'

  @Column({ nullable: true })
  jurisdiction: string;

  @Column({ type: 'jsonb', nullable: true })
  playerAcknowledgment: {
    acknowledgedAt: Date;
    ipAddress: string;
    userAgent: string;
    termsVersion?: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: string;
    performedBy: string;
    timestamp: Date;
    notes?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  endedAt: Date;
}
