import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('game_rounds')
@Index(['roundId', 'providerId'])
@Index(['playerId', 'tenantId', 'status'])
@Index(['providerId', 'startedAt'])
export class GameRoundEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'round_id' })
  roundId: string; // Provider's round ID

  @Column({ name: 'game_id' })
  gameId: string;

  @Column({ name: 'provider_id' })
  providerId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'session_id', nullable: true })
  sessionId: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: 'open'
  })
  status: 'open' | 'closed' | 'cancelled';

  @Column({
    type: 'decimal',
    precision: 18,
    scale: 2,
    default: 0,
    name: 'total_bet'
  })
  totalBet: number;

  @Column({
    type: 'decimal',
    precision: 18,
    scale: 2,
    default: 0,
    name: 'total_win'
  })
  totalWin: number;

  @Column({
    type: 'decimal',
    precision: 18,
    scale: 2,
    default: 0,
    name: 'net_result'
  })
  netResult: number;

  @Column({ length: 3 })
  currency: string;

  @Column({ default: false, name: 'used_bonus_funds' })
  usedBonusFunds: boolean;

  @Column({ nullable: true, name: 'bonus_id' })
  bonusId: string;

  @Column({
    type: 'decimal',
    precision: 18,
    scale: 2,
    nullable: true,
    name: 'bonus_contribution'
  })
  bonusContribution: number;

  @CreateDateColumn({ name: 'started_at' })
  startedAt: Date;

  @Column({ nullable: true, name: 'ended_at' })
  endedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ default: false })
  reconciled: boolean;

  @Column({ nullable: true, name: 'reconciled_at' })
  reconciledAt: Date;
}
