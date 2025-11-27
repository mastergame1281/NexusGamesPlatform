export interface WalletCreditedEvent {
  eventType: 'wallet.credited';
  playerId: string;
  transactionId: string;
  amount: number;
  currency: string;
  type: 'DEPOSIT' | 'WIN' | 'BONUS' | 'ADJUSTMENT';
  balanceAfter: number;
  timestamp: Date;
  metadata?: {
    paymentMethod?: string;
    isFirstDeposit?: boolean;
  };
}

export interface WalletDebitedEvent {
  eventType: 'wallet.debited';
  playerId: string;
  transactionId: string;
  amount: number;
  currency: string;
  type: 'WITHDRAWAL' | 'BET' | 'ADJUSTMENT';
  balanceAfter: number;
  timestamp: Date;
}

export interface BetPlacedEvent {
  eventType: 'game.bet.placed';
  playerId: string;
  betId: string;
  gameId: string;
  gameName: string;
  providerId: string;
  betAmount: number;
  currency: string;
  timestamp: Date;
}

export interface GameRoundCompletedEvent {
  eventType: 'game.round.completed';
  playerId: string;
  roundId: string;
  gameId: string;
  gameName: string;
  providerId: string;
  betAmount: number;
  winAmount: number;
  currency: string;
  timestamp: Date;
}
