export enum GameEventType {
  BET_PLACED = 'BET_PLACED',
  BET_SETTLED = 'BET_SETTLED',
  SPIN_STARTED = 'SPIN_STARTED',
  SPIN_COMPLETED = 'SPIN_COMPLETED',
  BONUS_TRIGGERED = 'BONUS_TRIGGERED',
  JACKPOT_WON = 'JACKPOT_WON',
  GAME_LAUNCHED = 'GAME_LAUNCHED',
  GAME_CLOSED = 'GAME_CLOSED',
  FREE_SPIN_AWARDED = 'FREE_SPIN_AWARDED',
}

export interface GameEvent {
  eventId: string;
  eventType: GameEventType;
  timestamp: number;
  playerId: string;
  sessionId: string;
  gameId: string;
  partnerId: string;
  currency: string;
  betAmount?: number;
  winAmount?: number;
  balance: number;
  metadata: Record<string, string>;
  version: string;
}

export enum TransactionType {
  DEPOSIT = 'DEPOSIT',
  WITHDRAWAL = 'WITHDRAWAL',
  BET = 'BET',
  WIN = 'WIN',
  REFUND = 'REFUND',
  ADJUSTMENT = 'ADJUSTMENT',
  BONUS_CREDIT = 'BONUS_CREDIT',
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REVERSED = 'REVERSED',
}

export interface TransactionEvent {
  transactionId: string;
  transactionType: TransactionType;
  timestamp: number;
  playerId: string;
  partnerId: string;
  currency: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  status: TransactionStatus;
  referenceId?: string;
  metadata: Record<string, string>;
}

export enum SessionEventType {
  SESSION_STARTED = 'SESSION_STARTED',
  SESSION_ENDED = 'SESSION_ENDED',
  SESSION_TIMEOUT = 'SESSION_TIMEOUT',
}

export enum DeviceType {
  DESKTOP = 'DESKTOP',
  MOBILE = 'MOBILE',
  TABLET = 'TABLET',
  UNKNOWN = 'UNKNOWN',
}

export interface PlayerSessionEvent {
  sessionId: string;
  eventType: SessionEventType;
  timestamp: number;
  playerId: string;
  partnerId: string;
  ipAddress: string;
  userAgent: string;
  country?: string;
  deviceType: DeviceType;
  duration?: number;
  totalBets?: number;
  totalWins?: number;
}

export enum AggregationType {
  SUM = 'SUM',
  AVG = 'AVG',
  MIN = 'MIN',
  MAX = 'MAX',
  COUNT = 'COUNT',
  PERCENTILE = 'PERCENTILE',
}

export enum WindowType {
  TUMBLING = 'TUMBLING',
  SLIDING = 'SLIDING',
  SESSION = 'SESSION',
}

export interface MetricEvent {
  metricId: string;
  metricName: string;
  timestamp: number;
  value: number;
  aggregationType: AggregationType;
  windowType: WindowType;
  windowSizeMs: number;
  dimensions: Record<string, string>;
  tags: string[];
}
