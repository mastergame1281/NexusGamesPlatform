import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { startOfISOWeek, endOfISOWeek, getISOWeek, getISOWeekYear } from 'date-fns';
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
   * Format date as YYYY-MM-DD string.
   */
  private formatDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  /**
   * Daily: runs at midnight every day.
   * Calculates commissions using this week's activity (Mon 00:00 → now).
   * commissionPeriod = YYYY-Www (ISO week)
   */
  @Cron('0 0 * * *')
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants');
    const today = new Date();
    const weekStart = startOfISOWeek(today);
    const weekEnd = endOfISOWeek(today);
    const weekNum = getISOWeek(today);
    const weekYear = getISOWeekYear(today);
    const commissionPeriod = `${weekYear}-W${String(weekNum).padStart(2, '0')}`;
    const activityStartDate = this.formatDate(weekStart);
    const activityEndDate = this.formatDate(weekEnd);

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(
        `Processing daily calculations for ${tenantIds.length} tenants, ` +
        `week: ${commissionPeriod}, activity range: ${activityStartDate} → ${activityEndDate}`,
      );

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.queueBatchCalculation(
            tenantId,
            activityStartDate, // legacy activityPeriod field
            undefined,
            commissionPeriod,
            { activityStartDate, activityEndDate },
          );
          this.logger.log(`Tenant ${tenantId}: Queued daily commission for ${result.queued} affiliates, week: ${commissionPeriod}`);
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
