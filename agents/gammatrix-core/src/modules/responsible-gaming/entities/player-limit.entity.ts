import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * GLI-19 §2.5 Player Limits Entity
 * Stores all responsible gaming limits per player
 *
 * Limit Types:
 * - DEPOSIT: Daily, Weekly, Monthly deposit limits
 * - LOSS: Daily, Weekly, Monthly loss limits
 * - WAGER: Per-bet maximum wager limit
 * - SESSION_DURATION: Maximum session duration in minutes
 *
 * Enforcement Rules:
 * - Limit decreases: Immediate effect
 * - Limit increases: 24-72 hour cooling off period (configurable per tenant)
 */

export enum LimitType {
  DEPOSIT_DAILY = 'DEPOSIT_DAILY',
  DEPOSIT_WEEKLY = 'DEPOSIT_WEEKLY',
  DEPOSIT_MONTHLY = 'DEPOSIT_MONTHLY',
  LOSS_DAILY = 'LOSS_DAILY',
  LOSS_WEEKLY = 'LOSS_WEEKLY',
  LOSS_MONTHLY = 'LOSS_MONTHLY',
  WAGER_PER_BET = 'WAGER_PER_BET',
  SESSION_DURATION = 'SESSION_DURATION', // in minutes
}

export enum LimitPeriod {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  PER_BET = 'PER_BET',
  SESSION = 'SESSION',
}

export enum LimitStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  PENDING_INCREASE = 'PENDING_INCREASE', // Waiting for cooling off period
}

@Entity('player_limits')
@Index(['playerId', 'tenantId', 'limitType'], { unique: true })
@Index(['tenantId', 'playerId'])
@Index(['status'])
@Index(['createdAt'])
export class PlayerLimit {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  playerId: string;

  @Column()
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: LimitType,
  })
  limitType: LimitType;

  @Column({
    type: 'enum',
    enum: LimitPeriod,
  })
  period: LimitPeriod;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    comment: 'Limit amount in player currency',
  })
  amount: number;

  @Column({
    type: 'enum',
    enum: LimitStatus,
    default: LimitStatus.ACTIVE,
  })
  status: LimitStatus;

  @Column({
    type: 'timestamp',
    nullable: true,
    comment: 'When the limit becomes effective (for increases after cooling off)',
  })
  effectiveAt: Date | null;

  @Column({
    type: 'decimal',
    precision: 15,
    scale: 2,
    nullable: true,
    comment: 'Previous limit amount before change',
  })
  previousAmount: number | null;

  @Column({
    type: 'varchar',
    nullable: true,
    comment: 'Admin ID if limit was set by admin',
  })
  setByAdminId: string | null;

  @Column({
    default: false,
    comment: 'Whether this limit was set by player (true) or admin (false)',
  })
  setByPlayer: boolean;

  @Column({
    type: 'jsonb',
    nullable: true,
    comment: 'Additional metadata (e.g., reason, notes)',
  })
  metadata: Record<string, any>;

  @Column({
    type: 'inet',
    nullable: true,
    comment: 'IP address when limit was set',
  })
  ipAddress: string | null;

  @Column({
    type: 'varchar',
    nullable: true,
    comment: 'User agent when limit was set',
  })
  userAgent: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({
    type: 'timestamp',
    nullable: true,
    comment: 'Soft delete timestamp',
  })
  deletedAt: Date | null;
}
