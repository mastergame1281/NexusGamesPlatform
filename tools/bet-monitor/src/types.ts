// Kafka payload as published by aggregator-integration kafka.service.ts
// Fields are transformed from the internal interface before publishing
export interface BetPlacedEvent {
  playerId: string;
  memberAccount: string;
  transactionId: string; // mapped from wagerCode
  roundId?: string;
  betAmount: number;
  currency: string;
  gameId: string;         // mapped from gameCode
  category: string;       // mapped from gameType (lowercased)
  productCode: number;
  provider: string;
  timestamp: string;
  source: string;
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
  gameId: string;         // mapped from gameCode
  gameType: string;
  productCode: number;
  provider: string;
  winAmount: number;
  netResult: number;
  timestamp: string;
  source: string;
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
