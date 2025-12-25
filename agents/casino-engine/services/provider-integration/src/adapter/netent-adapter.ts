import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class NetEntAdapter extends BaseProviderAdapter {
  private sessionToken: string;

  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    const timestamp = Date.now();
    const signature = this.generateAuthSignature(timestamp);

    const response = await this.request<any>('POST', '/casino/v1/auth', {
      operatorId: this.config['operatorId'],
      timestamp,
      signature
    });

    this.sessionToken = response.sessionToken;
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/casino/v1/games', null, {
      'X-Session-Token': this.sessionToken
    });

    return response.games.map((game: any) => ({
      externalId: game.id,
      name: game.name,
      type: this.mapGameType(game.category),
      rtp: parseFloat(game.rtp),
      volatility: game.variance?.toLowerCase(),
      features: game.features || [],
      isMobile: game.mobileSupport,
      metadata: {
        lines: game.betLines,
        maxWin: game.maxWin,
        minBet: game.minBet,
        maxBet: game.maxBet
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const timestamp = Date.now();
    const signature = this.generateLaunchSignature(params.playerId, params.gameId, timestamp);

    const response = await this.request<any>('POST', '/casino/v1/launch', {
      gameId: params.gameId,
      playerId: params.playerId,
      currency: params.currency,
      language: params.language || 'en',
      mode: params.isDemo ? 'fun' : 'real',
      device: 'desktop',
      returnUrl: params.returnUrl,
      timestamp,
      signature
    }, {
      'X-Session-Token': this.sessionToken
    });

    return {
      launchUrl: response.gameUrl,
      sessionToken: response.playerSessionToken
    };
  }

  async getBalance(playerId: string): Promise<number> {
    const response = await this.request<any>('GET', `/casino/v1/player/${playerId}/balance`, null, {
      'X-Session-Token': this.sessionToken
    });

    return parseFloat(response.balance);
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/casino/v1/bet', {
        playerId: transaction.playerId,
        gameId: transaction.gameId,
        roundId: transaction.roundId,
        betAmount: transaction.amount,
        currency: transaction.currency,
        transactionId: transaction.transactionId,
        timestamp: Date.now()
      }, {
        'X-Session-Token': this.sessionToken
      });

      return {
        success: true,
        balance: parseFloat(response.balance),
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
      const response = await this.request<any>('POST', '/casino/v1/win', {
        playerId: transaction.playerId,
        gameId: transaction.gameId,
        roundId: transaction.roundId,
        winAmount: transaction.amount,
        currency: transaction.currency,
        transactionId: transaction.transactionId,
        betTransactionId: transaction.betTransactionId,
        timestamp: Date.now()
      }, {
        'X-Session-Token': this.sessionToken
      });

      return {
        success: true,
        balance: parseFloat(response.balance),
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
    const response = await this.request<any>('POST', '/casino/v1/refund', {
      transactionId,
      timestamp: Date.now()
    }, {
      'X-Session-Token': this.sessionToken
    });

    return {
      success: true,
      balance: parseFloat(response.balance),
      transactionId: response.transactionId
    };
  }

  private generateAuthSignature(timestamp: number): string {
    const data = `${this.config['operatorId']}:${timestamp}:${this.config.apiKey}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private generateLaunchSignature(playerId: string, gameId: string, timestamp: number): string {
    const data = `${playerId}:${gameId}:${timestamp}:${this.config.apiKey}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  private mapGameType(category: string): string {
    const mapping: Record<string, string> = {
      'slot': 'slot',
      'table': 'table',
      'video-poker': 'video_poker',
      'other': 'other'
    };
    return mapping[category] || 'slot';
  }
}
