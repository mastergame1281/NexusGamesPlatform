import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { GameRound } from './game-round.entity';

export enum BetAction {
  BET = 'BET',           // Debit - Player places bet
  WIN = 'WIN',           // Credit - Player wins
  REFUND = 'REFUND',     // Credit - Bet refunded
  ROLLBACK = 'ROLLBACK', // Credit - Bet rolled back
  TIP = 'TIP',           // Debit - Player tips dealer
  BONUS = 'BONUS',       // Credit - Bonus payout
  JACKPOT = 'JACKPOT',   // Credit - Jackpot win
  CANCEL = 'CANCEL',     // Credit - Bet cancelled
  VOID = 'VOID',         // Credit - Bet voided
}

export enum BetStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

@Entity('bets')
@Index(['roundId', 'createdAt'])
@Index(['playerId', 'createdAt'])
@Index(['provider', 'externalBetId'], { unique: true })
@Index(['walletTransactionId'])
export class Bet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'round_id' })
  roundId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ length: 50 })
  provider: string; // 'GSC', 'EVOLUTION', etc.

  @Column({ name: 'external_bet_id', length: 255 })
  externalBetId: string; // Provider's transaction ID

  @Column({ name: 'external_wager_code', length: 255, nullable: true })
  externalWagerCode: string; // GSC wager_code

  @Column({ type: 'enum', enum: BetAction })
  action: BetAction;

  @Column({ type: 'decimal', precision: 18, scale: 4 })
  amount: number; // Always positive

  @Column({ name: 'balance_before', type: 'decimal', precision: 18, scale: 4, nullable: true })
  balanceBefore: number;

  @Column({ name: 'balance_after', type: 'decimal', precision: 18, scale: 4, nullable: true })
  balanceAfter: number;

  @Column({ length: 10 })
  currency: string;

  @Column({ type: 'enum', enum: BetStatus, default: BetStatus.COMPLETED })
  status: BetStatus;

  @Column({ type: 'varchar', name: 'wallet_transaction_id', nullable: true })
  walletTransactionId: string; // FK to transactions table in wallet

  @Column({ name: 'game_code', length: 100, nullable: true })
  gameCode: string;

  @Column({ name: 'wager_status', length: 50, nullable: true })
  wagerStatus: string; // BET, SETTLED, VOID, REFUND, CANCEL (from provider)

  @Column({ name: 'wager_type', length: 50, nullable: true })
  wagerType: string; // NORMAL, FREEROUND

  @Column({ name: 'provider_data', type: 'jsonb', nullable: true })
  providerData: Record<string, any>; // Raw provider-specific data

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'processed_at', type: 'timestamp', nullable: true })
  processedAt: Date;

  @Column({ name: 'error_code', length: 50, nullable: true })
  errorCode: string;

  @Column({ type: 'varchar', name: 'error_message', nullable: true })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => GameRound, (round) => round.bets)
  @JoinColumn({ name: 'round_id' })
  round: GameRound;
}
