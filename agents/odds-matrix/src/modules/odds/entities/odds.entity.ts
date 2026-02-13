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
import { Market } from '../../markets/entities/market.entity';
import { OddsHistory } from './odds-history.entity';

export enum OddsStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  SETTLED = 'settled',
  VOIDED = 'voided',
}

@Entity('odds')
@Index('idx_odds_tenant', ['tenant_id'])
@Index('idx_odds_market', ['market_id'])
@Index('idx_odds_market_selection', ['market_id', 'selection'])
@Index('idx_odds_status', ['status'])
export class Odds {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenant_id: string;

  @Column({ type: 'uuid' })
  market_id: string;

  @Column({ type: 'varchar', length: 200 })
  selection: string; // e.g., "Home", "Draw", "Away", "Over", "Under"

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  odds_value: number;

  @Column({ type: 'decimal', precision: 8, scale: 6, nullable: true })
  probability: number;

  @Column({ type: 'decimal', precision: 10, scale: 4, nullable: true })
  previous_odds: number;

  @Column({
    type: 'enum',
    enum: OddsStatus,
    default: OddsStatus.ACTIVE,
  })
  status: OddsStatus;

  @Column({ type: 'boolean', default: false })
  is_winner: boolean;

  @ManyToOne(() => Market, (market) => market.odds, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'market_id' })
  market: Market;

  @OneToMany(() => OddsHistory, (history) => history.odds)
  history: OddsHistory[];

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
