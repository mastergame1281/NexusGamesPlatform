import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class PlaynGoAdapter extends BaseProviderAdapter {
  private authToken: string;

  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    const timestamp = Math.floor(Date.now() / 1000);
    const hash = this.generateAuthHash(timestamp);

    const response = await this.request<any>('POST', '/v1/oauth/access_token', {
      grant_type: 'client_credentials',
      client_id: this.config['clientId'],
      client_secret: this.config.apiKey,
      timestamp,
      hash
    });

    this.authToken = response.access_token;
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/v1/games', null, {
      'Authorization': `Bearer ${this.authToken}`
    });

    return response.data.map((game: any) => ({
      externalId: game.game_id,
      name: game.game_name,
      type: game.game_type.toLowerCase(),
      rtp: game.rtp,
      volatility: game.volatility?.toLowerCase(),
      features: game.features || [],
      isMobile: game.mobile_compatible,
      metadata: {
        maxMultiplier: game.max_multiplier,
        paylines: game.paylines,
        theme: game.theme
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const response = await this.request<any>('POST', '/v1/session/init', {
      game_id: params.gameId,
      player_id: params.playerId,
      currency: params.currency,
      language: params.language || 'en',
      mode: params.isDemo ? 'demo' : 'real',
      return_url: params.returnUrl,
      device: 'desktop',
      channel: 'web'
    }, {
      'Authorization': `Bearer ${this.authToken}`
    });

    return {
      launchUrl: response.launch_url,
      sessionToken: response.session_token
    };
  }

  async getBalance(playerId: string): Promise<number> {
    const response = await this.request<any>('GET', `/v1/players/${playerId}/balance`, null, {
      'Authorization': `Bearer ${this.authToken}`
    });

    return parseFloat(response.balance);
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/v1/transactions/bet', {
        player_id: transaction.playerId,
        game_id: transaction.gameId,
        round_id: transaction.roundId,
        amount: transaction.amount,
        currency: transaction.currency,
        transaction_id: transaction.transactionId,
        timestamp: Math.floor(Date.now() / 1000)
      }, {
        'Authorization': `Bearer ${this.authToken}`
      });

      return {
        success: response.status === 'success',
        balance: parseFloat(response.balance),
        transactionId: response.transaction_id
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
      const response = await this.request<any>('POST', '/v1/transactions/win', {
        player_id: transaction.playerId,
        game_id: transaction.gameId,
        round_id: transaction.roundId,
        amount: transaction.amount,
        currency: transaction.currency,
        transaction_id: transaction.transactionId,
        bet_transaction_id: transaction.betTransactionId,
        timestamp: Math.floor(Date.now() / 1000)
      }, {
        'Authorization': `Bearer ${this.authToken}`
      });

      return {
        success: response.status === 'success',
        balance: parseFloat(response.balance),
        transactionId: response.transaction_id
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
    const response = await this.request<any>('POST', '/v1/transactions/refund', {
      transaction_id: transactionId,
      timestamp: Math.floor(Date.now() / 1000)
    }, {
      'Authorization': `Bearer ${this.authToken}`
    });

    return {
      success: response.status === 'success',
      balance: parseFloat(response.balance),
      transactionId: response.transaction_id
    };
  }

  async getRoundHistory(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const response = await this.request<any>('GET', '/v1/reports/rounds', null, {
        'Authorization': `Bearer ${this.authToken}`,
        'X-Start-Date': startDate.toISOString(),
        'X-End-Date': endDate.toISOString()
      });

      return response.rounds.map((round: any) => ({
        roundId: round.round_id,
        playerId: round.player_id,
        gameId: round.game_id,
        totalBet: parseFloat(round.total_bet),
        totalWin: parseFloat(round.total_win),
        currency: round.currency,
        status: round.status,
        timestamp: new Date(round.timestamp * 1000)
      }));
    } catch (error) {
      console.error('Failed to fetch round history from Play\'n GO:', error.message);
      return [];
    }
  }

  private generateAuthHash(timestamp: number): string {
    const data = `${this.config['clientId']}:${timestamp}:${this.config.apiKey}`;
    return crypto.createHash('sha256').update(data).digest('hex');
  }
}
