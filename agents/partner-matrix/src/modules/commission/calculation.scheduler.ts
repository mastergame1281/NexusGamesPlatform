import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { getISOWeek, getISOWeekYear } from 'date-fns';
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
   * Get affiliate IDs filtered by their calculationPeriod setting.
   * Checks both tier dealConfig.calculationPeriod and CommissionDeal.calculationPeriod.
   * Tier config takes priority over CommissionDeal.
   */
  private async getAffiliatesByCalculationPeriod(
    tenantId: string,
    calculationPeriod: string,
  ): Promise<string[]> {
    const affiliates = await this.prisma.affiliate.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: {
        id: true,
        tier: { select: { dealConfig: true } },
        deals: {
          where: { isActive: true },
          select: { calculationPeriod: true },
          take: 1,
        },
      },
    });

    return affiliates
      .filter((aff) => {
        // Tier config takes priority
        const tierConfig = aff.tier?.dealConfig as any;
        if (tierConfig?.calculationPeriod) {
          return tierConfig.calculationPeriod === calculationPeriod;
        }
        // Fall back to CommissionDeal.calculationPeriod
        if (aff.deals.length > 0) {
          return aff.deals[0].calculationPeriod === calculationPeriod;
        }
        // No config — default to MONTHLY
        return calculationPeriod === 'MONTHLY';
      })
      .map((aff) => aff.id);
  }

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
   * Monthly: runs at 23:00 on last day of month (before daily/weekly at midnight).
   * Finalizes previous month so carryover is available for next month's calculations.
   * commissionPeriod = YYYY-MM (same as activityPeriod for monthly)
   */
  @Cron('0 23 28-31 * *')
  async calculateMonthlyCommissions() {
    // Only run on the actual last day of the month
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (tomorrow.getDate() !== 1) {
      return; // Not the last day of the month
    }

    this.logger.log('Starting monthly commission calculation for all tenants');

    const activityPeriod = this.buildActivityPeriod(now);
    const commissionPeriod = activityPeriod; // YYYY-MM

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing monthly calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'MONTHLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, affiliateIds, commissionPeriod);
          this.logger.log(`Tenant ${tenantId}: Queued monthly commission for ${result.queued} affiliates, period: ${commissionPeriod}`);
        } catch (error) {
          this.logger.error(`Failed to queue monthly commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed monthly commission calculation', error);
    }
  }

  /**
   * Weekly: runs at midnight every Sunday.
   * Only processes affiliates with calculationPeriod = WEEKLY.
   * commissionPeriod = YYYY-Www (ISO week, e.g. 2026-W10)
   */
  @Cron('0 0 * * 0')
  async calculateWeeklyCommissions() {
    this.logger.log('Starting weekly commission calculation for all tenants');

    const today = new Date();
    const activityPeriod = this.buildActivityPeriod(today);
    const isoWeek = getISOWeek(today);
    const isoYear = getISOWeekYear(today);
    const commissionPeriod = `${isoYear}-W${String(isoWeek).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing weekly calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'WEEKLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, affiliateIds, commissionPeriod);
          this.logger.log(`Tenant ${tenantId}: Queued weekly commission for ${result.queued} affiliates, period: ${commissionPeriod}`);
        } catch (error) {
          this.logger.error(`Failed to queue weekly commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed weekly commission calculation', error);
    }
  }

  /**
   * Daily: runs at midnight every day.
   * Only processes affiliates with calculationPeriod = DAILY.
   * commissionPeriod = YYYY-MM-DD
   */
  @Cron('0 0 * * *')
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants');

    const today = new Date();
    const activityPeriod = this.buildActivityPeriod(today);
    const commissionPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'DAILY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, affiliateIds, commissionPeriod);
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
   * Biweekly: runs at midnight on the 1st and 16th of each month.
   * Only processes affiliates with calculationPeriod = BIWEEKLY.
   * commissionPeriod = YYYY-MM-H1 (days 1-15) or YYYY-MM-H2 (days 16-end)
   */
  @Cron('0 0 1,16 * *')
  async calculateBiweeklyCommissions() {
    this.logger.log('Starting biweekly commission calculation for all tenants');

    const today = new Date();
    const activityPeriod = this.buildActivityPeriod(today);
    const half = today.getDate() < 16 ? 'H1' : 'H2';
    const commissionPeriod = `${activityPeriod}-${half}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing biweekly calculations for ${tenantIds.length} tenants, period: ${commissionPeriod}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'BIWEEKLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, activityPeriod, affiliateIds, commissionPeriod);
          this.logger.log(`Tenant ${tenantId}: Queued biweekly commission for ${result.queued} affiliates, period: ${commissionPeriod}`);
        } catch (error) {
          this.logger.error(`Failed to queue biweekly commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed biweekly commission calculation', error);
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
