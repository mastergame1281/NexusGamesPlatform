import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { CommissionService } from './commission.service';
import { CommissionEngineService } from './commission-engine.service';
import { CommissionController } from './commission.controller';
import { DealService } from './deal.service';
import { CalculationScheduler } from './calculation.scheduler';
import { CommissionProcessor } from './commission.processor';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'commission-calculation',
    }),
  ],
  controllers: [CommissionController],
  providers: [
    CommissionService,
    CommissionEngineService,
    DealService,
    CalculationScheduler,
    CommissionProcessor,
  ],
  exports: [CommissionService, CommissionEngineService, DealService],
})
export class CommissionModule {}
