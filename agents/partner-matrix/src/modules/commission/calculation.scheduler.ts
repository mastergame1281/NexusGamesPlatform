import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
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
   * Monthly: runs at 23:00 on last day of month (before daily/weekly at midnight).
   * Finalizes previous month so carryover is available for next month's calculations.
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

    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing monthly calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'MONTHLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued monthly commission for ${result.queued} affiliates, period: ${period}`);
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
   */
  @Cron('0 0 * * 0')
  async calculateWeeklyCommissions() {
    this.logger.log('Starting weekly commission calculation for all tenants');

    const today = new Date();
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing weekly calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'WEEKLY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued weekly commission for ${result.queued} affiliates, period: ${period}`);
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
   */
  @Cron('0 0 * * *')
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants');

    const today = new Date();
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();
      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          const affiliateIds = await this.getAffiliatesByCalculationPeriod(tenantId, 'DAILY');
          if (affiliateIds.length === 0) continue;

          const result = await this.commissionService.queueBatchCalculation(tenantId, period, affiliateIds);
          this.logger.log(`Tenant ${tenantId}: Queued daily commission for ${result.queued} affiliates, period: ${period}`);
        } catch (error) {
          this.logger.error(`Failed to queue daily commissions for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed daily commission calculation', error);
    }
  }
}
