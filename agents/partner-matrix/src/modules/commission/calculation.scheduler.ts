import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { CommissionService } from './commission.service';
import { DailyStatsService } from './daily-stats.service';

@Injectable()
export class CalculationScheduler {
  private readonly logger = new Logger(CalculationScheduler.name);

  constructor(
    private commissionService: CommissionService,
    private prisma: PrismaService,
    private dailyStatsService: DailyStatsService,
  ) {}

  /**
   * Get distinct tenant IDs from active affiliates
   */
  private async getActiveTenantIds(): Promise<string[]> {
    const result = await this.prisma.affiliate.findMany({
      where: { status: 'ACTIVE' },
      select: { tenantId: true },
      distinct: ['tenantId'],
    });
    return result.map((r) => r.tenantId);
  }

  /**
   * Build the YYYY-MM activity period string for a given date.
   */
  private buildActivityPeriod(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
  }

  /**
   * Daily: runs at midnight every day.
   * Calculates commissions for ALL active affiliates (no period filtering).
   * commissionPeriod = YYYY-MM-DD
   */
  @Cron('0 0 * * *')
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants (all affiliates)');
    const today = new Date();
    const activityPeriod = this.buildActivityPeriod(today);
    const commissionPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, undefined, commissionPeriod);
          this.logger.log(`Tenant ${tenantId}: Queued daily commission for ${result.queued} affiliates, period: ${commissionPeriod}`);
        } catch (error) {
          this.logger.error(`Failed to queue daily commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed daily commission calculation', error);
    }
  }

  /**
   * Weekly settlement: runs at 00:30 every Monday.
   * Settles the previous week's (Mon-Sun) accumulated commissions.
   */
  @Cron('30 0 * * 1')
  async settleWeeklyCommissions() {
    this.logger.log('Starting weekly commission settlement for all tenants');
    const today = new Date();
    const sundayEnd = new Date(today);
    sundayEnd.setDate(sundayEnd.getDate() - 1);

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing weekly settlement for ${tenantIds.length} tenants`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.settleWeek(tenantId, sundayEnd);
          this.logger.log(`Tenant ${tenantId}: Settled ${result.settled} affiliates, total: ${result.totalAmount}`);
        } catch (error) {
          this.logger.error(`Failed weekly settlement for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed weekly commission settlement', error);
    }
  }

  /**
   * Daily stats aggregation — runs at 00:30 UTC.
   * Aggregates yesterday's data into affiliate_daily_stats for dashboard display.
   * Runs at 00:30 (not 00:00) to avoid race with daily commission cron.
   */
  @Cron('30 0 * * *')
  async aggregateDailyStats() {
    this.logger.log('Starting daily stats aggregation cron');
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const result = await this.dailyStatsService.aggregateForDate(yesterday);
    this.logger.log(`Daily stats cron complete: ${result.processed} affiliates, ${result.errors} errors`);
  }
}
