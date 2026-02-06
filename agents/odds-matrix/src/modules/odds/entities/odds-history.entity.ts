import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  ManyToOne,
  JoinColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';
import { Odds } from './odds.entity';

@Entity('odds_history')
@Index('idx_odds_history_odds', ['odds_id'])
@Index('idx_odds_history_changed_at', ['changed_at'])
export class OddsHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  odds_id: string;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  old_value: number;

  @Column({ type: 'decimal', precision: 10, scale: 4 })
  new_value: number;

  @Column({ type: 'timestamp with time zone', default: () => 'CURRENT_TIMESTAMP' })
  changed_at: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reason: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  changed_by: string; // user id or 'system' or 'feed:<provider>'

  @ManyToOne(() => Odds, (odds) => odds.history, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'odds_id' })
  odds: Odds;

  @CreateDateColumn()
  created_at: Date;
}
