import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { PlayerBonus } from './player-bonus.entity';

@Entity('wagering_progress')
@Index(['playerBonusId', 'createdAt'])
export class WageringProgress {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_bonus_id' })
  playerBonusId: string;

  @Column({ name: 'transaction_id' })
  @Index()
  transactionId: string;

  @Column({ name: 'game_id', nullable: true })
  gameId: string;

  @Column({ nullable: true })
  category: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'bet_amount' })
  betAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'contribution_percent' })
  contributionPercent: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'contributed_amount' })
  contributedAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'wagering_after' })
  wageringAfter: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => PlayerBonus, playerBonus => playerBonus.wageringProgress)
  @JoinColumn({ name: 'player_bonus_id' })
  playerBonus: PlayerBonus;
}
