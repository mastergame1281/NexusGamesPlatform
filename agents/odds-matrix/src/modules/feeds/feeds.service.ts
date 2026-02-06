import {
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { FeedProvider, FeedProviderStatus } from './entities/feed-provider.entity';
import { CreateFeedProviderDto } from './dto/create-feed-provider.dto';
import { UpdateFeedProviderDto } from './dto/update-feed-provider.dto';
import { KafkaService, KafkaTopics } from '../../shared/kafka/kafka.service';

/**
 * Abstract interface for feed provider adapters.
 * Concrete implementations connect to specific data providers (e.g., Betfair, Sportradar).
 */
export interface FeedAdapterResult {
  events: Array<{
    external_id: string;
    home_team: string;
    away_team: string;
    start_time: string;
    league_name: string;
    sport_slug: string;
    markets: Array<{
      market_type: string;
      name: string;
      specifier?: string;
      selections: Array<{
        name: string;
        odds_value: number;
      }>;
    }>;
  }>;
}

@Injectable()
export class FeedsService {
  private readonly logger = new Logger(FeedsService.name);
  private syncInProgress = false;

  constructor(
    @InjectRepository(FeedProvider)
    private readonly providerRepo: Repository<FeedProvider>,
    private readonly kafkaService: KafkaService,
    private readonly configService: ConfigService,
  ) {}

  async create(
    tenantId: string,
    dto: CreateFeedProviderDto,
  ): Promise<FeedProvider> {
    const provider = this.providerRepo.create({
      ...dto,
      tenant_id: tenantId,
    });
    const saved = await this.providerRepo.save(provider);
    this.logger.log(
      `[${tenantId}] Created feed provider: ${saved.name} (${saved.id})`,
    );
    return saved;
  }

  async findAll(tenantId: string): Promise<FeedProvider[]> {
    return this.providerRepo.find({
      where: { tenant_id: tenantId },
      order: { priority: 'ASC', name: 'ASC' },
    });
  }

  async findActive(tenantId: string): Promise<FeedProvider[]> {
    return this.providerRepo.find({
      where: { tenant_id: tenantId, is_active: true },
      order: { priority: 'ASC' },
    });
  }

  async findOne(tenantId: string, id: string): Promise<FeedProvider> {
    const provider = await this.providerRepo.findOne({
      where: { id, tenant_id: tenantId },
    });
    if (!provider) {
      throw new NotFoundException(
        `Feed provider with id '${id}' not found`,
      );
    }
    return provider;
  }

  async update(
    tenantId: string,
    id: string,
    dto: UpdateFeedProviderDto,
  ): Promise<FeedProvider> {
    const provider = await this.findOne(tenantId, id);
    Object.assign(provider, dto);
    const updated = await this.providerRepo.save(provider);
    this.logger.log(
      `[${tenantId}] Updated feed provider: ${updated.name} (${updated.id})`,
    );
    return updated;
  }

  async remove(tenantId: string, id: string): Promise<void> {
    const provider = await this.findOne(tenantId, id);
    await this.providerRepo.remove(provider);
    this.logger.log(`[${tenantId}] Deleted feed provider: ${id}`);
  }

  /**
   * Trigger a manual sync for a specific provider.
   * In production, this would call the provider's API and process the data.
   */
  async triggerSync(
    tenantId: string,
    providerId: string,
  ): Promise<{ status: string; message: string }> {
    const provider = await this.findOne(tenantId, providerId);

    if (!provider.is_active) {
      return { status: 'skipped', message: 'Provider is inactive' };
    }

    try {
      this.logger.log(
        `[${tenantId}] Starting sync for provider: ${provider.name}`,
      );

      // In a real implementation, this would:
      // 1. Call the provider's API using provider.api_url and provider.api_key
      // 2. Parse the response into FeedAdapterResult format
      // 3. Map external events/markets/odds to internal entities
      // 4. Create or update events, markets, and odds
      // 5. Publish Kafka events for any odds changes

      // Update last sync timestamp
      provider.last_sync_at = new Date();
      provider.status = FeedProviderStatus.ACTIVE;
      provider.last_error = null as unknown as string;
      await this.providerRepo.save(provider);

      await this.kafkaService.publish(
        KafkaTopics.FEED_SYNC_COMPLETED,
        {
          providerId: provider.id,
          providerName: provider.name,
          tenantId,
          syncedAt: provider.last_sync_at,
        },
        provider.id,
      );

      return {
        status: 'success',
        message: `Sync completed for provider: ${provider.name}`,
      };
    } catch (error) {
      const errorMsg = (error as Error).message;
      provider.status = FeedProviderStatus.ERROR;
      provider.last_error = errorMsg;
      await this.providerRepo.save(provider);

      await this.kafkaService.publish(
        KafkaTopics.FEED_ERROR,
        {
          providerId: provider.id,
          providerName: provider.name,
          error: errorMsg,
          tenantId,
        },
        provider.id,
      );

      this.logger.error(
        `[${tenantId}] Sync failed for provider ${provider.name}: ${errorMsg}`,
      );
      return {
        status: 'error',
        message: `Sync failed: ${errorMsg}`,
      };
    }
  }

  /**
   * Scheduled feed sync - runs every minute by default.
   * Finds all active providers and syncs them in priority order.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async scheduledSync(): Promise<void> {
    if (this.syncInProgress) {
      this.logger.debug('Sync already in progress, skipping...');
      return;
    }

    const syncEnabled = this.configService.get('FEED_SYNC_ENABLED', 'false');
    if (syncEnabled !== 'true') {
      return;
    }

    this.syncInProgress = true;

    try {
      const providers = await this.providerRepo.find({
        where: { is_active: true },
        order: { priority: 'ASC' },
      });

      for (const provider of providers) {
        try {
          await this.triggerSync(provider.tenant_id, provider.id);
        } catch (error) {
          this.logger.error(
            `Scheduled sync failed for ${provider.name}: ${(error as Error).message}`,
          );
        }
      }
    } finally {
      this.syncInProgress = false;
    }
  }

  async getProviderStatus(
    tenantId: string,
  ): Promise<
    Array<{
      id: string;
      name: string;
      status: FeedProviderStatus;
      lastSyncAt: Date | null;
      lastError: string | null;
    }>
  > {
    const providers = await this.findAll(tenantId);
    return providers.map((p) => ({
      id: p.id,
      name: p.name,
      status: p.status,
      lastSyncAt: p.last_sync_at,
      lastError: p.last_error,
    }));
  }
}
