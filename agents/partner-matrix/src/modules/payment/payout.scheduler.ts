import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PayoutService } from './payout.service';

@Injectable()
export class PayoutScheduler {
  private readonly logger = new Logger(PayoutScheduler.name);

  constructor(
    private payoutService: PayoutService,
    private config: ConfigService,
  ) {}

  /**
   * Run daily payout processing at configurable time
   * Default: Every day at 2 AM
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async processDailyPayouts() {
    const enabled = this.config.get('payout.autoProcessEnabled', true);
    if (!enabled) {
      this.logger.log('Automated payout processing is disabled');
      return;
    }

    this.logger.log('Starting daily payout processing...');

    try {
      const result = await this.payoutService.processPendingPayouts();
      this.logger.log(
        `Daily payout processing completed: ${result.processed} payouts processed, ${result.failed} failed`,
      );
    } catch (error) {
      this.logger.error('Error during daily payout processing:', error);
    }
  }

  /**
   * Weekly summary report (every Monday at 9 AM)
   */
  @Cron('0 9 * * 1')
  async sendWeeklySummary() {
    const enabled = this.config.get('payout.weeklySummaryEnabled', true);
    if (!enabled) {
      return;
    }

    this.logger.log('Generating weekly payout summary...');

    try {
      await this.payoutService.generateWeeklySummary();
      this.logger.log('Weekly payout summary generated');
    } catch (error) {
      this.logger.error('Error generating weekly summary:', error);
    }
  }

  /**
   * Retry failed payouts (every 6 hours)
   */
  @Cron('0 */6 * * *')
  async retryFailedPayouts() {
    const enabled = this.config.get('payout.retryEnabled', true);
    if (!enabled) {
      return;
    }

    this.logger.log('Retrying failed payouts...');

    try {
      const result = await this.payoutService.retryFailedPayouts();
      this.logger.log(`Retry completed: ${result.retried} payouts retried, ${result.succeeded} succeeded`);
    } catch (error) {
      this.logger.error('Error retrying failed payouts:', error);
    }
  }
}
