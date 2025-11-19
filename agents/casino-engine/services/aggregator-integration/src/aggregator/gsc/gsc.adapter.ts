import { HttpService } from '@nestjs/axios';
import { Logger } from '@nestjs/common';
import {
  BaseAggregatorAdapter,
  AggregatorConfig,
  AggregatorProduct,
  AggregatorGame,
  AggregatorLaunchParams,
  WagerListParams,
  WagerListResponse,
  Wager,
  FreeRoundParams,
  FreeRoundBonus,
  BetScale
} from '../base-aggregator.adapter';
import { GscSignatureUtil } from './gsc-signature.util';
import { GSC_API_PATHS, GSC_ACTIONS, GscConfig } from './gsc.config';
import {
  GscLaunchGameRequest,
  GscLaunchGameResponse,
  GscWagerListRequest,
  GscWagerListResponse,
  GscGetWagerRequest,
  GscGetWagerResponse,
  GscGameListRequest,
  GscGameListResponse,
  GscGameHistoryRequest,
  GscGameHistoryResponse,
  GscProductListRequest,
  GscProductListResponse,
  GscSuperLobbyRequest,
  GscSuperLobbyResponse,
  GscCreateFreeRoundRequest,
  GscCreateFreeRoundResponse,
  GscCancelFreeRoundRequest,
  GscCancelFreeRoundResponse,
  GscPlayerFreeRoundsRequest,
  GscPlayerFreeRoundsResponse,
  GscBetScalesRequest,
  GscBetScalesResponse,
  GscWager,
  GscErrorCode
} from './gsc.types';

export class GscAdapter extends BaseAggregatorAdapter {
  private readonly logger = new Logger(GscAdapter.name);

  constructor(httpService: HttpService, config: AggregatorConfig) {
    super(config, httpService);
  }

  /**
   * Generate signature for GSC API requests
   */
  private generateSignature(action: string, requestTime: number): string {
    return GscSignatureUtil.generateSignature(
      this.config.operatorCode,
      this.config.secretKey,
      action,
      requestTime
    );
  }

  /**
   * Build base request with common fields
   */
  private buildRequest(action: string): { operator_code: string; request_time: number; sign: string } {
    const requestTime = GscSignatureUtil.getCurrentTimestamp();
    return {
      operator_code: this.config.operatorCode,
      request_time: requestTime,
      sign: this.generateSignature(action, requestTime)
    };
  }

  /**
   * Authenticate with GSC (health check)
   */
  async authenticate(): Promise<boolean> {
    try {
      const products = await this.getProducts();
      return products.length > 0;
    } catch (error) {
      this.logger.error('GSC authentication failed', error);
      return false;
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    return this.authenticate();
  }

  /**
   * Get available products (3.6)
   */
  async getProducts(): Promise<AggregatorProduct[]> {
    const request: GscProductListRequest = {
      ...this.buildRequest(GSC_ACTIONS.PRODUCT_LIST),
      page: 1,
      page_size: 500
    };

    const response = await this.request<GscProductListResponse>(
      'POST',
      GSC_API_PATHS.PRODUCT_LIST,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get products: ${response.message}`);
    }

    return response.data.product_list.map(p => ({
      productCode: p.product_code,
      productName: p.product_name,
      gameCount: p.game_count,
      status: p.status
    }));
  }

  /**
   * Get games for a product (3.4)
   */
  async getGames(productCode: number): Promise<AggregatorGame[]> {
    const allGames: AggregatorGame[] = [];
    let page = 1;
    const pageSize = 500;
    let hasMore = true;

    while (hasMore) {
      const request: GscGameListRequest = {
        ...this.buildRequest(GSC_ACTIONS.GAME_LIST),
        product_code: productCode,
        page,
        page_size: pageSize
      };

      const response = await this.request<GscGameListResponse>(
        'POST',
        GSC_API_PATHS.GAME_LIST,
        request
      );

      if (response.code !== GscErrorCode.SUCCESS || !response.data) {
        throw new Error(`Failed to get games: ${response.message}`);
      }

      const games = response.data.game_list.map(g => ({
        gameCode: g.game_code,
        gameName: g.game_name,
        productCode: g.product_code,
        gameType: g.game_type,
        status: g.status,
        supportCurrency: g.support_currency,
        allowFreeRound: g.allow_free_round,
        metadata: {
          langName: g.lang_name,
          langIcon: g.lang_icon
        }
      }));

      allGames.push(...games);

      hasMore = allGames.length < response.data.total_count;
      page++;
    }

    return allGames;
  }

  /**
   * Launch a game (3.1)
   */
  async launchGame(params: AggregatorLaunchParams): Promise<string> {
    const request: GscLaunchGameRequest = {
      ...this.buildRequest(GSC_ACTIONS.LAUNCH_GAME),
      member_account: params.memberAccount,
      password: params.password,
      nickname: params.nickname,
      currency: params.currency,
      game_code: params.gameCode,
      product_code: params.productCode,
      game_type: params.gameType,
      language_code: params.languageCode,
      ip: params.ip,
      platform: params.platform,
      operator_lobby_url: params.operatorLobbyUrl
    };

    const response = await this.request<GscLaunchGameResponse>(
      'POST',
      GSC_API_PATHS.LAUNCH_GAME,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to launch game: ${response.message}`);
    }

    return response.data.launch_url;
  }

  /**
   * Launch super lobby (3.7)
   */
  async launchSuperLobby(
    params: Omit<AggregatorLaunchParams, 'gameCode' | 'productCode' | 'gameType'>
  ): Promise<string> {
    const request: GscSuperLobbyRequest = {
      ...this.buildRequest(GSC_ACTIONS.SUPER_LOBBY),
      member_account: params.memberAccount,
      password: params.password,
      nickname: params.nickname,
      currency: params.currency,
      language_code: params.languageCode,
      ip: params.ip,
      platform: params.platform,
      operator_lobby_url: params.operatorLobbyUrl
    };

    const response = await this.request<GscSuperLobbyResponse>(
      'POST',
      GSC_API_PATHS.SUPER_LOBBY,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to launch super lobby: ${response.message}`);
    }

    return response.data.launch_url;
  }

  /**
   * Get wager list (3.2)
   */
  async getWagerList(params: WagerListParams): Promise<WagerListResponse> {
    const request: GscWagerListRequest = {
      ...this.buildRequest(GSC_ACTIONS.WAGER_LIST),
      start_time: params.startTime,
      end_time: params.endTime,
      page: params.page || 1,
      page_size: params.pageSize || 100,
      product_code: params.productCode,
      currency: params.currency,
      status: params.status
    };

    const response = await this.request<GscWagerListResponse>(
      'POST',
      GSC_API_PATHS.WAGER_LIST,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get wager list: ${response.message}`);
    }

    return {
      totalCount: response.data.total_count,
      page: response.data.page,
      pageSize: response.data.page_size,
      wagers: response.data.wager_list.map(w => this.mapWager(w))
    };
  }

  /**
   * Get single wager (3.3)
   */
  async getWager(wagerCode: string): Promise<Wager> {
    const request: GscGetWagerRequest = {
      ...this.buildRequest(GSC_ACTIONS.GET_WAGER),
      wager_code: wagerCode
    };

    const response = await this.request<GscGetWagerResponse>(
      'POST',
      GSC_API_PATHS.GET_WAGER,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get wager: ${response.message}`);
    }

    return this.mapWager(response.data);
  }

  /**
   * Get game history URL (3.5)
   */
  async getGameHistory(wagerCode: string): Promise<string> {
    const request: GscGameHistoryRequest = {
      ...this.buildRequest(GSC_ACTIONS.GAME_HISTORY),
      wager_code: wagerCode
    };

    const response = await this.request<GscGameHistoryResponse>(
      'POST',
      GSC_API_PATHS.GAME_HISTORY,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get game history: ${response.message}`);
    }

    return response.data.game_history_url;
  }

  /**
   * Create free round (3.8)
   */
  async createFreeRound(params: FreeRoundParams): Promise<string> {
    const request: GscCreateFreeRoundRequest = {
      ...this.buildRequest(GSC_ACTIONS.CREATE_FREE_ROUND),
      member_account: params.memberAccount,
      currency: params.currency,
      product_code: params.productCode,
      game_type: params.gameType,
      start_at: params.startAt,
      end_at: params.endAt,
      rounds: params.rounds,
      game_list: params.gameList.map(g => ({
        game_id: g.gameId,
        bet_values: g.betValues.map(b => ({
          coin_value: b.coinValue,
          bet_level: b.betLevel
        }))
      })),
      channel_code: params.channelCode
    };

    const response = await this.request<GscCreateFreeRoundResponse>(
      'POST',
      GSC_API_PATHS.CREATE_FREE_ROUND,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to create free round: ${response.message}`);
    }

    return response.data.bonus_code;
  }

  /**
   * Cancel free round (3.9)
   */
  async cancelFreeRound(bonusCode: string): Promise<void> {
    const request: GscCancelFreeRoundRequest = {
      ...this.buildRequest(GSC_ACTIONS.CANCEL_FREE_ROUND),
      bonus_code: bonusCode
    };

    const response = await this.request<GscCancelFreeRoundResponse>(
      'POST',
      GSC_API_PATHS.CANCEL_FREE_ROUND,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS) {
      throw new Error(`Failed to cancel free round: ${response.message}`);
    }
  }

  /**
   * Get player free rounds (3.10)
   */
  async getPlayerFreeRounds(memberAccount: string): Promise<FreeRoundBonus[]> {
    const request: GscPlayerFreeRoundsRequest = {
      ...this.buildRequest(GSC_ACTIONS.PLAYER_FREE_ROUNDS),
      member_account: memberAccount
    };

    const response = await this.request<GscPlayerFreeRoundsResponse>(
      'POST',
      GSC_API_PATHS.PLAYER_FREE_ROUNDS,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get player free rounds: ${response.message}`);
    }

    return response.data.bonus_list.map(b => ({
      bonusCode: b.bonus_code,
      memberAccount: b.member_account,
      status: b.status,
      totalRounds: b.total_rounds,
      usedRounds: b.used_rounds,
      remainingRounds: b.remaining_rounds,
      totalWinnings: b.total_winnings,
      expireAt: b.expire_at
    }));
  }

  /**
   * Get game bet scales (3.11)
   */
  async getGameBetScales(gameIds: string[]): Promise<BetScale[]> {
    const request: GscBetScalesRequest = {
      ...this.buildRequest(GSC_ACTIONS.BET_SCALES),
      game_ids: gameIds
    };

    const response = await this.request<GscBetScalesResponse>(
      'POST',
      GSC_API_PATHS.BET_SCALES,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get bet scales: ${response.message}`);
    }

    return response.data.bet_scales.map(b => ({
      gameId: b.game_id,
      betScales: b.bet_scales.map(s => ({
        coinValue: s.coin_value,
        betLevels: s.bet_levels
      }))
    }));
  }

  /**
   * Map GSC wager to internal format
   */
  private mapWager(gscWager: GscWager): Wager {
    return {
      code: gscWager.code,
      memberAccount: gscWager.member_account,
      productCode: gscWager.product_code,
      gameCode: gscWager.game_code,
      gameType: gscWager.game_type,
      currency: gscWager.currency,
      betAmount: gscWager.bet_amount,
      validBetAmount: gscWager.valid_bet_amount,
      prizeAmount: gscWager.prize_amount,
      tipAmount: gscWager.tip_amount,
      status: gscWager.status,
      betAt: gscWager.bet_at,
      settledAt: gscWager.settled_at,
      roundId: gscWager.round_id
    };
  }
}
