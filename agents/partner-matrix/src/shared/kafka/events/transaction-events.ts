export interface WalletCreditedEvent {
  eventType: 'wallet.credited';
  tenantId: string;  // Required for multi-tenant isolation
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
  tenantId: string;  // Required for multi-tenant isolation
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
  tenantId: string;  // Required for multi-tenant isolation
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
  tenantId: string;  // Required for multi-tenant isolation
  playerId: string;
  roundId: string;
  gameId: string;
  gameName: string;
  providerId: string;
  betAmount?: number;
  winAmount?: number;
  currency: string;
  timestamp: Date;
  // Authoritative fields from gammatrix-core (preferred over casino-engine fields)
  totalBetAmount?: number;
  totalWinAmount?: number;
  netResult?: number;   // net result from player perspective (win - bet); negate for GGR
  validBetAmount?: number;
}

export interface BonusClaimedEvent {
  eventType?: 'bonus.bonus.claimed';
  tenantId?: string;
  playerId: string;
  bonusId: string;
  playerBonusId: string;
  amount: number;
  timestamp?: Date;
}
