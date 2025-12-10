import { HttpService } from '@nestjs/axios';
import { CircuitBreaker } from '@casino-engine/common';
import { firstValueFrom } from 'rxjs';

export interface AggregatorConfig {
  operatorCode: string;
  secretKey: string;
  operatorUrl: string;
  callbackUrl: string;
  environment: 'staging' | 'production';
  defaultCurrency: string;
  supportedCurrencies: string[];
  ipWhitelist: string[];
  timeout?: number;
  circuitBreaker?: {
    failureThreshold: number;
    successThreshold: number;
    timeout: number;
    resetTimeout: number;
  };
}

export interface AggregatorProduct {
  productCode: number;
  productName: string;
  gameCount: number;
  status: string;
}

export interface AggregatorGame {
  gameCode: string;
  gameName: string;
  productCode: number;
  gameType: string;
  status: string;
  supportCurrency: string[];
  allowFreeRound: boolean;
  metadata?: Record<string, any>;
}

export interface AggregatorLaunchParams {
  memberAccount: string;
  password: string;
  nickname: string;
  currency: string;
  gameCode?: string | null;  // Optional for SPORT_BOOK
  productCode: number;
  gameType: string;
  languageCode: string;
  ip: string;
  platform: string;
  operatorLobbyUrl?: string;
}

export interface WagerListParams {
  startTime: number;
  endTime: number;
  page?: number;
  pageSize?: number;
  productCode?: number;
  currency?: string;
  status?: string;
}

export interface WagerListResponse {
  totalCount: number;
  page: number;
  pageSize: number;
  wagers: Wager[];
}

export interface Wager {
  code: string;
  memberAccount: string;
  productCode: number;
  gameCode: string;
  gameType: string;
  currency: string;
  betAmount: number;
  validBetAmount: number;
  prizeAmount: number;
  tipAmount: number;
  status: string;
  betAt: number;
  settledAt?: number;
  roundId?: string;
}

export interface FreeRoundParams {
  memberAccount: string;
  currency: string;
  productCode: number;
  gameType: string;
  startAt: number;
  endAt: number;
  rounds: number;
  gameList: FreeRoundGame[];
  channelCode?: string;
}

export interface FreeRoundGame {
  gameId: string;
  betValues: BetValue[];
}

export interface BetValue {
  betPerLine?: number;  // Bet per line amount (GSC+ API v2.0.5)
  totalBetAmount?: number;  // Total bet amount (mutually exclusive with betPerLine)
  currency: string;  // Currency used in the game
}

export interface FreeRoundBonus {
  bonusCode: string;
  currency: string;
  gameIdList: string[];  // List of unique game identifiers (GSC+ API v2.0.5)
  totalRounds: number;
  usedRounds: number;
  remainingRounds: number;
  expirationDate: string;  // Format: YYYY-MM-DD HH:mm
}

export interface BetScale {
  gameId: string;
  betScaleList: {
    currency: string;
    betPerLineScales?: number[];  // GSC+ API v2.0.5
    totalBetScales?: number[];
  }[];
}

export abstract class BaseAggregatorAdapter {
  protected circuitBreaker: CircuitBreaker;

  constructor(
    protected config: AggregatorConfig,
    protected httpService: HttpService
  ) {
    this.circuitBreaker = new CircuitBreaker(
      config.circuitBreaker || {
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 30000,
        resetTimeout: 60000
      }
    );
  }

  // Authentication
  abstract authenticate(): Promise<boolean>;

  // Product & Game APIs
  abstract getProducts(): Promise<AggregatorProduct[]>;
  abstract getGames(productCode: number): Promise<AggregatorGame[]>;

  // Game Launch
  abstract launchGame(params: AggregatorLaunchParams): Promise<string>;
  abstract launchSuperLobby(params: Omit<AggregatorLaunchParams, 'gameCode' | 'productCode' | 'gameType'>): Promise<string>;

  // Wager APIs
  abstract getWagerList(params: WagerListParams): Promise<WagerListResponse>;
  abstract getWager(wagerCode: string): Promise<Wager>;
  abstract getGameHistory(wagerCode: string): Promise<string>;

  // FreeRound APIs
  abstract createFreeRound(params: FreeRoundParams): Promise<string>;
  abstract cancelFreeRound(
    bonusCode: string,
    currency: string,
    productCode: number,
    channelCode?: string,
    gameType?: string
  ): Promise<void>;
  abstract getPlayerFreeRounds(
    memberAccount: string,
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ): Promise<FreeRoundBonus[]>;
  abstract getGameBetScales(
    gameIds: string[],
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ): Promise<BetScale[]>;

  // Health Check
  abstract healthCheck(): Promise<boolean>;

  protected async request<T>(
    method: string,
    url: string,
    data?: any,
    params?: Record<string, string | number>
  ): Promise<T> {
    return this.circuitBreaker.execute(
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService.request({
              method,
              url: `${this.config.operatorUrl}${url}`,
              data,
              params,
              headers: {
                'Content-Type': 'application/json'
              },
              timeout: this.config.timeout || 30000
            })
          );
          return response.data;
        } catch (error: any) {
          // Handle axios errors - extract response data if available
          if (error.response?.data) {
            return error.response.data as T;
          }
          throw new Error(`Request failed: ${error.message}`);
        }
      },
      async () => {
        throw new Error(`Circuit breaker OPEN for ${this.constructor.name}`);
      }
    );
  }

  getCircuitState(): string {
    return this.circuitBreaker.getState();
  }

  getConfig(): AggregatorConfig {
    return this.config;
  }
}
