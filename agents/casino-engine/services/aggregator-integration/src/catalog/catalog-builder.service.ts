import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AggregatorGameMapping } from '../entities/aggregator-game-mapping.entity';
import { Game } from '../entities/game.entity';
import { Provider } from '../entities/provider.entity';
import { GSC_PRODUCT_CODE_MAP } from '../aggregator/gsc/gsc.config';

export interface CatalogBuildResult {
  providersCreated: number;
  providersUpdated: number;
  gamesCreated: number;
  gamesUpdated: number;
  gamesSkipped: number;
  errors: CatalogError[];
  duration: number;
}

export interface CatalogError {
  gameCode: string;
  providerCode: string;
  error: string;
}

export interface ProviderSummary {
  code: string;
  name: string;
  gamesCount: number;
  activeGames: number;
}

@Injectable()
export class CatalogBuilderService {
  private readonly logger = new Logger(CatalogBuilderService.name);

  constructor(
    @InjectRepository(AggregatorGameMapping)
    private gameMappingRepository: Repository<AggregatorGameMapping>,
    @InjectRepository(Game)
    private gameRepository: Repository<Game>,
    @InjectRepository(Provider)
    private providerRepository: Repository<Provider>
  ) {}

  /**
   * Build the games catalog from aggregator mappings
   */
  async buildCatalog(): Promise<CatalogBuildResult> {
    const startTime = Date.now();
    const result: CatalogBuildResult = {
      providersCreated: 0,
      providersUpdated: 0,
      gamesCreated: 0,
      gamesUpdated: 0,
      gamesSkipped: 0,
      errors: [],
      duration: 0
    };

    try {
      // Get all aggregator mappings
      const mappings = await this.gameMappingRepository.find({
        where: { aggregator: 'GSC' }
      });

      this.logger.log(`Found ${mappings.length} aggregator game mappings to process`);

      // Group mappings by provider
      const providerGroups = this.groupByProvider(mappings);

      // Process each provider
      for (const [providerCode, providerMappings] of Object.entries(providerGroups)) {
        try {
          // Get or create provider
          const provider = await this.ensureProvider(providerCode, providerMappings[0]);

          if (provider.isNew) {
            result.providersCreated++;
          } else {
            result.providersUpdated++;
          }

          // Process games for this provider
          for (const mapping of providerMappings) {
            try {
              const gameResult = await this.processGameMapping(mapping, provider.entity);

              if (gameResult === 'created') {
                result.gamesCreated++;
              } else if (gameResult === 'updated') {
                result.gamesUpdated++;
              } else {
                result.gamesSkipped++;
              }
            } catch (error) {
              result.errors.push({
                gameCode: mapping.externalId,
                providerCode,
                error: error.message
              });
            }
          }
        } catch (error) {
          this.logger.error(`Failed to process provider ${providerCode}`, error);
          result.errors.push({
            gameCode: '*',
            providerCode,
            error: error.message
          });
        }
      }

      result.duration = Date.now() - startTime;

      this.logger.log(
        `Catalog build completed: ${result.providersCreated} providers created, ` +
        `${result.gamesCreated} games created, ${result.gamesUpdated} games updated, ` +
        `${result.errors.length} errors in ${result.duration}ms`
      );

      return result;
    } catch (error) {
      result.duration = Date.now() - startTime;
      this.logger.error('Failed to build catalog', error);
      throw error;
    }
  }

  /**
   * Build catalog for a specific provider
   */
  async buildProviderCatalog(providerCode: string): Promise<CatalogBuildResult> {
    const startTime = Date.now();
    const result: CatalogBuildResult = {
      providersCreated: 0,
      providersUpdated: 0,
      gamesCreated: 0,
      gamesUpdated: 0,
      gamesSkipped: 0,
      errors: [],
      duration: 0
    };

    try {
      // Get mappings for this provider
      const mappings = await this.gameMappingRepository.find({
        where: {
          aggregator: 'GSC',
          providerCode
        }
      });

      if (mappings.length === 0) {
        this.logger.warn(`No mappings found for provider ${providerCode}`);
        result.duration = Date.now() - startTime;
        return result;
      }

      this.logger.log(`Processing ${mappings.length} games for provider ${providerCode}`);

      // Get or create provider
      const provider = await this.ensureProvider(providerCode, mappings[0]);

      if (provider.isNew) {
        result.providersCreated++;
      } else {
        result.providersUpdated++;
      }

      // Process games
      for (const mapping of mappings) {
        try {
          const gameResult = await this.processGameMapping(mapping, provider.entity);

          if (gameResult === 'created') {
            result.gamesCreated++;
          } else if (gameResult === 'updated') {
            result.gamesUpdated++;
          } else {
            result.gamesSkipped++;
          }
        } catch (error) {
          result.errors.push({
            gameCode: mapping.externalId,
            providerCode,
            error: error.message
          });
        }
      }

      result.duration = Date.now() - startTime;
      return result;
    } catch (error) {
      result.duration = Date.now() - startTime;
      throw error;
    }
  }

  /**
   * Get catalog summary
   */
  async getCatalogSummary(): Promise<{
    totalProviders: number;
    totalGames: number;
    activeGames: number;
    providers: ProviderSummary[];
  }> {
    const providers = await this.providerRepository.find({
      where: { integrationType: 'Aggregator-GSC' }
    });

    const providerSummaries: ProviderSummary[] = [];

    for (const provider of providers) {
      const gamesCount = await this.gameRepository.count({
        where: { providerId: provider.id }
      });

      const activeGames = await this.gameRepository.count({
        where: { providerId: provider.id, status: 'active' }
      });

      providerSummaries.push({
        code: provider.code,
        name: provider.name,
        gamesCount,
        activeGames
      });
    }

    const totalGames = providerSummaries.reduce((sum, p) => sum + p.gamesCount, 0);
    const activeGames = providerSummaries.reduce((sum, p) => sum + p.activeGames, 0);

    return {
      totalProviders: providers.length,
      totalGames,
      activeGames,
      providers: providerSummaries.sort((a, b) => b.gamesCount - a.gamesCount)
    };
  }

  /**
   * Group mappings by provider code (using product code mapping)
   */
  private groupByProvider(mappings: AggregatorGameMapping[]): Record<string, AggregatorGameMapping[]> {
    const groups: Record<string, AggregatorGameMapping[]> = {};

    for (const mapping of mappings) {
      // Use product code mapping to get provider code
      const productInfo = GSC_PRODUCT_CODE_MAP[mapping.productCode];
      const code = productInfo?.code || mapping.providerCode || 'UNKNOWN';
      if (!groups[code]) {
        groups[code] = [];
      }
      groups[code].push(mapping);
    }

    return groups;
  }

  /**
   * Ensure provider exists, create if not
   */
  private async ensureProvider(
    providerCode: string,
    sampleMapping: AggregatorGameMapping
  ): Promise<{ entity: Provider; isNew: boolean }> {
    let provider = await this.providerRepository.findOne({
      where: { code: providerCode }
    });

    if (provider) {
      return { entity: provider, isNew: false };
    }

    // Get provider info from config
    const productInfo = GSC_PRODUCT_CODE_MAP[sampleMapping.productCode];
    const providerName = productInfo?.name || providerCode;

    provider = this.providerRepository.create({
      name: providerName,
      code: providerCode,
      status: 'active',
      integrationType: 'Aggregator-GSC',
      config: {
        aggregator: 'GSC',
        productCode: sampleMapping.productCode
      }
    });

    await this.providerRepository.save(provider);
    this.logger.log(`Created provider: ${providerName} (${providerCode})`);

    return { entity: provider, isNew: true };
  }

  /**
   * Process a single game mapping
   */
  private async processGameMapping(
    mapping: AggregatorGameMapping,
    provider: Provider
  ): Promise<'created' | 'updated' | 'skipped'> {
    // Check if game already exists by external ID
    let game = await this.gameRepository.findOne({
      where: {
        externalId: mapping.externalId,
        providerId: provider.id
      }
    });

    const metadata = mapping.metadata || {};
    const gameName = metadata.gameName || mapping.externalId;
    const status = metadata.status === 'ACTIVATED' ? 'active' : 'inactive';

    if (game) {
      // Update existing game
      game.name = gameName;
      game.status = status;
      game.type = mapping.gameType || 'others';
      game.metadata = {
        ...game.metadata,
        gsc: {
          productCode: mapping.productCode,
          supportCurrency: metadata.supportCurrency,
          allowFreeRound: metadata.allowFreeRound,
          langName: metadata.langName,
          langIcon: metadata.langIcon,
          imageUrl: metadata.imageUrl
        }
      };

      await this.gameRepository.save(game);

      // Update the mapping with the actual game ID
      if (mapping.internalGameId !== game.id) {
        mapping.internalGameId = game.id;
        await this.gameMappingRepository.save(mapping);
      }

      return 'updated';
    }

    // Create new game
    const slug = this.generateSlug(gameName, provider.code);

    // Check if slug already exists
    const existingSlug = await this.gameRepository.findOne({
      where: { slug }
    });

    if (existingSlug) {
      // Generate unique slug
      const uniqueSlug = `${slug}-${mapping.externalId.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      game = this.gameRepository.create({
        providerId: provider.id,
        externalId: mapping.externalId,
        name: gameName,
        slug: uniqueSlug,
        type: mapping.gameType || 'others',
        status,
        isMobile: true,
        isDemo: true,
        isNew: true,
        launchDate: new Date(),
        metadata: {
          gsc: {
            productCode: mapping.productCode,
            supportCurrency: metadata.supportCurrency,
            allowFreeRound: metadata.allowFreeRound,
            langName: metadata.langName,
            langIcon: metadata.langIcon,
            imageUrl: metadata.imageUrl
          }
        }
      });
    } else {
      game = this.gameRepository.create({
        providerId: provider.id,
        externalId: mapping.externalId,
        name: gameName,
        slug,
        type: mapping.gameType || 'others',
        status,
        isMobile: true,
        isDemo: true,
        isNew: true,
        launchDate: new Date(),
        metadata: {
          gsc: {
            productCode: mapping.productCode,
            supportCurrency: metadata.supportCurrency,
            allowFreeRound: metadata.allowFreeRound,
            langName: metadata.langName,
            langIcon: metadata.langIcon,
            imageUrl: metadata.imageUrl
          }
        }
      });
    }

    await this.gameRepository.save(game);

    // Update the mapping with the actual game ID
    mapping.internalGameId = game.id;
    await this.gameMappingRepository.save(mapping);

    return 'created';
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
