import { BetAction } from '../entities/bet.entity';
import { GameType } from '../entities/game-round.entity';

/**
 * Normalized bet data from any provider
 */
export interface NormalizedBetData {
  // Player identification
  playerId: string;
  walletId: string;

  // Provider identification
  provider: string;
  aggregator: string;

  // Transaction identification
  externalBetId: string;
  externalRoundId: string;
  externalWagerCode?: string;

  // Bet details
  action: BetAction;
  amount: number;
  currency: string;

  // Game details
  gameCode: string;
  gameName?: string;
  gameType: GameType;
  productCode?: number;

  // Wager details
  wagerStatus?: string;
  wagerType?: string;
  channelCode?: string;

  // Round context
  isFreeRound?: boolean;
  bonusId?: string;

  // Additional data
  betAmount?: number;
  validBetAmount?: number;
  prizeAmount?: number;
  tipAmount?: number;

  // Session/device info
  deviceType?: string;
  ipAddress?: string;
  sessionId?: string;

  // Raw provider data
  providerData?: Record<string, any>;
  metadata?: Record<string, any>;
}

/**
 * Provider-specific callback data (raw format from provider)
 */
export interface ProviderCallbackData {
  rawPayload: any;
  provider: string;
  callbackType: 'balance' | 'withdraw' | 'deposit' | 'pushbetdata' | 'rollback';
}

/**
 * Abstract adapter interface for betting providers
 * Each provider (GSC, Evolution, Pragmatic, etc.) implements this interface
 */
export abstract class BettingProviderAdapter {
  abstract readonly providerCode: string;
  abstract readonly aggregatorCode: string;

  /**
   * Normalize provider-specific withdraw (debit) data to unified format
   */
  abstract normalizeWithdraw(callbackData: any, playerId: string, walletId: string): NormalizedBetData;

  /**
   * Normalize provider-specific deposit (credit) data to unified format
   */
  abstract normalizeDeposit(callbackData: any, playerId: string, walletId: string): NormalizedBetData;

  /**
   * Normalize provider-specific rollback data to unified format
   */
  abstract normalizeRollback(callbackData: any, playerId: string, walletId: string): NormalizedBetData;

  /**
   * Map provider action to unified BetAction
   */
  abstract mapActionToBetAction(providerAction: string): BetAction;

  /**
   * Map provider game type to unified GameType
   */
  abstract mapGameType(providerGameType: string): GameType;

  /**
   * Validate callback signature/auth (provider-specific)
   */
  abstract validateCallback(callbackData: any, signature: string): boolean;

  /**
   * Get currency conversion rate if provider uses different currency format
   * Returns multiplier (e.g., 100 if provider uses cents)
   */
  abstract getCurrencyMultiplier(currency: string): number;

  /**
   * Convert amount from provider format to internal format
   */
  convertFromProviderAmount(amount: number, currency: string): number {
    return amount / this.getCurrencyMultiplier(currency);
  }

  /**
   * Convert amount from internal format to provider format
   */
  convertToProviderAmount(amount: number, currency: string): number {
    return amount * this.getCurrencyMultiplier(currency);
  }
}

/**
 * GSC Provider Adapter Implementation
 */
export class GscBettingAdapter extends BettingProviderAdapter {
  readonly providerCode = 'GSC';
  readonly aggregatorCode = 'GSC';

  normalizeWithdraw(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.id,
      externalRoundId: tx.round_id || tx.wager_code,
      externalWagerCode: tx.wager_code,
      action: this.mapActionToBetAction(tx.action),
      amount: Math.abs(tx.amount), // GSC sends negative for withdrawals
      currency: tx.currency,
      gameCode: tx.game_code,
      gameType: this.mapGameType(tx.game_type || 'SLOT'),
      productCode: tx.product_code,
      wagerStatus: tx.wager_status,
      wagerType: tx.wager_type,
      channelCode: tx.channel_code,
      isFreeRound: tx.wager_type === 'FREEROUND',
      providerData: tx,
    };
  }

  normalizeDeposit(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.id,
      externalRoundId: tx.round_id || tx.wager_code,
      externalWagerCode: tx.wager_code,
      action: this.mapActionToBetAction(tx.action),
      amount: Math.abs(tx.amount),
      currency: tx.currency,
      gameCode: tx.game_code,
      gameType: this.mapGameType(tx.game_type || 'SLOT'),
      productCode: tx.product_code,
      wagerStatus: tx.wager_status,
      wagerType: tx.wager_type,
      channelCode: tx.channel_code,
      isFreeRound: tx.wager_type === 'FREEROUND',
      betAmount: tx.bet_amount,
      validBetAmount: tx.valid_bet_amount,
      prizeAmount: tx.prize_amount,
      tipAmount: tx.tip_amount,
      providerData: tx,
    };
  }

  normalizeRollback(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.id,
      externalRoundId: tx.round_id || tx.wager_code,
      externalWagerCode: tx.wager_code,
      action: BetAction.ROLLBACK,
      amount: Math.abs(tx.amount),
      currency: tx.currency,
      gameCode: tx.game_code,
      gameType: this.mapGameType(tx.game_type || 'SLOT'),
      productCode: tx.product_code,
      wagerStatus: 'ROLLBACK',
      wagerType: tx.wager_type,
      channelCode: tx.channel_code,
      providerData: tx,
    };
  }

  mapActionToBetAction(providerAction: string): BetAction {
    const mapping: Record<string, BetAction> = {
      bet: BetAction.BET,
      settled: BetAction.WIN,
      rollback: BetAction.ROLLBACK,
      tip: BetAction.TIP,
      bonus: BetAction.BONUS,
      jackpot: BetAction.JACKPOT,
      wbet: BetAction.WIN, // Manual payout
      cancel: BetAction.CANCEL,
      void: BetAction.VOID,
      refund: BetAction.REFUND,
    };
    return mapping[providerAction?.toLowerCase()] || BetAction.BET;
  }

  mapGameType(providerGameType: string): GameType {
    const mapping: Record<string, GameType> = {
      SLOT: GameType.SLOT,
      LIVE_CASINO: GameType.LIVE_CASINO,
      SPORT_BOOK: GameType.SPORT_BOOK,
      VIRTUAL_SPORT: GameType.VIRTUAL_SPORT,
      LOTTERY: GameType.LOTTERY,
      QIPAI: GameType.TABLE_GAME,
      P2P: GameType.TABLE_GAME,
      FISHING: GameType.FISHING,
      POKER: GameType.POKER,
      ESPORT: GameType.SPORT_BOOK,
      CRASH: GameType.CRASH,
    };
    return mapping[providerGameType] || GameType.OTHER;
  }

  validateCallback(callbackData: any, signature: string): boolean {
    // GSC signature validation is done in the auth guard
    // This is a placeholder for additional validation if needed
    return true;
  }

  getCurrencyMultiplier(currency: string): number {
    // GSC uses integer amounts (cents/paise)
    // Most currencies: 100 (e.g., 1000 = $10.00)
    // Some currencies like JPY, KRW: 1 (no decimal)
    const noDecimalCurrencies = ['JPY', 'KRW', 'VND', 'IDR'];
    return noDecimalCurrencies.includes(currency) ? 1 : 100;
  }
}

/**
 * Evolution Gaming Adapter (Example for future provider)
 */
export class EvolutionBettingAdapter extends BettingProviderAdapter {
  readonly providerCode = 'EVOLUTION';
  readonly aggregatorCode = 'DIRECT';

  normalizeWithdraw(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.transactionId,
      externalRoundId: tx.gameRoundId,
      action: BetAction.BET,
      amount: tx.amount,
      currency: tx.currency,
      gameCode: tx.gameId,
      gameName: tx.gameName,
      gameType: GameType.LIVE_CASINO,
      providerData: tx,
    };
  }

  normalizeDeposit(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.transactionId,
      externalRoundId: tx.gameRoundId,
      action: BetAction.WIN,
      amount: tx.amount,
      currency: tx.currency,
      gameCode: tx.gameId,
      gameName: tx.gameName,
      gameType: GameType.LIVE_CASINO,
      providerData: tx,
    };
  }

  normalizeRollback(tx: any, playerId: string, walletId: string): NormalizedBetData {
    return {
      playerId,
      walletId,
      provider: this.providerCode,
      aggregator: this.aggregatorCode,
      externalBetId: tx.transactionId,
      externalRoundId: tx.gameRoundId,
      action: BetAction.ROLLBACK,
      amount: tx.amount,
      currency: tx.currency,
      gameCode: tx.gameId,
      gameType: GameType.LIVE_CASINO,
      providerData: tx,
    };
  }

  mapActionToBetAction(providerAction: string): BetAction {
    const mapping: Record<string, BetAction> = {
      debit: BetAction.BET,
      credit: BetAction.WIN,
      rollback: BetAction.ROLLBACK,
      cancel: BetAction.CANCEL,
    };
    return mapping[providerAction?.toLowerCase()] || BetAction.BET;
  }

  mapGameType(providerGameType: string): GameType {
    return GameType.LIVE_CASINO; // Evolution is primarily live casino
  }

  validateCallback(callbackData: any, signature: string): boolean {
    // Evolution-specific signature validation
    return true;
  }

  getCurrencyMultiplier(currency: string): number {
    // Evolution uses decimal amounts
    return 1;
  }
}

/**
 * Adapter Registry - Factory for getting provider-specific adapters
 */
export class BettingAdapterRegistry {
  private static adapters: Map<string, BettingProviderAdapter> = new Map();

  static {
    // Register default adapters
    this.register(new GscBettingAdapter());
    this.register(new EvolutionBettingAdapter());
  }

  static register(adapter: BettingProviderAdapter): void {
    this.adapters.set(adapter.providerCode, adapter);
  }

  static getAdapter(providerCode: string): BettingProviderAdapter | undefined {
    return this.adapters.get(providerCode);
  }

  static getAllProviders(): string[] {
    return Array.from(this.adapters.keys());
  }
}
