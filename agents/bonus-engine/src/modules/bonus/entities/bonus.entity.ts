import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, OneToMany, Index } from 'typeorm';
import { PlayerBonus } from './player-bonus.entity';

export enum BonusReleaseType {
  INSTANT = 'INSTANT',       // Full bonus available immediately
  INCREMENTAL = 'INCREMENTAL', // Released in chunks as player wagers
  MILESTONE = 'MILESTONE',   // Released when milestones reached
}

export enum BonusType {
  WELCOME = 'WELCOME',
  DEPOSIT = 'DEPOSIT',
  NO_DEPOSIT = 'NO_DEPOSIT',
  FREE_SPINS = 'FREE_SPINS',
  FREE_BETS = 'FREE_BETS',
  CASHBACK = 'CASHBACK',
  RELOAD = 'RELOAD',
  VIP = 'VIP',
  REFERRAL = 'REFERRAL',
  LOYALTY = 'LOYALTY',
  BIRTHDAY = 'BIRTHDAY',
  WEEKLY_RELOAD = 'WEEKLY_RELOAD',
  GAME_SPECIFIC = 'GAME_SPECIFIC',
  TOURNAMENT = 'TOURNAMENT',
  HIGH_ROLLER = 'HIGH_ROLLER',
}

export enum BonusStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  EXPIRED = 'EXPIRED',
  DRAFT = 'DRAFT',
}

@Entity('bonuses')
@Index('idx_bonus_tenant', ['tenantId'])
@Index('idx_bonus_tenant_status', ['tenantId', 'status'])
export class Bonus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BonusType })
  type: BonusType;

  @Column({ type: 'enum', enum: BonusStatus, default: BonusStatus.ACTIVE })
  status: BonusStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  amount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  percentage: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  minDeposit: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  maxBonus: number;

  @Column({ type: 'int', default: 1 })
  wageringMultiplier: number;

  @Column({ type: 'int', default: 30 })
  validityDays: number;

  @Column({ type: 'int', nullable: true })
  freeSpinsCount: number;

  @Column({ nullable: true })
  freeSpinsGame: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  freeBetAmount: number;

  @Column({ type: 'jsonb', nullable: true })
  eligibilityCriteria: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  gameContributions: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  termsAndConditions: Record<string, any>;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ default: true })
  isAutoClaim: boolean;

  @Column({ default: false })
  requiresCode: boolean;

  @Column({ nullable: true })
  bonusCode: string;

  @Column({ default: false })
  isSticky: boolean;  // If true, bonus amount cannot be withdrawn (only winnings above bonus)

  @Column({ type: 'enum', enum: BonusReleaseType, default: BonusReleaseType.INSTANT })
  releaseType: BonusReleaseType;

  @Column({ type: 'boolean', default: false })
  stackable: boolean;

  @Column({ type: 'timestamp', nullable: true })
  startDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  endDate: Date;

  @Column({ nullable: true })
  campaignId: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  prizePoolClaimed: number;

  @Column({ type: 'int', nullable: true })
  maxPlayersCount: number;

  @OneToMany(() => PlayerBonus, playerBonus => playerBonus.bonus)
  playerBonuses: PlayerBonus[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
