import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { BaseProviderAdapter, AdapterConfig, LaunchGameParams, LaunchGameResponse, BetTransaction, WinTransaction, TransactionResponse } from './base-adapter';
import * as crypto from 'crypto';

@Injectable()
export class RedTigerAdapter extends BaseProviderAdapter {
  private accessToken: string;

  constructor(httpService: HttpService, config: AdapterConfig) {
    super(config, httpService);
  }

  async authenticate(): Promise<boolean> {
    const timestamp = Date.now();
    const signature = this.createAuthSignature(timestamp);

    const response = await this.request<any>('POST', '/auth/token', {
      operator_id: this.config['operatorId'],
      api_key: this.config.apiKey,
      timestamp,
      signature
    });

    this.accessToken = response.access_token;
    return true;
  }

  async getGames(): Promise<any[]> {
    const response = await this.request<any>('GET', '/games/catalog', null, {
      'X-Access-Token': this.accessToken
    });

    return response.games.map((game: any) => ({
      externalId: game.game_key,
      name: game.title,
      type: game.category.toLowerCase(),
      rtp: parseFloat(game.rtp_percentage),
      volatility: game.volatility_level?.toLowerCase(),
      features: game.game_features || [],
      isMobile: game.mobile_enabled,
      metadata: {
        releaseDate: game.release_date,
        maxWinMultiplier: game.max_win,
        betRange: {
          min: game.min_stake,
          max: game.max_stake
        }
      }
    }));
  }

  async launchGame(params: LaunchGameParams): Promise<LaunchGameResponse> {
    const response = await this.request<any>('POST', '/game/launch', {
      game_key: params.gameId,
      player_identifier: params.playerId,
      currency: params.currency,
      locale: params.language || 'en-US',
      play_mode: params.isDemo ? 'fun' : 'real',
      lobby_url: params.returnUrl,
      device_type: 'desktop',
      integration_type: 'seamless'
    }, {
      'X-Access-Token': this.accessToken
    });

    return {
      launchUrl: response.game_url,
      sessionToken: response.session_id
    };
  }

  async getBalance(playerId: string): Promise<number> {
    // Red Tiger uses seamless wallet - balance handled via callbacks
    return 0;
  }

  async placeBet(transaction: BetTransaction): Promise<TransactionResponse> {
    try {
      const response = await this.request<any>('POST', '/wallet/debit', {
        player_identifier: transaction.playerId,
        game_key: transaction.gameId,
        round_identifier: transaction.roundId,
        amount: {
          value: transaction.amount,
          currency: transaction.currency
        },
        transaction_identifier: transaction.transactionId,
        transaction_type: 'stake',
        timestamp: new Date().toISOString()
      }, {
        'X-Access-Token': this.accessToken
      });

      return {
        success: response.success,
        balance: parseFloat(response.balance),
        transactionId: response.transaction_identifier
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
      const response = await this.request<any>('POST', '/wallet/credit', {
        player_identifier: transaction.playerId,
        game_key: transaction.gameId,
        round_identifier: transaction.roundId,
        amount: {
          value: transaction.amount,
          currency: transaction.currency
        },
        transaction_identifier: transaction.transactionId,
        reference_transaction: transaction.betTransactionId,
        transaction_type: 'payout',
        timestamp: new Date().toISOString()
      }, {
        'X-Access-Token': this.accessToken
      });

      return {
        success: response.success,
        balance: parseFloat(response.balance),
        transactionId: response.transaction_identifier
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
    const response = await this.request<any>('POST', '/wallet/refund', {
      original_transaction: transactionId,
      timestamp: new Date().toISOString()
    }, {
      'X-Access-Token': this.accessToken
    });

    return {
      success: response.success,
      balance: parseFloat(response.balance),
      transactionId: response.transaction_identifier
    };
  }

  async getRoundHistory(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      const response = await this.request<any>('POST', '/reports/game-rounds', {
        from_date: startDate.toISOString(),
        to_date: endDate.toISOString()
      }, {
        'X-Access-Token': this.accessToken
      });

      return response.rounds.map((round: any) => ({
        roundId: round.round_identifier,
        playerId: round.player_identifier,
        gameId: round.game_key,
        totalBet: parseFloat(round.stake),
        totalWin: parseFloat(round.payout),
        currency: round.currency,
        status: round.round_status,
        timestamp: new Date(round.completed_at)
      }));
    } catch (error) {
      console.error('Failed to fetch round history from Red Tiger:', error.message);
      return [];
    }
  }

  private createAuthSignature(timestamp: number): string {
    const message = `${this.config['operatorId']}${timestamp}${this.config.apiKey}`;
    return crypto.createHmac('sha256', this.config.apiKey).update(message).digest('hex');
  }
}
