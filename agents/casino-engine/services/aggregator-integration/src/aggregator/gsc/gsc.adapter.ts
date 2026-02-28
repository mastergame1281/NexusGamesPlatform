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
import { GSC_API_PATHS, GSC_ACTIONS } from './gsc.config';
import {
  GscLaunchGameRequest,
  GscLaunchGameResponse,
  GscWagerListResponse,
  GscGetWagerResponse,
  GscGameListResponse,
  GscGameHistoryResponse,
  GscProductListResponse,
  GscSuperLobbyRequest,
  GscSuperLobbyResponse,
  GscCreateFreeRoundRequest,
  GscCreateFreeRoundResponse,
  GscCancelFreeRoundRequest,
  GscCancelFreeRoundResponse,
  GscPlayerFreeRoundsResponse,
  GscBetScalesResponse,
  GscWalletBalanceResponse,
  GscWager,
  GscErrorCode,
  GscCarrierCode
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
   * Build base request with common fields (for POST body requests)
   * Uses seconds timestamp for: launch-game, super-lobby, free-round APIs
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
   * Build query params for GET requests
   * Uses milliseconds timestamp for: wagers, games, products APIs
   */
  private buildQueryParams(action: string): Record<string, string | number> {
    const requestTime = GscSignatureUtil.getCurrentTimestampMs();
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
   * Get available products (3.6) - GET request with query params
   * Note: GSC returns an array directly, not wrapped in {code, message, data}
   */
  async getProducts(): Promise<AggregatorProduct[]> {
    const queryParams = this.buildQueryParams(GSC_ACTIONS.PRODUCT_LIST);

    this.logger.debug(`Getting products with params: ${JSON.stringify(queryParams)}`);

    const response = await this.request<GscProductListResponse | any[]>(
      'GET',
      GSC_API_PATHS.PRODUCT_LIST,
      undefined,
      queryParams
    );

    const isArray = Array.isArray(response);
    this.logger.debug(`Products response type: ${isArray ? 'array' : typeof response}, length: ${isArray ? response.length : 'N/A'}`);

    // Handle direct array response (actual GSC behavior)
    if (isArray) {
      this.logger.log(`Successfully fetched ${response.length} products from GSC`);
      return response.map((p: any) => ({
        productCode: p.product_code,
        productName: p.product_name || p.product_title,
        gameCount: p.game_count || 0,
        status: p.status
      }));
    }

    // Handle wrapped response (documented format)
    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get products: ${response.message || JSON.stringify(response)}`);
    }

    return response.data.product_list.map(p => ({
      productCode: p.product_code,
      productName: p.product_name,
      gameCount: p.game_count,
      status: p.status
    }));
  }

  /**
   * Get games for a product (3.4) - GET request with query params
   */
  async getGames(productCode: number, gameType?: string): Promise<AggregatorGame[]> {
    const queryParams = {
      ...this.buildQueryParams(GSC_ACTIONS.GAME_LIST),
      product_code: productCode,
      ...(gameType && { game_type: gameType })
    };

    this.logger.debug(`Getting games for product ${productCode} with params: ${JSON.stringify(queryParams)}`);

    const response = await this.request<GscGameListResponse | any[]>(
      'GET',
      GSC_API_PATHS.GAME_LIST,
      undefined,
      queryParams
    );

    const isArray = Array.isArray(response);
    this.logger.debug(`Games response type: ${isArray ? 'array' : typeof response}`);

    // Handle direct array response
    if (isArray) {
      this.logger.log(`Successfully fetched ${response.length} games for product ${productCode}`);
      return response.map((g: any) => ({
        gameCode: g.game_code,
        gameName: g.game_name || g.game_title,
        productCode: g.product_code || productCode,
        gameType: g.game_type,
        status: g.status,
        supportCurrency: g.support_currency || [],
        allowFreeRound: g.allow_free_round || false,
        metadata: {
          langName: g.lang_name,
          langIcon: g.lang_icon
        }
      }));
    }

    // Handle actual GSC response format: { code, message, provider_games }
    const anyResponse = response as any;
    if (anyResponse.provider_games !== undefined) {
      const games = anyResponse.provider_games;
      this.logger.log(`Successfully fetched ${games.length} games for product ${productCode}`);
      return games.map((g: any) => ({
        gameCode: g.game_code,
        gameName: g.game_name || g.game_title,
        productCode: g.product_code || productCode,
        gameType: g.game_type,
        status: g.status,
        supportCurrency: g.support_currency ? [g.support_currency] : [],
        allowFreeRound: g.allow_free_round || false,
        metadata: {
          langName: g.lang_name,
          langIcon: g.lang_icon,
          imageUrl: g.image_url
        }
      }));
    }

    // Handle wrapped response (documented format with game_list)
    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get games: ${response.message || JSON.stringify(response)}`);
    }

    return response.data.game_list.map(g => ({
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
      ...(params.gameCode ? { game_code: params.gameCode } : {}),  // Optional for SPORT_BOOK
      product_code: params.productCode,
      game_type: params.gameType,
      language_code: params.languageCode,
      ip: params.ip,
      platform: params.platform,
      operator_lobby_url: params.operatorLobbyUrl || ''
    };

    this.logger.debug(`Launch game request: ${JSON.stringify(request)}`);

    const response = await this.request<GscLaunchGameResponse>(
      'POST',
      GSC_API_PATHS.LAUNCH_GAME,
      request
    );

    this.logger.debug(`Launch game raw response: ${JSON.stringify(response).substring(0, 500)}`);
    this.logger.debug(`Launch game response: code=${response.code}, url=${response.url?.substring(0, 50)}...`);

    // Handle response where URL might be nested in data.launch_url
    const launchUrl = response.url || response.data?.launch_url || (response as any).launch_url;

    // GSC Operator APIs return code: 200 for success (not code: 0 which is for wallet callbacks)
    if ((response.code !== GscCarrierCode.SUCCESS && response.code !== undefined) || !launchUrl) {
      this.logger.error(`Launch game failed - code: ${response.code}, message: ${response.message}, raw: ${JSON.stringify(response).substring(0, 300)}`);
      throw new Error(`Failed to launch game: ${response.message || JSON.stringify(response).substring(0, 200)}`);
    }

    this.logger.log(`Game launched successfully, URL length: ${launchUrl.length}`);
    return launchUrl;
  }

  /**
   * Launch super lobby (3.7)
   */
  async launchSuperLobby(
    params: Omit<AggregatorLaunchParams, 'gameCode' | 'productCode' | 'gameType'> & { type?: number }
  ): Promise<string> {
    const request: GscSuperLobbyRequest = {
      ...this.buildRequest(GSC_ACTIONS.SUPER_LOBBY),
      member_account: params.memberAccount,
      nickname: params.nickname,
      currency: params.currency,
      language_code: params.languageCode ? parseInt(params.languageCode, 10) : 0,  // Default 0 = English
      platform: params.platform,
      type: params.type ?? 0,  // 0: SUPER LOBBY (default), 1: AURORA LIVE
      operator_lobby_url: params.operatorLobbyUrl || ''
    };

    const response = await this.request<GscSuperLobbyResponse>(
      'POST',
      GSC_API_PATHS.SUPER_LOBBY,
      request
    );

    // GSC Operator APIs return code: 200 for success
    if (response.code !== GscCarrierCode.SUCCESS || !response.url) {
      throw new Error(`Failed to launch super lobby: ${response.message}`);
    }

    return response.url;
  }

  /**
   * Get wager list (3.2) - GET request with query params, uses milliseconds
   */
  async getWagerList(params: WagerListParams): Promise<WagerListResponse> {
    const queryParams = {
      ...this.buildQueryParams(GSC_ACTIONS.WAGER_LIST),
      start: params.startTime,
      end: params.endTime,
      size: params.pageSize || 5000
    };

    const response = await this.request<GscWagerListResponse | any[]>(
      'GET',
      GSC_API_PATHS.WAGER_LIST,
      undefined,
      queryParams
    );

    this.logger.debug(`Wager list response: ${JSON.stringify(response).substring(0, 200)}`);

    // Handle direct array response
    if (Array.isArray(response)) {
      return {
        totalCount: response.length,
        page: 1,
        pageSize: params.pageSize || 5000,
        wagers: response.map((w: any) => this.mapWager(w))
      };
    }

    // Handle actual GSC response format: { wagers: [], pagination: { size, offset, total } }
    const anyResponse = response as any;
    if (anyResponse.wagers !== undefined && anyResponse.pagination !== undefined) {
      const pagination = anyResponse.pagination;
      return {
        totalCount: parseInt(pagination.total, 10) || 0,
        page: Math.floor(pagination.offset / pagination.size) + 1,
        pageSize: pagination.size,
        wagers: anyResponse.wagers.map((w: any) => this.mapWager(w))
      };
    }

    // Handle wrapped response (documented format)
    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get wager list: ${response.message || JSON.stringify(response)}`);
    }

    return {
      totalCount: response.data.total_count,
      page: response.data.page,
      pageSize: response.data.page_size,
      wagers: response.data.wager_list.map(w => this.mapWager(w))
    };
  }

  /**
   * Get single wager (3.3) - GET request with wager_code in path
   */
  async getWager(wagerCode: string): Promise<Wager> {
    const queryParams = this.buildQueryParams(GSC_ACTIONS.GET_WAGER);

    const response = await this.request<GscGetWagerResponse>(
      'GET',
      `${GSC_API_PATHS.GET_WAGER}/${wagerCode}`,
      undefined,
      queryParams
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get wager: ${response.message}`);
    }

    return this.mapWager(response.data);
  }

  /**
   * Get game history URL (3.5) - GET request with wager_code in path
   */
  async getGameHistory(wagerCode: string): Promise<string> {
    const queryParams = this.buildQueryParams(GSC_ACTIONS.GAME_HISTORY);

    const response = await this.request<GscGameHistoryResponse>(
      'GET',
      `${GSC_API_PATHS.GAME_HISTORY}/${wagerCode}/game-history`,
      undefined,
      queryParams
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
        gameId: g.gameId,
        betValues: g.betValues.map(b => ({
          betPerLine: b.betPerLine,
          totalBetAmount: b.totalBetAmount,
          currency: b.currency
        }))
      })),
      channel_code: params.channelCode || 'gscp'
    };

    const response = await this.request<GscCreateFreeRoundResponse>(
      'POST',
      GSC_API_PATHS.CREATE_FREE_ROUND,
      request
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.bonus_code) {
      throw new Error(`Failed to create free round: ${response.message}`);
    }

    return response.bonus_code;
  }

  /**
   * Cancel free round (3.9)
   */
  async cancelFreeRound(
    bonusCode: string,
    currency: string,
    productCode: number,
    channelCode: string = 'gscp',
    gameType?: string
  ): Promise<void> {
    const request: GscCancelFreeRoundRequest = {
      ...this.buildRequest(GSC_ACTIONS.CANCEL_FREE_ROUND),
      currency,
      product_code: productCode,
      bonus_code: bonusCode,
      channel_code: channelCode,
      ...(gameType && { game_type: gameType })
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
   * Get player free rounds (3.10) - GET request with query params
   */
  async getPlayerFreeRounds(
    memberAccount: string,
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ): Promise<FreeRoundBonus[]> {
    const queryParams = {
      ...this.buildQueryParams(GSC_ACTIONS.PLAYER_FREE_ROUNDS),
      member_account: memberAccount,
      currency,
      product_code: productCode,
      game_type: gameType,
      ...(channelCode && { channel_code: channelCode })
    };

    const response = await this.request<GscPlayerFreeRoundsResponse>(
      'GET',
      GSC_API_PATHS.PLAYER_FREE_ROUNDS,
      undefined,
      queryParams
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.bonuses) {
      throw new Error(`Failed to get player free rounds: ${response.message}`);
    }

    return response.bonuses.map(b => ({
      bonusCode: b.bonus_code,
      currency: b.currency,
      gameIdList: b.gameIDList,
      totalRounds: b.rounds,
      usedRounds: b.roundsPlayed,
      remainingRounds: b.rounds - b.roundsPlayed,
      expirationDate: b.expirationDate
    }));
  }

  /**
   * Get game bet scales (3.11) - GET request with query params
   */
  async getGameBetScales(
    gameIds: string[],
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ): Promise<BetScale[]> {
    const queryParams = {
      ...this.buildQueryParams(GSC_ACTIONS.BET_SCALES),
      bet_game_list: gameIds.join(','),
      currency,
      product_code: productCode,
      game_type: gameType,
      ...(channelCode && { channel_code: channelCode })
    };

    const response = await this.request<GscBetScalesResponse>(
      'GET',
      GSC_API_PATHS.BET_SCALES,
      undefined,
      queryParams
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.betScales) {
      throw new Error(`Failed to get bet scales: ${response.message}`);
    }

    return response.betScales.map(b => ({
      gameId: b.gameID,
      betScaleList: b.betScaleList.map(s => ({
        currency: s.currency,
        betPerLineScales: s.betPerLineScales,
        totalBetScales: s.totalBetScales
      }))
    }));
  }

  /**
   * Get wallet balance inquiry (3.12) - GET request with query params
   */
  async getWalletBalance(): Promise<{ operator_code: string; is_credit: boolean; currencies: { currency: string; current_balance: number; updated_at: string }[] }> {
    const queryParams = this.buildQueryParams(GSC_ACTIONS.WALLET_BALANCE);

    const response = await this.request<GscWalletBalanceResponse>(
      'GET',
      GSC_API_PATHS.WALLET_BALANCE,
      undefined,
      queryParams
    );

    if (response.code !== GscErrorCode.SUCCESS || !response.data) {
      throw new Error(`Failed to get wallet balance: ${response.message}`);
    }

    return {
      operator_code: response.data.operator_code,
      is_credit: response.data.is_credit,
      currencies: response.data.currencies.map(c => ({
        currency: c.currency,
        current_balance: c.current_balance,
        updated_at: c.updated_at
      }))
    };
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
