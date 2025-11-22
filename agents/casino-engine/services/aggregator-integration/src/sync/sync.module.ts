import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SyncController } from './sync.controller';
import { GameSyncService } from './game-sync.service';
import { AggregatorGameMapping } from '../entities/aggregator-game-mapping.entity';
import { GscSyncStatus } from '../entities/gsc-sync-status.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([AggregatorGameMapping, GscSyncStatus]),
    AggregatorModule
  ],
  controllers: [SyncController],
  providers: [GameSyncService],
  exports: [GameSyncService]
})
export class SyncModule {}
