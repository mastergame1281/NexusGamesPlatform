import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Player } from '../../player/entities/player.entity';

export enum SessionStatus {
  ACTIVE = 'ACTIVE',
  EXPIRED = 'EXPIRED',
  TERMINATED = 'TERMINATED',
}

@Entity('sessions')
@Index(['playerId', 'status'])
@Index(['token'], { unique: true })
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ unique: true })
  token: string;

  @Column({ name: 'refresh_token' })
  refreshToken: string;

  @Column({ type: 'enum', enum: SessionStatus, default: SessionStatus.ACTIVE })
  status: SessionStatus;

  @Column({ type: 'varchar', name: 'device_type', nullable: true })
  deviceType: string;

  @Column({ type: 'varchar', name: 'device_id', nullable: true })
  deviceId: string;

  @Column({ type: 'varchar', name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ type: 'inet', name: 'ip_address' })
  ipAddress: string;

  @Column({ type: 'varchar', nullable: true })
  country: string;

  @Column({ type: 'varchar', nullable: true })
  city: string;

  @Column({ type: 'point', nullable: true, name: 'geo_location' })
  geoLocation: string;

  @Column({ type: 'timestamp', name: 'last_activity_at' })
  lastActivityAt: Date;

  @Column({ type: 'timestamp', name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Player, player => player.sessions)
  @JoinColumn({ name: 'player_id' })
  player: Player;
}
