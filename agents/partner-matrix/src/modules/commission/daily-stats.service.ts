import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DailyStatsService {
  private readonly logger = new Logger(DailyStatsService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Aggregate daily stats for all active affiliates for a given date.
   * Idempotent — safe to re-run (upserts by affiliateId+date).
   */
  async aggregateForDate(date: Date): Promise<{ processed: number; errors: number }> {
    const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const dateStr = dateOnly.toISOString().slice(0, 10); // YYYY-MM-DD
    const periodMonth = dateStr.slice(0, 7); // YYYY-MM for PlayerActivity lookup

    // Use 1st of month as the canonical date since player_activities are monthly buckets.
    // This prevents duplicate rows when the scheduler runs on different days of the same month.
    const monthStartDate = new Date(date.getFullYear(), date.getMonth(), 1);

    this.logger.log(`Aggregating daily stats for ${dateStr} (period ${periodMonth})`);

    // Get all active affiliates with their tier config
    const affiliates = await this.prisma.affiliate.findMany({
      where: { status: 'ACTIVE' },
      include: { tier: true },
    });

    let processed = 0;
    let errors = 0;

    for (const affiliate of affiliates) {
      try {
        await this.aggregateForAffiliate(affiliate, monthStartDate, periodMonth);
        processed++;
      } catch (error) {
        this.logger.error(
          `Failed to aggregate stats for affiliate ${affiliate.id}: ${error}`,
        );
        errors++;
      }
    }

    this.logger.log(
      `Daily stats aggregation complete: ${processed} processed, ${errors} errors`,
    );
    return { processed, errors };
  }

  private async aggregateForAffiliate(
    affiliate: any,
    date: Date,
    periodMonth: string,
  ): Promise<void> {
    const dealConfig = (affiliate.tier?.dealConfig as any) || {};
    const deductions = dealConfig.deductions || {};

    // Query player activities for this affiliate in the month.
    // Uses startsWith to match both YYYY-MM (legacy monthly) and YYYY-MM-DD (new daily) buckets.
    const activities = await this.prisma.playerActivity.aggregate({
      where: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        period: { startsWith: periodMonth },
      },
      _sum: {
        totalBets: true,
        totalWins: true,
        depositAmount: true,
        bonusAmount: true,
        chargebackAmount: true,
        betCount: true,
      },
      _count: { playerId: true },
    });

    const turnover = Number(activities._sum?.totalBets || 0);
    const totalWins = Number(activities._sum?.totalWins || 0);
    const ggr = turnover - totalWins; // Authoritative GGR from bets-wins
    const playerCount = activities._count?.playerId || 0;
    const betCount = Number(activities._sum?.betCount || 0);

    // Apply deductions only when GGR > 0
    let platformFee = 0;
    let paymentFee = 0;
    let jackpotFee = 0;
    let providerRoyalty = 0;
    let taxFee = 0;
    let licensingFee = 0;
    let depositBonusDeductionAmt = 0;
    let bonusDeductionAmt = 0;
    let chargebackDeductionAmt = 0;

    if (ggr > 0) {
      platformFee = ggr * (deductions.platformFeePercentage || 0) / 100;
      paymentFee = ggr * (deductions.paymentProcessingPercentage || 0) / 100;
      jackpotFee = ggr * (deductions.jackpotContributionPercentage || 0) / 100;
      providerRoyalty = ggr * (deductions.providerRoyaltyPercentage || 0) / 100;
      taxFee = ggr * (deductions.taxPercentage || 0) / 100;
      licensingFee = ggr * (deductions.licensingFeePercentage || 0) / 100;

      if (deductions.depositBonusPercentage) {
        const totalDeposits = Number(activities._sum?.depositAmount || 0);
        depositBonusDeductionAmt = totalDeposits * (deductions.depositBonusPercentage / 100);
      }
      if (deductions.bonusDeduction) {
        bonusDeductionAmt = Number(activities._sum?.bonusAmount || 0);
      }
      if (deductions.chargebackDeduction) {
        chargebackDeductionAmt = Number(activities._sum?.chargebackAmount || 0);
      }
    }

    const totalDeductions = platformFee + paymentFee + jackpotFee +
      providerRoyalty + taxFee + licensingFee +
      depositBonusDeductionAmt + bonusDeductionAmt + chargebackDeductionAmt;
    const netRevenue = ggr - totalDeductions;

    // Get commission data for this affiliate in this period
    const commissionData = await this.prisma.commission.aggregate({
      where: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        period: { startsWith: periodMonth },
      },
      _sum: {
        commissionAmount: true,
        carryoverAmount: true,
      },
    });

    const commission = Number(commissionData._sum?.commissionAmount || 0);
    const carryover = Number(commissionData._sum?.carryoverAmount || 0);

    // Round all values to 2 decimal places
    const round2 = (n: number) => Math.round(n * 100) / 100;

    // Upsert daily stats
    await this.prisma.affiliateDailyStat.upsert({
      where: {
        affiliateId_date: {
          affiliateId: affiliate.id,
          date,
        },
      },
      create: {
        tenantId: affiliate.tenantId,
        affiliateId: affiliate.id,
        date,
        turnover: round2(turnover),
        totalWins: round2(totalWins),
        ggr: round2(ggr),
        playerCount,
        betCount,
        platformFee: round2(platformFee),
        paymentFee: round2(paymentFee),
        jackpotFee: round2(jackpotFee),
        providerRoyalty: round2(providerRoyalty),
        taxFee: round2(taxFee),
        licensingFee: round2(licensingFee),
        depositBonusDeduction: round2(depositBonusDeductionAmt),
        bonusDeduction: round2(bonusDeductionAmt),
        chargebackDeduction: round2(chargebackDeductionAmt),
        totalDeductions: round2(totalDeductions),
        netRevenue: round2(netRevenue),
        commission: round2(commission),
        carryover: round2(carryover),
      },
      update: {
        turnover: round2(turnover),
        totalWins: round2(totalWins),
        ggr: round2(ggr),
        playerCount,
        betCount,
        platformFee: round2(platformFee),
        paymentFee: round2(paymentFee),
        jackpotFee: round2(jackpotFee),
        providerRoyalty: round2(providerRoyalty),
        taxFee: round2(taxFee),
        licensingFee: round2(licensingFee),
        depositBonusDeduction: round2(depositBonusDeductionAmt),
        bonusDeduction: round2(bonusDeductionAmt),
        chargebackDeduction: round2(chargebackDeductionAmt),
        totalDeductions: round2(totalDeductions),
        netRevenue: round2(netRevenue),
        commission: round2(commission),
        carryover: round2(carryover),
      },
    });
  }
}
