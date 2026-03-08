import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { CommissionService } from './commission.service';

@Injectable()
export class CalculationScheduler {
  private readonly logger = new Logger(CalculationScheduler.name);

  constructor(
    private commissionService: CommissionService,
    private prisma: PrismaService,
  ) {}

  /**
   * Get distinct tenant IDs from active affiliates
   * This allows schedulers to process all tenants without a separate tenant table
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
   * Get affiliate IDs filtered by their tier's calculationPeriod.
   * Affiliates without a tier or without a calculationPeriod are treated as MONTHLY (default).
   */
  private async getAffiliateIdsByPeriod(tenantId: string, calculationPeriod: string): Promise<string[]> {
    const affiliates = await this.prisma.affiliate.findMany({
      where: { tenantId, status: 'ACTIVE' },
      select: { id: true, tier: { select: { dealConfig: true } } },
    });

    return affiliates
      .filter((a) => {
        const tierPeriod = (a.tier?.dealConfig as any)?.calculationPeriod || 'MONTHLY';
        return tierPeriod.toUpperCase() === calculationPeriod.toUpperCase();
      })
      .map((a) => a.id);
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants');

    const today = new Date();
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          // Only queue for affiliates with DAILY calculation period
          const affiliateIds = await this.getAffiliateIdsByPeriod(tenantId, 'DAILY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, false, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued daily commission calculation for ${result.queued} affiliates`);
        } catch (error) {
          this.logger.error(`Failed to queue commission calculations for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed to queue commission calculations', error);
    }
  }

  @Cron('0 0 * * 0') // Every Sunday at midnight
  async calculateWeeklyCommissions() {
    this.logger.log('Starting weekly commission calculation (with carryover settlement) for all tenants');

    const today = new Date();
    // Use ISO week format for weekly period
    const weekNumber = this.getISOWeekNumber(today);
    const period = `${today.getFullYear()}-W${String(weekNumber).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing weekly calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          // Only queue for affiliates with WEEKLY calculation period
          const affiliateIds = await this.getAffiliateIdsByPeriod(tenantId, 'WEEKLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, true, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued weekly commission calculation for ${result.queued} affiliates (carryover: true)`);
        } catch (error) {
          this.logger.error(`Failed to queue weekly commission calculations for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed to queue weekly commission calculations', error);
    }
  }

  @Cron('0 0 1 * *') // First day of each month
  async calculateMonthlyCommissions() {
    this.logger.log('Starting monthly commission calculation for all tenants');

    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    const period = `${lastMonth.getFullYear()}-${String(lastMonth.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing monthly calculations for ${tenantIds.length} tenants`);

      for (const tenantId of tenantIds) {
        try {
          // Only queue for affiliates with MONTHLY calculation period
          const affiliateIds = await this.getAffiliateIdsByPeriod(tenantId, 'MONTHLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, false, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued monthly commission calculation for ${result.queued} affiliates`);
        } catch (error) {
          this.logger.error(`Failed to queue monthly commission calculations for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed to queue monthly commission calculations', error);
    }
  }

  private getISOWeekNumber(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  }
}
