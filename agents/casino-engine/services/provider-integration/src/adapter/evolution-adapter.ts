import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class EvolutionAdapter extends BaseProviderAdapter {
  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    // Evolution uses token-based auth per request
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/games');

    return response.data.map((game: any) => ({
      externalId: game.id,
      name: game.name,
      type: 'live',
      features: game.features || [],
      isMobile: true,
      metadata: {
        tableId: game.tableId,
        limits: game.limits,
        language: game.language
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const timestamp = Date.now();
    const signature = this.generateSignature(params.playerId, timestamp);

    const response = await this.request<any>('POST', '/session/create', {
      player: {
        id: params.playerId,
        currency: params.currency,
        country: 'US',
        language: params.language || 'en'
      },
      config: {
        game: {
          table: {
            id: params.gameId
          }
        },
        urls: {
          cashier: params.returnUrl,
          lobby: params.returnUrl
        },
        brand: {
          id: params.operatorId
        }
      },
      timestamp,
      signature
    });

    return {
      launchUrl: response.entry,
      sessionToken: response.token
    };
  }

  async getBalance(playerId: string): Promise<number> {
    // Evolution uses callbacks for balance, implemented in wallet module
    return 0;
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    // Seamless wallet integration - handled via callbacks
    return {
      success: true,
      balance: 0,
      transactionId: transaction.transactionId
    };
  }

  async settleBet(transaction: WinTransaction): Promise<TransactionResponse> {
    // Seamless wallet integration - handled via callbacks
    return {
      success: true,
      balance: 0,
      transactionId: transaction.transactionId
    };
  }

  async refundBet(transactionId: string): Promise<TransactionResponse> {
    return {
      success: true,
      balance: 0,
      transactionId
    };
  }

  private generateSignature(playerId: string, timestamp: number): string {
    const data = `${playerId}:${timestamp}:${this.config.apiKey}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }
}
