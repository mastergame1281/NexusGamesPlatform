import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CatalogBuilderService } from './catalog-builder.service';
import { CatalogJobService } from './catalog-job.service';
import { CatalogController } from './catalog.controller';
import { CatalogProcessor, CATALOG_QUEUE } from './catalog.processor';
import { AggregatorGameMapping } from '../entities/aggregator-game-mapping.entity';
import { Game } from '../entities/game.entity';
import { Provider } from '../entities/provider.entity';
import { CatalogJob } from './entities/catalog-job.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([AggregatorGameMapping, Game, Provider, CatalogJob]),
    BullModule.registerQueueAsync({
      name: CATALOG_QUEUE,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        redis: {
          host: config.get('REDIS_HOST', 'localhost'),
          port: config.get('REDIS_PORT', 6379),
          password: config.get('REDIS_PASSWORD'),
        },
        defaultJobOptions: {
          removeOnComplete: 100,
          removeOnFail: 50,
          attempts: 3,
          backoff: {
            type: 'exponential',
            delay: 5000,
          },
        },
      }),
    }),
  ],
  controllers: [CatalogController],
  providers: [CatalogBuilderService, CatalogJobService, CatalogProcessor],
  exports: [CatalogBuilderService, CatalogJobService],
})
export class CatalogModule {}
