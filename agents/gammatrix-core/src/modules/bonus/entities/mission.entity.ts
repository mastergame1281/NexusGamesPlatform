import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { PlayerMission } from './player-mission.entity';

export enum MissionType {
  DAILY = 'DAILY',
  WEEKLY = 'WEEKLY',
  MONTHLY = 'MONTHLY',
  SPECIAL = 'SPECIAL',
  QUEST_CHAIN = 'QUEST_CHAIN',
}

export enum MissionDifficulty {
  EASY = 'EASY',
  MEDIUM = 'MEDIUM',
  HARD = 'HARD',
  EXPERT = 'EXPERT',
}

@Entity('missions')
@Index(['tenantId', 'missionType'])
export class Mission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'enum', enum: MissionType, name: 'mission_type' })
  missionType: MissionType;

  @Column({ type: 'enum', enum: MissionDifficulty, default: MissionDifficulty.MEDIUM })
  difficulty: MissionDifficulty;

  @Column({ nullable: true, name: 'icon_url' })
  iconUrl: string;

  // Objectives
  @Column({ type: 'jsonb' })
  objectives: Array<{
    id: string;
    description: string;
    type: 'wager' | 'deposit' | 'play_game' | 'win' | 'streak';
    target: number;
    gameIds?: string[];
    category?: string;
  }>;

  // Rewards
  @Column({ type: 'jsonb' })
  rewards: {
    points?: number;
    bonusTemplateId?: string;
    cash?: number;
    freeSpins?: number;
    achievementId?: string;
  };

  // Availability
  @Column({ type: 'timestamp', nullable: true, name: 'available_from' })
  availableFrom: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'available_until' })
  availableUntil: Date;

  @Column({ type: 'integer', nullable: true, name: 'duration_hours' })
  durationHours: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'boolean', default: false, name: 'is_repeatable' })
  isRepeatable: boolean;

  @Column({ type: 'jsonb', nullable: true, name: 'eligibility_criteria' })
  eligibilityCriteria: {
    vipTiers?: string[];
    minLevel?: number;
    requiredMissionIds?: string[];
  };

  @Column({ type: 'integer', default: 0, name: 'display_order' })
  displayOrder: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => PlayerMission, pm => pm.mission)
  playerMissions: PlayerMission[];
}
