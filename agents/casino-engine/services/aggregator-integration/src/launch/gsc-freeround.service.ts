import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AggregatorService } from '../aggregator/aggregator.service';
import { PlayerMappingService } from '../callback/player-mapping.service';
import { GameSyncService } from '../sync/game-sync.service';
import { FreeRoundParams, BetValue } from '../aggregator/base-aggregator.adapter';

// Interface for external bonus service
export interface BonusServiceClient {
  findById(bonusId: string): Promise<BonusData>;
}

// Interface for external player bonus service
export interface PlayerBonusServiceClient {
  find(playerId: string, bonusId: string): Promise<PlayerBonusData>;
  update(playerId: string, bonusId: string, data: Partial<PlayerBonusData>): Promise<void>;
  forfeit(playerId: string, bonusId: string): Promise<void>;
}

export interface BonusData {
  id: string;
  currency: string;
  expiresAt: Date;
  type: string;
  metadata?: Record<string, any>;
}

export interface PlayerBonusData {
  id: string;
  playerId: string;
  bonusId: string;
  status: string;
  metadata?: Record<string, any>;
}

export interface CreateFreeRoundParams {
  playerId: string;
  bonusId: string;
  gameIds: string[];
  rounds: number;
  betValues: BetValue[];
  currency?: string;
  expiresAt?: Date;
}

@Injectable()
export class GscFreeRoundService {
  private readonly logger = new Logger(GscFreeRoundService.name);

  private bonusService: BonusServiceClient | null = null;
  private playerBonusService: PlayerBonusServiceClient | null = null;

  constructor(
    private aggregatorService: AggregatorService,
    private playerMappingService: PlayerMappingService,
    private gameSyncService: GameSyncService
  ) {}

  /**
   * Set bonus service client
   */
  setBonusService(service: BonusServiceClient): void {
    this.bonusService = service;
  }

  /**
   * Set player bonus service client
   */
  setPlayerBonusService(service: PlayerBonusServiceClient): void {
    this.playerBonusService = service;
  }

  /**
   * Create free round in GSC
   */
  async createFreeRound(params: CreateFreeRoundParams): Promise<string> {
    const { playerId, bonusId, gameIds, rounds, betValues } = params;

    // Get player's GSC member_account
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);

    // Get bonus details if service available
    let currency = params.currency || 'USD';
    let expiresAt = params.expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days default

    if (this.bonusService && bonusId) {
      const bonus = await this.bonusService.findById(bonusId);
      currency = bonus.currency;
      expiresAt = bonus.expiresAt;
    }

    // Get product code from first game
    const firstGameMapping = await this.gameSyncService.getGameMapping(gameIds[0]);
    if (!firstGameMapping) {
      throw new NotFoundException(`Game mapping not found for ${gameIds[0]}`);
    }

    // Create free round in GSC
    const gscAdapter = this.aggregatorService.getGscAdapter();

    const freeRoundParams: FreeRoundParams = {
      memberAccount,
      currency,
      productCode: firstGameMapping.productCode,
      gameType: firstGameMapping.gameType?.toUpperCase() || 'SLOT',
      startAt: Math.floor(Date.now() / 1000),
      endAt: Math.floor(expiresAt.getTime() / 1000),
      rounds,
      gameList: gameIds.map(gameId => ({
        gameId,
        betValues
      })),
      channelCode: 'gscp'
    };

    const bonusCode = await gscAdapter.createFreeRound(freeRoundParams);

    // Store GSC bonus_code in player_bonus metadata
    if (this.playerBonusService && bonusId) {
      await this.playerBonusService.update(playerId, bonusId, {
        metadata: {
          gscBonusCode: bonusCode,
          currency,
          productCode: firstGameMapping.productCode,
          channelCode: 'gscp',
          gameType: firstGameMapping.gameType?.toUpperCase() || 'SLOT'
        }
      });
    }

    this.logger.log(`Created free round ${bonusCode} for player ${playerId}`);

    return bonusCode;
  }

  /**
   * Cancel free round in GSC - GSC+ API v2.0.5 requires currency, product_code, channel_code
   */
  async cancelFreeRound(playerId: string, bonusId: string): Promise<void> {
    if (!this.playerBonusService) {
      throw new Error('Player bonus service not configured');
    }

    const playerBonus = await this.playerBonusService.find(playerId, bonusId);
    const bonusCode = playerBonus.metadata?.gscBonusCode;
    const currency = playerBonus.metadata?.currency || 'USD';
    const productCode = playerBonus.metadata?.productCode || 1;
    const channelCode = playerBonus.metadata?.channelCode || 'gscp';
    const gameType = playerBonus.metadata?.gameType;

    if (bonusCode) {
      const gscAdapter = this.aggregatorService.getGscAdapter();
      await gscAdapter.cancelFreeRound(bonusCode, currency, productCode, channelCode, gameType);
      this.logger.log(`Cancelled free round ${bonusCode} for player ${playerId}`);
    }

    await this.playerBonusService.forfeit(playerId, bonusId);
  }

  /**
   * Get player's free rounds from GSC
   */
  async getPlayerFreeRounds(
    playerId: string,
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ) {
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);
    const gscAdapter = this.aggregatorService.getGscAdapter();

    return gscAdapter.getPlayerFreeRounds(
      memberAccount,
      currency,
      productCode,
      gameType,
      channelCode
    );
  }

  /**
   * Get bet scales for games (needed for free round configuration)
   */
  async getGameBetScales(
    gameIds: string[],
    currency: string,
    productCode: number,
    gameType: string,
    channelCode?: string
  ) {
    const gscAdapter = this.aggregatorService.getGscAdapter();
    return gscAdapter.getGameBetScales(
      gameIds,
      currency,
      productCode,
      gameType,
      channelCode
    );
  }
}
