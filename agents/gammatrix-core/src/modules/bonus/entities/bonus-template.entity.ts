import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { PlayerBonus } from './player-bonus.entity';

export enum BonusType {
  WELCOME = 'WELCOME',
  DEPOSIT = 'DEPOSIT',
  NO_DEPOSIT = 'NO_DEPOSIT',
  FREE_SPINS = 'FREE_SPINS',
  FREE_BET = 'FREE_BET',
  CASHBACK = 'CASHBACK',
  RELOAD = 'RELOAD',
  VIP = 'VIP',
  REFERRAL = 'REFERRAL',
  BIRTHDAY = 'BIRTHDAY',
  LOYALTY = 'LOYALTY',
  TOURNAMENT = 'TOURNAMENT',
  MISSION = 'MISSION',
}

export enum BonusStatus {
  DRAFT = 'DRAFT',
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  EXPIRED = 'EXPIRED',
  ARCHIVED = 'ARCHIVED',
}

export enum TriggerType {
  REGISTRATION = 'REGISTRATION',
  DEPOSIT = 'DEPOSIT',
  MANUAL = 'MANUAL',
  CODE = 'CODE',
  AUTOMATIC = 'AUTOMATIC',
  ACHIEVEMENT = 'ACHIEVEMENT',
  LEVEL_UP = 'LEVEL_UP',
  SCHEDULED = 'SCHEDULED',
}

@Entity('bonus_templates')
@Index(['tenantId', 'bonusType'])
@Index(['code'], { unique: true, where: 'code IS NOT NULL' })
export class BonusTemplate {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'enum', enum: BonusType, name: 'bonus_type' })
  bonusType: BonusType;

  @Column({ unique: true, nullable: true })
  code: string;

  @Column({ type: 'enum', enum: TriggerType, name: 'trigger_type' })
  triggerType: TriggerType;

  @Column({ type: 'enum', enum: BonusStatus, default: BonusStatus.DRAFT })
  status: BonusStatus;

  // Bonus value configuration
  @Column({ type: 'jsonb', name: 'value_config' })
  valueConfig: {
    type: 'percentage' | 'fixed' | 'free_spins';
    amount?: number;
    percentage?: number;
    maxAmount?: number;
    minDeposit?: number;
    currency?: string;
  };

  // Wagering requirements
  @Column({ type: 'jsonb', name: 'wagering_config' })
  wageringConfig: {
    multiplier: number;
    wagerOnBonus: boolean;
    wagerOnDeposit: boolean;
    validityDays: number;
    maxBetAmount?: number;
  };

  // Game restrictions
  @Column({ type: 'jsonb', nullable: true, name: 'game_restrictions' })
  gameRestrictions: {
    allowedGames?: string[];
    excludedGames?: string[];
    gameContributions?: Record<string, number>; // game category -> contribution %
  };

  // Eligibility criteria
  @Column({ type: 'jsonb', nullable: true, name: 'eligibility_criteria' })
  eligibilityCriteria: {
    minVipTier?: string;
    maxVipTier?: string;
    countries?: string[];
    excludedCountries?: string[];
    minAge?: number;
    newPlayersOnly?: boolean;
    depositMethods?: string[];
    minDepositAmount?: number;
    maxUsagePerPlayer?: number;
    requiresKyc?: boolean;
  };

  // Budget and limits
  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true, name: 'total_budget' })
  totalBudget: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'used_budget' })
  usedBudget: number;

  @Column({ type: 'integer', nullable: true, name: 'max_claims' })
  maxClaims: number;

  @Column({ type: 'integer', default: 0, name: 'total_claims' })
  totalClaims: number;

  // Validity period
  @Column({ type: 'timestamp', nullable: true, name: 'valid_from' })
  validFrom: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'valid_until' })
  validUntil: Date;

  // Priority and sorting
  @Column({ type: 'integer', default: 0 })
  priority: number;

  @Column({ type: 'boolean', default: false, name: 'is_featured' })
  isFeatured: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'terms_conditions' })
  termsConditions: {
    text?: string;
    url?: string;
  };

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  deletedAt: Date;

  @OneToMany(() => PlayerBonus, playerBonus => playerBonus.bonusTemplate)
  playerBonuses: PlayerBonus[];
}
