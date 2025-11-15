import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CommissionService } from './commission.service';

@Injectable()
export class CalculationScheduler {
  private readonly logger = new Logger(CalculationScheduler.name);

  constructor(private commissionService: CommissionService) {}

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation');

    const today = new Date();
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    try {
      const result = await this.commissionService.queueBatchCalculation(period);
      this.logger.log(`Queued commission calculation for ${result.queued} affiliates`);
    } catch (error) {
      this.logger.error('Failed to queue commission calculations', error);
    }
  }

  @Cron('0 0 1 * *') // First day of each month
  async calculateMonthlyCommissions() {
    this.logger.log('Starting monthly commission calculation');

    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    const period = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

    try {
      const result = await this.commissionService.queueBatchCalculation(period);
      this.logger.log(`Queued monthly commission calculation for ${result.queued} affiliates`);
    } catch (error) {
      this.logger.error('Failed to queue monthly commission calculations', error);
    }
  }
}
