import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationScheduler } from './reconciliation.scheduler';
import { GameRoundEntity } from './game-round.entity';
import { Provider } from '../provider/provider.entity';
import { AdapterModule } from '../adapter/adapter.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([GameRoundEntity, Provider]),
    ScheduleModule.forRoot(),
    AdapterModule
  ],
  controllers: [ReconciliationController],
  providers: [ReconciliationService, ReconciliationScheduler],
  exports: [ReconciliationService]
})
export class ReconciliationModule {}
