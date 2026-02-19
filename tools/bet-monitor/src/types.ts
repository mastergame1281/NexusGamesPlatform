export interface BetPlacedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
}

export interface RoundCompletedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  validBetAmount: number;
  prizeAmount: number;
  tipAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
  winAmount: number;
  netResult: number;
}

export type KafkaEvent =
  | { topic: 'game.bet.placed'; data: BetPlacedEvent }
  | { topic: 'game.round.completed'; data: RoundCompletedEvent };

export interface CliOptions {
  broker: string;
  player?: string;
  game?: string;
  provider?: string;
  minAmount: number;
  format: 'stream' | 'table';
  json: boolean;
}

export interface RollingStats {
  bets: number;
  wins: number;
  losses: number;
  volume: number;
  netResult: number;
  windowStart: number;
}
