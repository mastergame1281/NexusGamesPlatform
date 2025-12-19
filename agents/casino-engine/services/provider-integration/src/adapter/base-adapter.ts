import { HttpService } from '@nestjs/axios';
import { CircuitBreaker } from '@casino-engine/common';
import { firstValueFrom } from 'rxjs';

export interface AdapterConfig {
  apiEndpoint: string;
  apiKey: string;
  timeout?: number;
  circuitBreaker?: {
    failureThreshold: number;
    successThreshold: number;
    timeout: number;
    resetTimeout: number;
  };
}

export abstract class BaseProviderAdapter {
  protected circuitBreaker: CircuitBreaker;

  constructor(
    protected config: AdapterConfig,
    protected httpService: HttpService
  ) {
    this.circuitBreaker = new CircuitBreaker(
      config.circuitBreaker || {
        failureThreshold: 5,
        successThreshold: 2,
        timeout: 10000,
        resetTimeout: 60000
      }
    );
  }

  abstract authenticate(): Promise<boolean>;
  abstract getGames(): Promise<any[]>;
  abstract launchGame(params: LaunchGameParams): Promise<LaunchGameResponse>;
  abstract getBalance(playerId: string): Promise<number>;
  abstract placeBet(transaction: BetTransaction): Promise<TransactionResponse>;
  abstract settleBet(transaction: WinTransaction): Promise<TransactionResponse>;
  abstract refundBet(transactionId: string): Promise<TransactionResponse>;

  /**
   * Get round history for reconciliation
   * Optional - not all providers support this
   */
  async getRoundHistory?(startDate: Date, endDate: Date): Promise<ProviderRound[]>;

  protected async request<T>(
    method: string,
    url: string,
    data?: any,
    headers?: any
  ): Promise<T> {
    return this.circuitBreaker.execute(
      async () => {
        const response = await firstValueFrom(
          this.httpService.request({
            method,
            url: `${this.config.apiEndpoint}${url}`,
            data,
            headers: {
              ...headers,
              'Authorization': `Bearer ${this.config.apiKey}`,
              'Content-Type': 'application/json'
            },
            timeout: this.config.timeout || 10000
          })
        );
        return response.data;
      },
      async () => {
        throw new Error(`Circuit breaker OPEN for ${this.constructor.name}`);
      }
    );
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.authenticate();
      return true;
    } catch {
      return false;
    }
  }

  getCircuitState(): string {
    return this.circuitBreaker.getState();
  }
}

export interface LaunchGameParams {
  gameId: string;
  playerId: string;
  operatorId: string;
  currency: string;
  isDemo: boolean;
  returnUrl?: string;
  language?: string;
}

export interface LaunchGameResponse {
  launchUrl: string;
  sessionToken: string;
}

export interface BetTransaction {
  transactionId: string;
  playerId: string;
  gameId: string;
  roundId?: string;
  amount: number;
  currency: string;
}

export interface WinTransaction {
  transactionId: string;
  playerId: string;
  gameId: string;
  roundId?: string;
  amount: number;
  currency: string;
  betTransactionId?: string;
}

export interface TransactionResponse {
  success: boolean;
  balance: number;
  transactionId: string;
  error?: string;
}

export interface ProviderRound {
  roundId: string;
  playerId: string;
  gameId: string;
  totalBet: number;
  totalWin: number;
  currency: string;
  status: string;
  timestamp: Date;
}
