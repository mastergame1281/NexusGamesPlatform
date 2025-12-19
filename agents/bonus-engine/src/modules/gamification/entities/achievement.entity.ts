import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum AchievementType {
  FIRST_DEPOSIT = 'FIRST_DEPOSIT',
  FIRST_WIN = 'FIRST_WIN',
  STREAK = 'STREAK',
  WAGERING = 'WAGERING',
  GAME_SPECIFIC = 'GAME_SPECIFIC',
  SOCIAL = 'SOCIAL',
  LOYALTY = 'LOYALTY',
}

export enum AchievementRarity {
  COMMON = 'COMMON',
  RARE = 'RARE',
  EPIC = 'EPIC',
  LEGENDARY = 'LEGENDARY',
}

@Entity('achievements')
@Index('idx_achievement_tenant', ['tenantId'])
export class Achievement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: AchievementType })
  type: AchievementType;

  @Column({ type: 'enum', enum: AchievementRarity, default: AchievementRarity.COMMON })
  rarity: AchievementRarity;

  @Column({ nullable: true })
  iconUrl: string;

  @Column({ type: 'int' })
  pointsReward: number;

  @Column({ type: 'jsonb' })
  criteria: {
    metric: string;
    threshold: number;
    gameId?: string;
    timeframe?: string;
  };

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
