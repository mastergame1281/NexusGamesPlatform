import { Processor, Process, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { PrismaService } from '../../prisma/prisma.service';
import { CommissionEngineService } from './commission-engine.service';

interface CommissionJobData {
  tenantId: string;
  affiliateId: string;
  period: string;
}

@Processor('commission-calculation')
export class CommissionProcessor {
  private readonly logger = new Logger(CommissionProcessor.name);

  constructor(
    private prisma: PrismaService,
    private commissionEngine: CommissionEngineService,
  ) {}

  @Process('calculate-affiliate')
  async handleCalculateAffiliate(job: Job<CommissionJobData>) {
    const { tenantId, affiliateId, period } = job.data;

    this.logger.log(`Processing commission for affiliate ${affiliateId} in tenant ${tenantId} for period ${period}`);

    try {
      // Get affiliate with tier
      const affiliate = await this.prisma.affiliate.findFirst({
        where: { id: affiliateId, tenantId },
        include: { tier: true },
      });

      if (!affiliate) {
        this.logger.warn(`Affiliate ${affiliateId} not found in tenant ${tenantId}`);
        return { success: false, reason: 'Affiliate not found' };
      }

      if (!affiliate.tier) {
        this.logger.warn(`No tier assigned to affiliate ${affiliateId}`);
        return { success: false, reason: 'No tier assigned' };
      }

      const dealConfig = affiliate.tier.dealConfig as {
        dealType: string;
        revSharePercentage?: number;
        cpaAmount?: number;
        currency?: string;
        calculationPeriod?: string;
        negativeCarryover?: boolean;
        deductions?: {
          bonusDeduction?: boolean;
          chargebackDeduction?: boolean;
          paymentProcessingFee?: boolean;
          platformFeePercentage?: number;
          paymentProcessingPercentage?: number;
        };
      };

      if (!dealConfig) {
        this.logger.warn(`No deal config in tier ${affiliate.tier.name}`);
        return { success: false, reason: 'No deal config' };
      }

      // Get player activities for this affiliate and period
      const activities = await this.prisma.playerActivity.findMany({
        where: {
          tenantId,
          affiliateId,
          period,
        },
      });

      if (activities.length === 0) {
        this.logger.debug(`No activities found for affiliate ${affiliateId} in period ${period}`);
        return { success: true, commissions: 0 };
      }

      // Aggregate totals
      const totals = activities.reduce(
        (acc, act) => ({
          totalBets: acc.totalBets + Number(act.totalBets),
          totalWins: acc.totalWins + Number(act.totalWins),
          netRevenue: acc.netRevenue + Number(act.netRevenue),
          playerCount: acc.playerCount + 1,
        }),
        { totalBets: 0, totalWins: 0, netRevenue: 0, playerCount: 0 },
      );

      // Skip if no revenue to calculate
      if (totals.netRevenue === 0 && dealConfig.dealType !== 'CPA') {
        this.logger.debug(`No net revenue for affiliate ${affiliateId} in period ${period}`);
        return { success: true, commissions: 0 };
      }

      // Calculate gross and net revenue with deductions
      let grossRevenue = totals.netRevenue;
      let deductionsTotal = 0;

      if (dealConfig.deductions) {
        const { platformFeePercentage = 0, paymentProcessingPercentage = 0 } = dealConfig.deductions;
        const platformFee = grossRevenue * (platformFeePercentage / 100);
        const processingFee = grossRevenue * (paymentProcessingPercentage / 100);
        deductionsTotal = platformFee + processingFee;
      }

      const netRevenue = grossRevenue - deductionsTotal;

      // Calculate commission based on deal type
      let commissionAmount = 0;
      let commissionRate = 0;
      let commissionType = dealConfig.dealType;

      switch (dealConfig.dealType) {
        case 'REVENUE_SHARE':
          commissionRate = dealConfig.revSharePercentage || 0;
          commissionAmount = netRevenue * (commissionRate / 100);
          break;

        case 'CPA':
          // CPA is handled separately on registration/FTD events
          commissionAmount = 0;
          break;

        case 'HYBRID':
          // Both rev share and CPA
          commissionRate = dealConfig.revSharePercentage || 0;
          commissionAmount = netRevenue * (commissionRate / 100);
          break;

        case 'TURNOVER':
          commissionRate = dealConfig.revSharePercentage || 0;
          commissionAmount = totals.totalBets * (commissionRate / 100);
          break;

        default:
          this.logger.warn(`Unknown deal type: ${dealConfig.dealType}`);
          return { success: false, reason: 'Unknown deal type' };
      }

      // Handle negative carryover
      let carryoverAmount = 0;
      if (dealConfig.negativeCarryover && commissionAmount < 0) {
        carryoverAmount = Math.abs(commissionAmount);
        commissionAmount = 0;
      }

      // Skip creating commission if amount is 0 or negative
      if (commissionAmount <= 0) {
        this.logger.debug(`No commission to record for affiliate ${affiliateId} (amount: ${commissionAmount})`);
        return { success: true, commissions: 0, carryover: carryoverAmount };
      }

      // Get a representative player for the commission record
      const firstActivity = activities[0];

      // Check for existing commission for this period
      const existingCommission = await this.prisma.commission.findFirst({
        where: {
          tenantId,
          affiliateId,
          period,
          commissionType,
        },
      });

      if (existingCommission) {
        // Update existing commission
        await this.prisma.commission.update({
          where: { id: existingCommission.id },
          data: {
            grossRevenue,
            netRevenue,
            deductions: deductionsTotal,
            commissionRate,
            commissionAmount,
            carryoverAmount,
            updatedAt: new Date(),
          },
        });

        this.logger.log(`Updated commission ${existingCommission.id} for affiliate ${affiliateId}: ${commissionAmount}`);
      } else {
        // Create new commission
        await this.prisma.commission.create({
          data: {
            tenantId,
            affiliateId,
            playerId: firstActivity.playerId,
            calculationDate: new Date(),
            period,
            commissionType,
            grossRevenue,
            netRevenue,
            deductions: deductionsTotal,
            commissionRate,
            commissionAmount,
            currency: dealConfig.currency || 'BDT',
            productBreakdown: {
              totalBets: totals.totalBets,
              totalWins: totals.totalWins,
              playerCount: totals.playerCount,
            },
            status: 'PENDING',
            carryoverAmount,
          },
        });

        this.logger.log(`Created commission for affiliate ${affiliateId}: ${commissionAmount} ${dealConfig.currency || 'BDT'}`);
      }

      return {
        success: true,
        commissions: 1,
        amount: commissionAmount,
        currency: dealConfig.currency || 'BDT',
      };
    } catch (error) {
      this.logger.error(`Failed to calculate commission for affiliate ${affiliateId}`, error);
      throw error;
    }
  }

  @OnQueueActive()
  onActive(job: Job<CommissionJobData>) {
    this.logger.debug(`Processing job ${job.id} for affiliate ${job.data.affiliateId}`);
  }

  @OnQueueCompleted()
  onCompleted(job: Job<CommissionJobData>, result: any) {
    this.logger.debug(`Completed job ${job.id}: ${JSON.stringify(result)}`);
  }

  @OnQueueFailed()
  onFailed(job: Job<CommissionJobData>, err: Error) {
    this.logger.error(`Failed job ${job.id} for affiliate ${job.data.affiliateId}: ${err.message}`);
  }
}
