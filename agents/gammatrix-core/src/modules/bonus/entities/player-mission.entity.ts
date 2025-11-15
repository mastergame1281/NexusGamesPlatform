import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { Mission } from './mission.entity';

export enum PlayerMissionStatus {
  ASSIGNED = 'ASSIGNED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  CLAIMED = 'CLAIMED',
  EXPIRED = 'EXPIRED',
  FAILED = 'FAILED',
}

@Entity('player_missions')
@Index(['playerId', 'missionId'])
@Index(['playerId', 'status'])
export class PlayerMission {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'mission_id' })
  missionId: string;

  @Column({ type: 'enum', enum: PlayerMissionStatus, default: PlayerMissionStatus.ASSIGNED })
  status: PlayerMissionStatus;

  @Column({ type: 'jsonb', name: 'objectives_progress' })
  objectivesProgress: Array<{
    objectiveId: string;
    current: number;
    target: number;
    completed: boolean;
  }>;

  @Column({ type: 'decimal', precision: 2, scale: 2, default: 0, name: 'overall_progress' })
  overallProgress: number;

  @Column({ type: 'timestamp', nullable: true, name: 'started_at' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'claimed_at' })
  claimedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Player)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @ManyToOne(() => Mission, mission => mission.playerMissions)
  @JoinColumn({ name: 'mission_id' })
  mission: Mission;
}
