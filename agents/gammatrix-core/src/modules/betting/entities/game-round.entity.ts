import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  OneToMany,
} from 'typeorm';
import { Bet } from './bet.entity';

export enum GameRoundStatus {
  OPEN = 'OPEN',
  SETTLED = 'SETTLED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
  VOID = 'VOID',
}

export enum GameType {
  SLOT = 'SLOT',
  LIVE_CASINO = 'LIVE_CASINO',
  SPORT_BOOK = 'SPORT_BOOK',
  VIRTUAL_SPORT = 'VIRTUAL_SPORT',
  LOTTERY = 'LOTTERY',
  TABLE_GAME = 'TABLE_GAME',
  POKER = 'POKER',
  FISHING = 'FISHING',
  CRASH = 'CRASH',
  OTHER = 'OTHER',
}

@Entity('game_rounds')
@Index(['playerId', 'createdAt'])
@Index(['provider', 'externalRoundId'], { unique: true })
@Index(['status', 'settledAt'])
@Index(['gameCode', 'createdAt'])
export class GameRound {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ length: 50 })
  provider: string; // 'GSC', 'EVOLUTION', 'PRAGMATIC', 'EZUGI', etc.

  @Column({ length: 50 })
  aggregator: string; // 'GSC', 'SOFTSWISS', 'SLOTEGRATOR', 'DIRECT'

  @Column({ name: 'external_round_id', length: 255 })
  externalRoundId: string; // Provider's round ID (wager_code for GSC)

  @Column({ name: 'external_wager_code', length: 255, nullable: true })
  externalWagerCode: string; // GSC wager_code or equivalent

  @Column({ name: 'game_code', length: 100 })
  gameCode: string;

  @Column({ name: 'game_name', length: 255, nullable: true })
  gameName: string;

  @Column({ name: 'game_type', type: 'enum', enum: GameType, default: GameType.SLOT })
  gameType: GameType;

  @Column({ name: 'product_code', nullable: true })
  productCode: number; // Provider's product code

  @Column({ name: 'total_bet_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  totalBetAmount: number;

  @Column({ name: 'valid_bet_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  validBetAmount: number; // For turnover calculation

  @Column({ name: 'total_win_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  totalWinAmount: number;

  @Column({ name: 'total_tip_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  totalTipAmount: number;

  @Column({ name: 'total_jackpot_amount', type: 'decimal', precision: 18, scale: 4, default: 0 })
  totalJackpotAmount: number;

  @Column({ name: 'net_result', type: 'decimal', precision: 18, scale: 4, default: 0 })
  netResult: number; // totalWinAmount - totalBetAmount

  @Column({ length: 10 })
  currency: string;

  @Column({ type: 'enum', enum: GameRoundStatus, default: GameRoundStatus.OPEN })
  status: GameRoundStatus;

  @Column({ name: 'is_free_round', default: false })
  isFreeRound: boolean;

  @Column({ type: 'varchar', name: 'bonus_id', nullable: true })
  bonusId: string; // Link to bonus if free round

  @Column({ name: 'channel_code', length: 50, nullable: true })
  channelCode: string;

  @Column({ name: 'device_type', length: 20, nullable: true })
  deviceType: string; // WEB, MOBILE, APP

  @Column({ name: 'ip_address', length: 45, nullable: true })
  ipAddress: string;

  @Column({ type: 'varchar', name: 'session_id', nullable: true })
  sessionId: string;

  @Column({ name: 'provider_data', type: 'jsonb', nullable: true })
  providerData: Record<string, any>; // Raw provider-specific data

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  startedAt: Date;

  @Column({ name: 'settled_at', type: 'timestamp', nullable: true })
  settledAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => Bet, (bet) => bet.round)
  bets: Bet[];
}
