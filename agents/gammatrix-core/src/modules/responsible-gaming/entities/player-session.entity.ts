import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Player Session Entity
 * Tracks gaming sessions for reality check calculations
 *
 * GLI-19 §2.7 Reality Check Requirements
 */
@Entity('player_sessions')
@Index(['playerId', 'tenantId'])
@Index(['sessionId'], { unique: true })
@Index(['isActive'])
@Index(['startTime'])
export class PlayerSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  sessionId: string;

  @Column()
  playerId: string;

  @Column()
  tenantId: string;

  @Column({ type: 'timestamp' })
  startTime: Date;

  @Column({ type: 'timestamp', nullable: true })
  endTime: Date | null;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalWagered: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalWon: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  netResult: number;

  @Column({ type: 'int', default: 0 })
  wagerCount: number;

  @Column({ type: 'int', default: 0 })
  realityChecksShown: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRealityCheck: Date | null;

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
