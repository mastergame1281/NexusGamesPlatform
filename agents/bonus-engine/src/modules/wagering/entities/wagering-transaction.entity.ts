import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { PlayerBonus } from '../../bonus/entities/player-bonus.entity';

@Entity('wagering_transactions')
@Index('idx_wagering_tx_tenant', ['tenantId'])
@Index(['tenantId', 'playerBonusId', 'createdAt'])
@Index('idx_wagering_tx_bet_id', ['betId'])
export class WageringTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column({ nullable: true })
  playerBonusId?: string;

  @ManyToOne(() => PlayerBonus)
  @JoinColumn({ name: 'playerBonusId' })
  playerBonus?: PlayerBonus;

  @Column()
  playerId: string;

  @Column()
  gameId: string;

  @Column()
  gameName: string;

  @Column()
  gameCategory: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  betAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  winAmount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2 })
  contributionRate: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  wageringContribution: number;

  @Column({ type: 'varchar', nullable: true })
  betId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}
