import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class MicrogamingAdapter extends BaseProviderAdapter {
  private operatorToken: string;

  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    const timestamp = new Date().toISOString();
    const signature = this.createSignature('POST', '/api/v2/authenticate', timestamp);

    const response = await this.request<any>('POST', '/api/v2/authenticate', {
      operatorId: this.config['operatorId'],
      timestamp
    }, {
      'X-Signature': signature
    });

    this.operatorToken = response.token;
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/api/v2/games', null, {
      'Authorization': `Bearer ${this.operatorToken}`
    });

    return response.items.map((game: any) => ({
      externalId: game.gameCode,
      name: game.gameName,
      type: this.normalizeGameType(game.gameType),
      rtp: game.rtp ? parseFloat(game.rtp) : undefined,
      volatility: game.volatility?.toLowerCase(),
      features: game.gameFeatures || [],
      isMobile: game.supportedPlatforms?.includes('mobile'),
      metadata: {
        jackpot: game.hasJackpot,
        freeSpins: game.hasFreeSpins,
        bonus: game.hasBonusRound
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const response = await this.request<any>('POST', '/api/v2/session/create', {
      gameCode: params.gameId,
      playerId: params.playerId,
      currency: params.currency,
      language: params.language || 'en',
      playMode: params.isDemo ? 'fun' : 'real',
      returnUrl: params.returnUrl,
      platform: 'web'
    }, {
      'Authorization': `Bearer ${this.operatorToken}`
    });

    return {
      launchUrl: response.sessionUrl,
      sessionToken: response.sessionId
    };
  }

  async getBalance(playerId: string): Promise<number> {
    const response = await this.request<any>('GET', `/api/v2/player/${playerId}/balance`, null, {
      'Authorization': `Bearer ${this.operatorToken}`
    });

    return parseFloat(response.balance.amount);
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/api/v2/transaction/debit', {
        playerId: transaction.playerId,
        gameCode: transaction.gameId,
        roundId: transaction.roundId,
        amount: {
          value: transaction.amount,
          currency: transaction.currency
        },
        transactionId: transaction.transactionId,
        transactionType: 'BET',
        timestamp: new Date().toISOString()
      }, {
        'Authorization': `Bearer ${this.operatorToken}`
      });

      return {
        success: true,
        balance: parseFloat(response.balance.amount),
        transactionId: response.transactionId
      };
    } catch (error) {
      return {
        success: false,
        balance: 0,
        transactionId: transaction.transactionId,
        error: error.message
      };
    }
  }

  async settleBet(transaction: WinTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/api/v2/transaction/credit', {
        playerId: transaction.playerId,
        gameCode: transaction.gameId,
        roundId: transaction.roundId,
        amount: {
          value: transaction.amount,
          currency: transaction.currency
        },
        transactionId: transaction.transactionId,
        referenceTransactionId: transaction.betTransactionId,
        transactionType: 'WIN',
        timestamp: new Date().toISOString()
      }, {
        'Authorization': `Bearer ${this.operatorToken}`
      });

      return {
        success: true,
        balance: parseFloat(response.balance.amount),
        transactionId: response.transactionId
      };
    } catch (error) {
      return {
        success: false,
        balance: 0,
        transactionId: transaction.transactionId,
        error: error.message
      };
    }
  }

  async refundBet(transactionId: string): Promise<TransactionResponse> {
    const response = await this.request<any>('POST', '/api/v2/transaction/refund', {
      originalTransactionId: transactionId,
      timestamp: new Date().toISOString()
    }, {
      'Authorization': `Bearer ${this.operatorToken}`
    });

    return {
      success: true,
      balance: parseFloat(response.balance.amount),
      transactionId: response.transactionId
    };
  }

  private createSignature(method: string, path: string, timestamp: string): string {
    const message = `${method}\n${path}\n${timestamp}\n${this.config.apiKey}`;
    return crypto.createHmac('sha256', this.config.apiKey).update(message).digest('hex');
  }

  private normalizeGameType(gameType: string): string {
    const mapping: Record<string, string> = {
      'slots': 'slot',
      'table-games': 'table',
      'video-poker': 'video_poker',
      'progressive': 'slot'
    };
    return mapping[gameType?.toLowerCase()] || 'slot';
  }
}
