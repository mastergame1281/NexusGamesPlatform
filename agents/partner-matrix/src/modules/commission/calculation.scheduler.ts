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

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async calculateDailyCommissions() {
    this.logger.log('Starting daily commission calculation for all tenants');

    // Use YYYY-MM format to match how activities are stored via accumulateActivity()
    const today = new Date();
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

    try {
      // Get all distinct tenant IDs from active affiliates
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing daily calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.queueBatchCalculation(tenantId, period);
          this.logger.log(`Tenant ${tenantId}: Queued commission calculation for ${result.queued} affiliates`);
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
    const period = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;

    try {
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing weekly calculations for ${tenantIds.length} tenants, period: ${period}`);

      for (const tenantId of tenantIds) {
        try {
          // Weekly run applies negative carry forward settlement
          const result = await this.commissionService.queueBatchCalculation(tenantId, period, true);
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
      // Get all distinct tenant IDs from active affiliates
      const tenantIds = await this.getActiveTenantIds();

      this.logger.log(`Processing monthly calculations for ${tenantIds.length} tenants`);

      for (const tenantId of tenantIds) {
        try {
          const result = await this.commissionService.queueBatchCalculation(tenantId, period);
          this.logger.log(`Tenant ${tenantId}: Queued monthly commission calculation for ${result.queued} affiliates`);
        } catch (error) {
          this.logger.error(`Failed to queue monthly commission calculations for tenant ${tenantId}`, error);
        }
      }
    } catch (error) {
      this.logger.error('Failed to queue monthly commission calculations', error);
    }
  }
}
