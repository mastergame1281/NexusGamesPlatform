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
import { Event } from '../../events/entities/event.entity';
import { Odds } from '../../odds/entities/odds.entity';

export enum MarketType {
  MATCH_WINNER = '1x2',
  OVER_UNDER = 'over_under',
  HANDICAP = 'handicap',
  BOTH_TEAMS_SCORE = 'btts',
  DOUBLE_CHANCE = 'double_chance',
  CORRECT_SCORE = 'correct_score',
  HALF_TIME_RESULT = 'ht_result',
  HALF_TIME_FULL_TIME = 'ht_ft',
  FIRST_GOAL = 'first_goal',
  TOTAL_GOALS = 'total_goals',
  ODD_EVEN = 'odd_even',
  PLAYER_PROPS = 'player_props',
  MONEYLINE = 'moneyline',
  SPREAD = 'spread',
  TOTALS = 'totals',
  CUSTOM = 'custom',
}

export enum MarketStatus {
  OPEN = 'open',
  SUSPENDED = 'suspended',
  CLOSED = 'closed',
  SETTLED = 'settled',
  CANCELLED = 'cancelled',
}

@Entity('markets')
@Index('idx_market_tenant', ['tenant_id'])
@Index('idx_market_event', ['event_id'])
@Index('idx_market_status', ['status'])
@Index('idx_market_event_type', ['event_id', 'market_type'])
export class Market {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenant_id: string;

  @Column({ type: 'uuid' })
  event_id: string;

  @Column({
    type: 'enum',
    enum: MarketType,
  })
  market_type: MarketType;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  specifier: string; // e.g., "2.5" for Over/Under 2.5

  @Column({
    type: 'enum',
    enum: MarketStatus,
    default: MarketStatus.OPEN,
  })
  status: MarketStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  winning_selection: string;

  @Column({ type: 'int', default: 0 })
  sort_order: number;

  @ManyToOne(() => Event, (event) => event.markets, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'event_id' })
  event: Event;

  @OneToMany(() => Odds, (odds) => odds.market)
  odds: Odds[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
