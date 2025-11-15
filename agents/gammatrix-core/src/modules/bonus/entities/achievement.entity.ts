import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { PlayerAchievement } from './player-achievement.entity';

export enum AchievementType {
  REGISTRATION = 'REGISTRATION',
  FIRST_DEPOSIT = 'FIRST_DEPOSIT',
  WAGERING_MILESTONE = 'WAGERING_MILESTONE',
  WIN_STREAK = 'WIN_STREAK',
  GAME_SPECIFIC = 'GAME_SPECIFIC',
  LOYALTY_LEVEL = 'LOYALTY_LEVEL',
  REFERRAL = 'REFERRAL',
  DAILY_LOGIN = 'DAILY_LOGIN',
  TOURNAMENT_WIN = 'TOURNAMENT_WIN',
  MISSION_COMPLETE = 'MISSION_COMPLETE',
}

export enum AchievementRarity {
  COMMON = 'COMMON',
  RARE = 'RARE',
  EPIC = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

@Entity('achievements')
@Index(['tenantId', 'achievementType'])
export class Achievement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: AchievementType, name: 'achievement_type' })
  achievementType: AchievementType;

  @Column({ type: 'enum', enum: AchievementRarity, default: AchievementRarity.COMMON })
  rarity: AchievementRarity;

  @Column({ nullable: true, name: 'icon_url' })
  iconUrl: string;

  // Completion criteria
  @Column({ type: 'jsonb', name: 'completion_criteria' })
  completionCriteria: {
    type: 'count' | 'amount' | 'streak' | 'level';
    target: number;
    gameIds?: string[];
    category?: string;
    timeframe?: number; // in days
  };

  // Rewards
  @Column({ type: 'jsonb' })
  rewards: {
    points?: number;
    bonusTemplateId?: string;
    badgeId?: string;
    cashAmount?: number;
    freeSpins?: number;
    customRewards?: Record<string, any>;
  };

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'boolean', default: false, name: 'is_hidden' })
  isHidden: boolean;

  @Column({ type: 'boolean', default: false, name: 'is_repeatable' })
  isRepeatable: boolean;

  @Column({ type: 'integer', default: 0 })
  points: number;

  @Column({ type: 'integer', default: 0, name: 'display_order' })
  displayOrder: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => PlayerAchievement, pa => pa.achievement)
  playerAchievements: PlayerAchievement[];
}
