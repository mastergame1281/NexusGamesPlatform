import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index
} from 'typeorm';

@Entity('gsc_transactions')
export class GscTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'gsc_transaction_id', length: 255 })
  @Index({ unique: true })
  gscTransactionId: string;

  @Column({ name: 'wager_code', length: 255 })
  @Index()
  wagerCode: string;

  @Column({ name: 'wager_status', length: 50, nullable: true })
  wagerStatus: string;

  @Column({ name: 'round_id', length: 255, nullable: true })
  roundId: string;

  @Column({ length: 50 })
  action: string;

  @Column({ name: 'player_id', type: 'uuid' })
  @Index()
  playerId: string;

  @Column({ name: 'member_account', length: 50 })
  memberAccount: string;

  @Column('decimal', { precision: 18, scale: 4 })
  amount: number;

  @Column({ name: 'bet_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  betAmount: number;

  @Column({ name: 'valid_bet_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  validBetAmount: number;

  @Column({ name: 'prize_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  prizeAmount: number;

  @Column({ name: 'tip_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  tipAmount: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ name: 'product_code' })
  productCode: number;

  @Column({ name: 'game_code', length: 255, nullable: true, default: 'UNKNOWN' })
  gameCode: string;

  @Column({ name: 'game_type', length: 50, nullable: true, default: 'SLOT' })
  gameType: string;

  @Column({ name: 'wager_type', length: 50, nullable: true, default: 'NORMAL' })
  wagerType: string;

  @Column({ name: 'channel_code', length: 50, nullable: true })
  channelCode: string;

  @Column('jsonb', { nullable: true })
  payload: Record<string, any>;

  @Column({ name: 'settled_at', type: 'timestamp', nullable: true })
  @Index()
  settledAt: Date | null;

  @Column({ name: 'internal_transaction_id', type: 'uuid', nullable: true })
  internalTransactionId: string | null;

  @Column({ name: 'bonus_deducted', type: 'decimal', precision: 18, scale: 4, nullable: true })
  bonusDeducted: number | null;

  @Column({ name: 'player_bonus_id', type: 'uuid', nullable: true })
  playerBonusId: string | null;

  @Column({ default: false })
  reconciled: boolean;

  @Column({ name: 'reconciled_at', type: 'timestamp', nullable: true })
  reconciledAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  @Index()
  createdAt: Date;
}
