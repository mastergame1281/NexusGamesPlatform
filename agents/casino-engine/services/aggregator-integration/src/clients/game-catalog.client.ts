import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

export interface GameCatalogGame {
  id: string;
  name: string;
  slug: string;
  thumbnail: string;
  provider: {
    id: string;
    name: string;
    code: string;
  };
  type: string;
  rtp: number | null;
  volatility: string | null;
  features: string[];
  isMobile: boolean;
  isDemo: boolean;
  isFeatured: boolean;
  isNew: boolean;
  popularityScore: number;
  categories: string[];
}

export interface GameCatalogConfig {
  baseUrl: string;
  timeout: number;
}

@Injectable()
export class GameCatalogClient {
  private readonly logger = new Logger(GameCatalogClient.name);
  private readonly config: GameCatalogConfig;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {
    this.config = {
      baseUrl:
        this.configService.get<string>('GAME_CATALOG_URL') ||
        'http://game-catalog.applications.svc.cluster.local:3001',
      timeout: this.configService.get<number>('GAME_CATALOG_TIMEOUT') || 5000,
    };

    this.logger.log(`Game Catalog Client initialized: ${this.config.baseUrl}`);
  }

  /**
   * Find game by slug
   * Slug format: {provider-code}-{game-name-slugified}
   * Example: spribe-aviator, pragmatic-gates-of-olympus
   */
  async findBySlug(slug: string): Promise<GameCatalogGame | null> {
    try {
      const result = await this.circuitBreaker.execute(
        'game-catalog-find-by-slug',
        async () => {
          const response = await firstValueFrom(
            this.httpService.get(`${this.config.baseUrl}/games/slug/${slug}`, {
              timeout: this.config.timeout,
              // Use internal headers to bypass auth for service-to-service calls
              headers: {
                'X-Consumer-Custom-ID': 'aggregator-integration',
                'X-Tenant-Id': 'default',
                'Authorization': 'Bearer internal-service-call',
              },
            }),
          );
          return response.data;
        },
      );

      return result;
    } catch (error: any) {
      if (error.response?.status === 404) {
        this.logger.debug(`Game not found by slug: ${slug}`);
        return null;
      }
      this.logger.warn(`Failed to find game by slug ${slug}: ${error.message}`);
      return null;
    }
  }

  /**
   * Find game by ID
   */
  async findById(id: string): Promise<GameCatalogGame | null> {
    try {
      const result = await this.circuitBreaker.execute(
        'game-catalog-find-by-id',
        async () => {
          const response = await firstValueFrom(
            this.httpService.get(`${this.config.baseUrl}/games/${id}`, {
              timeout: this.config.timeout,
              headers: {
                'X-Consumer-Custom-ID': 'aggregator-integration',
                'X-Tenant-Id': 'default',
                'Authorization': 'Bearer internal-service-call',
              },
            }),
          );
          return response.data;
        },
      );

      return result;
    } catch (error: any) {
      if (error.response?.status === 404) {
        return null;
      }
      this.logger.warn(`Failed to find game by id ${id}: ${error.message}`);
      return null;
    }
  }

  /**
   * Find game by external ID (GSC game code)
   * This is the most reliable way to match games as external_id is the unique identifier from the provider
   */
  async findByExternalId(externalId: string): Promise<GameCatalogGame | null> {
    try {
      const result = await this.circuitBreaker.execute(
        'game-catalog-find-by-external-id',
        async () => {
          const response = await firstValueFrom(
            this.httpService.get(`${this.config.baseUrl}/games/external/${externalId}`, {
              timeout: this.config.timeout,
              headers: {
                'X-Consumer-Custom-ID': 'aggregator-integration',
                'X-Tenant-Id': 'default',
                'Authorization': 'Bearer internal-service-call',
              },
            }),
          );
          return response.data;
        },
      );

      return result;
    } catch (error: any) {
      if (error.response?.status === 404) {
        this.logger.debug(`Game not found by external ID: ${externalId}`);
        return null;
      }
      this.logger.warn(`Failed to find game by external ID ${externalId}: ${error.message}`);
      return null;
    }
  }

  /**
   * Search games with filters
   */
  async search(params: {
    name?: string;
    providerId?: string;
    type?: string;
    limit?: number;
    page?: number;
  }): Promise<{ games: GameCatalogGame[]; total: number }> {
    try {
      const result = await this.circuitBreaker.execute(
        'game-catalog-search',
        async () => {
          const queryParams = new URLSearchParams();
          if (params.name) queryParams.append('name', params.name);
          if (params.providerId) queryParams.append('providerId', params.providerId);
          if (params.type) queryParams.append('type', params.type);
          if (params.limit) queryParams.append('limit', params.limit.toString());
          if (params.page) queryParams.append('page', params.page.toString());

          const response = await firstValueFrom(
            this.httpService.get(`${this.config.baseUrl}/games?${queryParams.toString()}`, {
              timeout: this.config.timeout,
              headers: {
                'X-Consumer-Custom-ID': 'aggregator-integration',
                'X-Tenant-Id': 'default',
                'Authorization': 'Bearer internal-service-call',
              },
            }),
          );
          return response.data;
        },
      );

      return {
        games: result.games || [],
        total: result.total || 0,
      };
    } catch (error: any) {
      this.logger.warn(`Failed to search games: ${error.message}`);
      return { games: [], total: 0 };
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.config.baseUrl}/games?limit=1`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn(`Game catalog health check failed: ${(error as Error).message}`);
      return false;
    }
  }
}
