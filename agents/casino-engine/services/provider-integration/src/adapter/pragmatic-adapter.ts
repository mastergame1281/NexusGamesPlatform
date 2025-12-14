import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class PragmaticAdapter extends BaseProviderAdapter {
  private authToken: string;

  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    const hash = crypto
      .createHash('md5')
      .update(`${this.config.apiKey}`)
      .digest('hex');

    const response = await this.request<any>('POST', '/authenticate', {
      secureLogin: this.config.apiKey,
      hash
    });

    this.authToken = response.token;
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/games/list', null, {
      'X-Auth-Token': this.authToken
    });

    return response.games.map((game: any) => ({
      externalId: game.gameID,
      name: game.gameName,
      type: this.mapGameType(game.typeDescription),
      rtp: parseFloat(game.rtp),
      volatility: game.volatility?.toLowerCase(),
      features: game.features || [],
      isMobile: game.platform?.includes('MOBILE'),
      metadata: {
        lines: game.lines,
        reels: game.reels,
        denomination: game.denomination
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const response = await this.request<any>('POST', '/game/launch', {
      gameSymbol: params.gameId,
      technology: 'H5',
      platform: 'WEB',
      playerID: params.playerId,
      currency: params.currency,
      lobbyURL: params.returnUrl,
      cashierURL: params.returnUrl,
      mode: params.isDemo ? 'DEMO' : 'REAL',
      lang: params.language || 'en'
    }, {
      'X-Auth-Token': this.authToken
    });

    return {
      launchUrl: response.gameURL,
      sessionToken: response.sessionToken
    };
  }

  async getBalance(playerId: string): Promise<number> {
    const response = await this.request<any>('POST', '/balance', {
      playerID: playerId
    }, {
      'X-Auth-Token': this.authToken
    });

    return parseFloat(response.balance);
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/bet', {
        playerID: transaction.playerId,
        gameID: transaction.gameId,
        roundID: transaction.roundId,
        amount: transaction.amount,
        currency: transaction.currency,
        transactionID: transaction.transactionId,
        timestamp: Date.now()
      }, {
        'X-Auth-Token': this.authToken
      });

      return {
        success: true,
        balance: parseFloat(response.balance),
        transactionId: response.transactionID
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
      const response = await this.request<any>('POST', '/result', {
        playerID: transaction.playerId,
        gameID: transaction.gameId,
        roundID: transaction.roundId,
        amount: transaction.amount,
        currency: transaction.currency,
        transactionID: transaction.transactionId,
        refTransactionID: transaction.betTransactionId,
        timestamp: Date.now()
      }, {
        'X-Auth-Token': this.authToken
      });

      return {
        success: true,
        balance: parseFloat(response.balance),
        transactionId: response.transactionID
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
    const response = await this.request<any>('POST', '/refund', {
      transactionID: transactionId,
      timestamp: Date.now()
    }, {
      'X-Auth-Token': this.authToken
    });

    return {
      success: true,
      balance: parseFloat(response.balance),
      transactionId: response.transactionID
    };
  }

  async getRoundHistory(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const response = await this.request<any>('POST', '/reports/round-history', {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString()
      }, {
        'X-Auth-Token': this.authToken
      });

      if (!response?.rounds) {
        return [];
      }

      return response.rounds.map((round: any) => ({
        roundId: round.roundID,
        playerId: round.playerID,
        gameId: round.gameID,
        totalBet: parseFloat(round.betAmount || '0'),
        totalWin: parseFloat(round.winAmount || '0'),
        currency: round.currency,
        status: round.status,
        timestamp: new Date(round.timestamp)
      }));
    } catch (error) {
      console.error('Failed to fetch round history from Pragmatic:', error.message);
      return [];
    }
  }

  private mapGameType(typeDescription: string): string {
    const mapping: Record<string, string> = {
      'Video Slots': 'slot',
      'Classic Slots': 'slot',
      'Table Games': 'table',
      'Live Casino': 'live',
      'Video Poker': 'video_poker'
    };
    return mapping[typeDescription] || 'slot';
  }
}
