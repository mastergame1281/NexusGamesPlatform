import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum LimitType {
  DAILY_DEPOSIT = 'DAILY_DEPOSIT',
  WEEKLY_DEPOSIT = 'WEEKLY_DEPOSIT',
  MONTHLY_DEPOSIT = 'MONTHLY_DEPOSIT',
  DAILY_LOSS = 'DAILY_LOSS',
  WEEKLY_LOSS = 'WEEKLY_LOSS',
  MONTHLY_LOSS = 'MONTHLY_LOSS',
  DAILY_WAGER = 'DAILY_WAGER',
  WEEKLY_WAGER = 'WEEKLY_WAGER',
  MONTHLY_WAGER = 'MONTHLY_WAGER',
  SESSION_TIME = 'SESSION_TIME',
  SESSION_LOSS = 'SESSION_LOSS',
}

export enum LimitStatus {
  ACTIVE = 'ACTIVE',
  PENDING_INCREASE = 'PENDING_INCREASE', // Increase has cooling off period
  PENDING_DECREASE = 'PENDING_DECREASE',
  INACTIVE = 'INACTIVE',
}

@Entity('player_limits')
@Index(['tenantId', 'playerId', 'limitType'])
@Index(['playerId', 'status'])
export class PlayerLimit {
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
    enum: LimitType,
  })
  limitType: LimitType;

  @Column({
    type: 'enum',
    enum: LimitStatus,
    default: LimitStatus.ACTIVE,
  })
  status: LimitStatus;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  limitValue: number;

  @Column({ length: 3, default: 'EUR' })
  currency: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  currentUsage: number;

  @Column({ type: 'timestamp', nullable: true })
  periodStartAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  periodEndsAt: Date;

  // For pending changes (increases have cooling off)
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  pendingValue: number;

  @Column({ type: 'timestamp', nullable: true })
  pendingEffectiveAt: Date;

  @Column({ nullable: true })
  pendingReason: string;

  @Column({ nullable: true })
  setBy: string; // Player or admin

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: string;
    performedBy: string;
    timestamp: Date;
    previousValue?: number;
    newValue?: number;
    notes?: string;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  @Index()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
