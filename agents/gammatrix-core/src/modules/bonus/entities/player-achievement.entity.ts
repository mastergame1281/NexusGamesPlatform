import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { Achievement } from './achievement.entity';

export enum PlayerAchievementStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CLAIMED = 'CLAIMED',
}

@Entity('player_achievements')
@Index(['playerId', 'achievementId'], { unique: true })
@Index(['playerId', 'status'])
export class PlayerAchievement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'achievement_id' })
  achievementId: string;

  @Column({ type: 'enum', enum: PlayerAchievementStatus, default: PlayerAchievementStatus.IN_PROGRESS })
  status: PlayerAchievementStatus;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  progress: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'target_value' })
  targetValue: number;

  @Column({ type: 'decimal', precision: 2, scale: 2, default: 0, name: 'progress_percent' })
  progressPercent: number;

  @Column({ type: 'timestamp', nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'claimed_at' })
  claimedAt: Date;

  @Column({ type: 'integer', default: 0, name: 'completion_count' })
  completionCount: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Player)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @ManyToOne(() => Achievement, achievement => achievement.playerAchievements)
  @JoinColumn({ name: 'achievement_id' })
  achievement: Achievement;
}
