import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('game_sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'operator_id' })
  operatorId: string;

  @Column({ name: 'game_id' })
  gameId: string;

  @Column({ name: 'provider_id', nullable: true })
  providerId: string;

  @Column({ name: 'session_token' })
  sessionToken: string;

  @Column({ name: 'launch_url', type: 'text', nullable: true })
  launchUrl: string;

  @Column()
  currency: string;

  @Column({ name: 'is_demo', default: false })
  isDemo: boolean;

  @Column({ name: 'device_type' })
  deviceType: string;

  @Column({ default: 'active' })
  status: string;

  @CreateDateColumn({ name: 'started_at' })
  startedAt: Date;

  @Column({ name: 'ended_at', nullable: true })
  endedAt: Date;

  @Column({ name: 'last_activity', default: () => 'CURRENT_TIMESTAMP' })
  lastActivity: Date;
}
