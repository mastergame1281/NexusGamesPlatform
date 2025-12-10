import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { PayoutService } from './payout.service';

@Injectable()
export class PayoutScheduler {
  private readonly logger = new Logger(PayoutScheduler.name);

  constructor(
    private payoutService: PayoutService,
    private config: ConfigService,
    private prisma: PrismaService,
  ) {}

  /**
   * Get distinct tenant IDs from affiliates with pending payments
   */
  private async getActiveTenantIds(): Promise<string[]> {
    const result = await this.prisma.affiliate.findMany({
      where: { status: 'ACTIVE' },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });
    return result.map(r => r.tenantId);
  }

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

    this.logger.log('Starting daily payout processing for all tenants...');

    try {
      // Get all distinct tenant IDs from active affiliates
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing payouts for ${tenantIds.length} tenants`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.payoutService.processPendingPayouts(tenantId);
          this.logger.log(
            `Tenant ${tenantId}: ${result.processed} payouts processed, ${result.failed} failed`,
          );
        } catch (error) {
          this.logger.error(`Error processing payouts for tenant ${tenantId}:`, error);
        }
      }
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

    this.logger.log('Generating weekly payout summary for all tenants...');

    try {
      // Get all distinct tenant IDs from active affiliates
      const tenantIds = await this.getActiveTenantIds();

      for (const tenantId of tenantIds) {
        try {
          await this.payoutService.generateWeeklySummary(tenantId);
          this.logger.log(`Weekly payout summary generated for tenant ${tenantId}`);
        } catch (error) {
          this.logger.error(`Error generating weekly summary for tenant ${tenantId}:`, error);
        }
      }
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

    this.logger.log('Retrying failed payouts for all tenants...');

    try {
      // Get all distinct tenant IDs from active affiliates
      const tenantIds = await this.getActiveTenantIds();

      for (const tenantId of tenantIds) {
        try {
          const result = await this.payoutService.retryFailedPayouts(tenantId);
          this.logger.log(`Tenant ${tenantId}: ${result.retried} payouts retried, ${result.succeeded} succeeded`);
        } catch (error) {
          this.logger.error(`Error retrying failed payouts for tenant ${tenantId}:`, error);
        }
      }
    } catch (error) {
      this.logger.error('Error retrying failed payouts:', error);
    }
  }
}
