import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { LaunchController } from './launch.controller';
import { FreeRoundController } from './free-round.controller';
import { GameLaunchService } from './game-launch.service';
import { GscFreeRoundService } from './gsc-freeround.service';
import { GscWageringService } from './gsc-wagering.service';
import { FreeRoundManagementService } from './free-round-management.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { FreeRound } from '../entities/free-round.entity';
import { AggregatorModule } from '../aggregator/aggregator.module';
import { CallbackModule } from '../callback/callback.module';
import { SyncModule } from '../sync/sync.module';
import { SessionModule } from '../session/session.module';
import { KafkaModule } from '../kafka/kafka.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GscTransaction, FreeRound]),
    ConfigModule,
    HttpModule,
    SessionModule,
    AggregatorModule,
    CallbackModule,
    SyncModule,
    KafkaModule,
  ],
  controllers: [LaunchController, FreeRoundController],
  providers: [
    GameLaunchService,
    GscFreeRoundService,
    GscWageringService,
    FreeRoundManagementService,
  ],
  exports: [
    GameLaunchService,
    GscFreeRoundService,
    GscWageringService,
    FreeRoundManagementService,
  ],
})
export class LaunchModule {}
