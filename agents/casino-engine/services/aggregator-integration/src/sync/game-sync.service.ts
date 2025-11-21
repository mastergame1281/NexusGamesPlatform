import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { AggregatorService } from '../aggregator/aggregator.service';
import { AggregatorGameMapping } from '../entities/aggregator-game-mapping.entity';
import { GscSyncStatus, SyncStatus } from '../entities/gsc-sync-status.entity';
import {
  GSC_GAME_TYPE_MAP,
  GSC_PRODUCT_CODE_MAP,
  getProviderByProductCode
} from '../aggregator/gsc/gsc.config';
import { AggregatorGame } from '../aggregator/base-aggregator.adapter';

export interface SyncResult {
  productCode: number;
  productName: string;
  created: number;
  updated: number;
  errors: SyncError[];
  totalGames: number;
  activeGames: number;
}

export interface SyncError {
  gameCode: string;
  error: string;
}

// Interface for external game repository (to be injected)
export interface GameRepository {
  findByExternalId(externalId: string, providerId: string): Promise<any>;
  create(data: any): Promise<any>;
  update(id: string, data: any): Promise<void>;
}

// Interface for external provider repository
export interface ProviderRepository {
  findByCode(code: string): Promise<any>;
  create(data: any): Promise<any>;
}

@Injectable()
export class GameSyncService {
  private readonly logger = new Logger(GameSyncService.name);

  // These will be set via dependency injection from external services
  private gameRepository: GameRepository | null = null;
  private providerRepository: ProviderRepository | null = null;

  constructor(
    private aggregatorService: AggregatorService,
    @InjectRepository(AggregatorGameMapping)
    private gameMappingRepository: Repository<AggregatorGameMapping>,
    @InjectRepository(GscSyncStatus)
    private syncStatusRepository: Repository<GscSyncStatus>
  ) {}

  /**
   * Set external game repository
   */
  setGameRepository(repo: GameRepository): void {
    this.gameRepository = repo;
  }

  /**
   * Set external provider repository
   */
  setProviderRepository(repo: ProviderRepository): void {
    this.providerRepository = repo;
  }

  /**
   * Sync games for a specific product
   */
  async syncProductGames(productCode: number): Promise<SyncResult> {
    const providerInfo = getProviderByProductCode(productCode);
    const productName = providerInfo?.name || `Product ${productCode}`;

    // Update sync status to in_progress
    await this.updateSyncStatus(productCode, productName, SyncStatus.IN_PROGRESS);

    const result: SyncResult = {
      productCode,
      productName,
      created: 0,
      updated: 0,
      errors: [],
      totalGames: 0,
      activeGames: 0
    };

    try {
      // Fetch games from GSC
      const gscAdapter = this.aggregatorService.getGscAdapter();
      const gscGames = await gscAdapter.getGames(productCode);

      result.totalGames = gscGames.length;
      result.activeGames = gscGames.filter(g => g.status === 'ACTIVATED').length;

      this.logger.log(`Fetched ${gscGames.length} games for product ${productCode}`);

      // Process each game
      for (const gscGame of gscGames) {
        try {
          await this.processGame(gscGame, providerInfo?.code || 'UNKNOWN', result);
        } catch (error) {
          result.errors.push({
            gameCode: gscGame.gameCode,
            error: error.message
          });
        }
      }

      // Update sync status to completed
      await this.updateSyncStatus(
        productCode,
        productName,
        SyncStatus.COMPLETED,
        result.totalGames,
        result.activeGames
      );

      this.logger.log(
        `Sync completed for ${productName}: created=${result.created}, updated=${result.updated}, errors=${result.errors.length}`
      );
    } catch (error) {
      // Update sync status to failed
      await this.updateSyncStatus(
        productCode,
        productName,
        SyncStatus.FAILED,
        0,
        0,
        error.message
      );

      throw error;
    }

    return result;
  }

  /**
   * Sync all products
   */
  async syncAllProducts(): Promise<SyncResult[]> {
    const gscAdapter = this.aggregatorService.getGscAdapter();
    const products = await gscAdapter.getProducts();

    const results: SyncResult[] = [];

    for (const product of products) {
      try {
        const result = await this.syncProductGames(product.productCode);
        results.push(result);
      } catch (error) {
        this.logger.error(`Failed to sync product ${product.productCode}`, error);
        results.push({
          productCode: product.productCode,
          productName: product.productName,
          created: 0,
          updated: 0,
          errors: [{ gameCode: '*', error: error.message }],
          totalGames: 0,
          activeGames: 0
        });
      }
    }

    return results;
  }

  /**
   * Process a single game
   */
  private async processGame(
    gscGame: AggregatorGame,
    providerCode: string,
    result: SyncResult
  ): Promise<void> {
    // Check if mapping exists
    const existingMapping = await this.gameMappingRepository.findOne({
      where: {
        aggregator: 'GSC',
        externalId: gscGame.gameCode
      }
    });

    if (existingMapping) {
      // Update existing mapping metadata
      existingMapping.metadata = {
        ...existingMapping.metadata,
        ...gscGame.metadata,
        supportCurrency: gscGame.supportCurrency,
        allowFreeRound: gscGame.allowFreeRound,
        status: gscGame.status
      };
      existingMapping.gameType = GSC_GAME_TYPE_MAP[gscGame.gameType] || 'other';

      await this.gameMappingRepository.save(existingMapping);

      // Update game in external repository if available
      if (this.gameRepository && existingMapping.internalGameId) {
        await this.gameRepository.update(existingMapping.internalGameId, {
          name: gscGame.gameName,
          status: gscGame.status === 'ACTIVATED' ? 'active' : 'inactive',
          metadata: {
            gsc: {
              productCode: gscGame.productCode,
              supportCurrency: gscGame.supportCurrency,
              allowFreeRound: gscGame.allowFreeRound
            }
          }
        });
      }

      result.updated++;
    } else {
      // Create new game and mapping
      let internalGameId: string;

      if (this.gameRepository && this.providerRepository) {
        // Get or create provider
        let provider = await this.providerRepository.findByCode(providerCode);
        if (!provider) {
          const providerInfo = GSC_PRODUCT_CODE_MAP[gscGame.productCode];
          provider = await this.providerRepository.create({
            name: providerInfo?.name || providerCode,
            code: providerCode,
            status: 'active',
            integrationType: 'Aggregator-GSC',
            config: { aggregator: 'GSC', productCode: gscGame.productCode }
          });
        }

        // Create game
        const game = await this.gameRepository.create({
          providerId: provider.id,
          externalId: gscGame.gameCode,
          name: gscGame.gameName,
          slug: this.generateSlug(gscGame.gameName, providerCode),
          type: GSC_GAME_TYPE_MAP[gscGame.gameType] || 'other',
          status: gscGame.status === 'ACTIVATED' ? 'active' : 'inactive',
          isMobile: true,
          isDemo: true,
          metadata: {
            gsc: {
              productCode: gscGame.productCode,
              supportCurrency: gscGame.supportCurrency,
              allowFreeRound: gscGame.allowFreeRound,
              langName: gscGame.metadata?.langName,
              langIcon: gscGame.metadata?.langIcon
            }
          }
        });

        internalGameId = game.id;
      } else {
        // Generate placeholder UUID if no external repository
        internalGameId = randomUUID();
      }

      // Create mapping
      await this.gameMappingRepository.save({
        aggregator: 'GSC',
        externalId: gscGame.gameCode,
        internalGameId,
        productCode: gscGame.productCode,
        providerCode,
        gameType: GSC_GAME_TYPE_MAP[gscGame.gameType] || 'other',
        metadata: {
          gameName: gscGame.gameName,
          supportCurrency: gscGame.supportCurrency,
          allowFreeRound: gscGame.allowFreeRound,
          status: gscGame.status,
          ...gscGame.metadata
        }
      });

      result.created++;
    }
  }

  /**
   * Update sync status in database
   */
  private async updateSyncStatus(
    productCode: number,
    productName: string,
    status: SyncStatus,
    gamesTotal: number = 0,
    gamesActive: number = 0,
    errorMessage?: string
  ): Promise<void> {
    const existing = await this.syncStatusRepository.findOne({
      where: { productCode }
    });

    if (existing) {
      await this.syncStatusRepository.update(existing.id, {
        productName,
        syncStatus: status,
        gamesTotal,
        gamesActive,
        lastSyncAt: status === SyncStatus.COMPLETED ? new Date() : existing.lastSyncAt,
        errorMessage: errorMessage || null
      });
    } else {
      await this.syncStatusRepository.save({
        productCode,
        productName,
        syncStatus: status,
        gamesTotal,
        gamesActive,
        lastSyncAt: status === SyncStatus.COMPLETED ? new Date() : null,
        errorMessage
      });
    }
  }

  /**
   * Get sync status for all products
   */
  async getSyncStatus(): Promise<GscSyncStatus[]> {
    return this.syncStatusRepository.find({
      order: { productCode: 'ASC' }
    });
  }

  /**
   * Get game mapping by external ID
   */
  async getGameMapping(externalId: string): Promise<AggregatorGameMapping | null> {
    return this.gameMappingRepository.findOne({
      where: {
        aggregator: 'GSC',
        externalId
      }
    });
  }

  /**
   * Get game mapping by internal game ID
   */
  async getGameMappingByInternalId(internalGameId: string): Promise<AggregatorGameMapping | null> {
    return this.gameMappingRepository.findOne({
      where: {
        aggregator: 'GSC',
        internalGameId
      }
    });
  }

  /**
   * Generate URL-friendly slug
   */
  private generateSlug(gameName: string, providerCode: string): string {
    const baseSlug = gameName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    return `${providerCode.toLowerCase()}-${baseSlug}`;
  }
}
