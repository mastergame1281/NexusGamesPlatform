import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { League } from './league.entity';
import { Market } from '../../markets/entities/market.entity';

export enum EventStatus {
  SCHEDULED = 'scheduled',
  LIVE = 'live',
  SUSPENDED = 'suspended',
  FINISHED = 'finished',
  CANCELLED = 'cancelled',
  POSTPONED = 'postponed',
}

@Entity('events')
@Index('idx_event_tenant', ['tenant_id'])
@Index('idx_event_league', ['league_id'])
@Index('idx_event_status', ['status'])
@Index('idx_event_start_time', ['start_time'])
@Index('idx_event_tenant_status', ['tenant_id', 'status'])
@Index('idx_event_tenant_live', ['tenant_id', 'status', 'start_time'])
export class Event {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenant_id: string;

  @Column({ type: 'uuid' })
  league_id: string;

  @Column({ type: 'varchar', length: 200 })
  home_team: string;

  @Column({ type: 'varchar', length: 200 })
  away_team: string;

  @Column({ type: 'timestamp with time zone' })
  start_time: Date;

  @Column({
    type: 'enum',
    enum: EventStatus,
    default: EventStatus.SCHEDULED,
  })
  status: EventStatus;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  score: Record<string, unknown>;

  @Column({ type: 'varchar', length: 100, nullable: true })
  external_id: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @ManyToOne(() => League, (league) => league.events, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'league_id' })
  league: League;

  @OneToMany(() => Market, (market) => market.event)
  markets: Market[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
