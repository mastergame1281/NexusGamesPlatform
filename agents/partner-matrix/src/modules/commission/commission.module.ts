import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { CommissionService } from './commission.service';
import { CommissionController } from './commission.controller';
import { DealService } from './deal.service';
import { CalculationScheduler } from './calculation.scheduler';
import { CommissionProcessor } from './commission.processor';
import { DailyStatsService } from './daily-stats.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'commission-calculation',
    }),
  ],
  controllers: [CommissionController],
  providers: [
    CommissionService,
    DealService,
    CalculationScheduler,
    CommissionProcessor,
    DailyStatsService,
  ],
  exports: [CommissionService, DealService, DailyStatsService],
})
export class CommissionModule {}
