import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { LaunchController } from './launch.controller';
import { GameLaunchService } from './game-launch.service';
import { GscFreeRoundService } from './gsc-freeround.service';
import { GscWageringService } from './gsc-wagering.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';
import { CallbackModule } from '../callback/callback.module';
import { SyncModule } from '../sync/sync.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GscTransaction]),
    ConfigModule,
    HttpModule,
    AggregatorModule,
    CallbackModule,
    SyncModule
  ],
  controllers: [LaunchController],
  providers: [
    GameLaunchService,
    GscFreeRoundService,
    GscWageringService
  ],
  exports: [
    GameLaunchService,
    GscFreeRoundService,
    GscWageringService
  ]
})
export class LaunchModule {}
