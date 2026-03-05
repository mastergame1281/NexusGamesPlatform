import { Processor, Process, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  applyDeductions as calcDeductions,
  calcRevShare,
  calcTurnover,
  calcCustom,
  calcProductCommission,
  DeductionConfig,
  ProductData,
  ProductRates,
} from './commission-calc';

interface CommissionJobData {
  tenantId: string;
  affiliateId: string;
  period: string; // kept for backwards compatibility (manual/API triggers)
  activityPeriod?: string; // YYYY-MM — used for PlayerActivity queries
  commissionPeriod?: string; // granular key (YYYY-Www / YYYY-MM-DD / YYYY-MM-H1|H2 / YYYY-MM)
}

interface DealConfig {
  dealType: string;
  revSharePercentage?: number;
  turnoverPercentage?: number;
  cpaAmount?: number;
  currency?: string;
  calculationPeriod?: string;
  negativeCarryover?: boolean;
  holdbackDays?: number; // Days before commission becomes available
  highRollerExclusion?: boolean;
  highRollerThreshold?: number;
  minPayoutAmount?: number;
  baseCurrency?: string;
  fxConversionTiming?: 'PER_TRANSACTION' | 'PERIOD_END';
  deductions?: {
    bonusDeduction?: boolean;
    chargebackDeduction?: boolean;
    paymentProcessingFee?: boolean;
    platformFeePercentage?: number;
    paymentProcessingPercentage?: number;
    jackpotContributionPercentage?: number;
    providerRoyaltyPercentage?: number;
    taxPercentage?: number;
    licensingFeePercentage?: number;
  };
  productRates?: {
    casino?: number;
    sports?: number;
    liveCasino?: number;
    poker?: number;
    other?: number;
  };
}

interface ProductBreakdown {
  totalBets: number;
  totalWins: number;
  playerCount: number;
  bonusAmount: number;
  chargebackAmount: number;
  // Product-specific breakdown
  casino: { bets: number; wins: number; ngr: number };
  sports: { bets: number; wins: number; ngr: number };
  liveCasino: { bets: number; wins: number; ngr: number };
  other: { bets: number; wins: number; ngr: number };
}

@Processor('commission-calculation')
export class CommissionProcessor {
  private readonly logger = new Logger(CommissionProcessor.name);

  constructor(
    private prisma: PrismaService,
  ) {}

  @Process('calculate-affiliate')
  async handleCalculateAffiliate(job: Job<CommissionJobData>) {
    const { tenantId, affiliateId, period } = job.data;
    // activityPeriod is a period prefix for PlayerActivity lookups (YYYY-MM or YYYY-MM-DD).
    // commissionPeriod is the granular key stored on commission records (e.g. YYYY-Www).
    // When activityStartDate/activityEndDate are provided, they scope to exact date range (weekly).
    // Legacy jobs without these fields fall back to period for both.
    const activityPeriod = job.data.activityPeriod || period;
    const commissionPeriod = job.data.commissionPeriod || period;

    this.logger.log(`Processing commission for affiliate ${affiliateId} in tenant ${tenantId} for period ${commissionPeriod} (activity: ${activityPeriod})`);

    try {
      // Get affiliate with tier and active deals (fallback)
      const affiliate = await this.prisma.affiliate.findFirst({
        where: { id: affiliateId, tenantId },
        include: {
          tier: true,
          deals: { where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });

      if (!affiliate) {
        this.logger.warn(`Affiliate ${affiliateId} not found in tenant ${tenantId}`);
        return { success: false, reason: 'Affiliate not found' };
      }

      // Resolve deal config: tier first, then custom CommissionDeal fallback
      let dealConfig: DealConfig;

      if (affiliate.tier?.dealConfig) {
        dealConfig = affiliate.tier.dealConfig as unknown as DealConfig;
      } else if (affiliate.deals && affiliate.deals.length > 0) {
        const deal = affiliate.deals[0];
        dealConfig = {
          dealType: deal.dealType,
          revSharePercentage: deal.revSharePercentage ? Number(deal.revSharePercentage) : undefined,
          cpaAmount: deal.cpaAmount ? Number(deal.cpaAmount) : undefined,
          currency: deal.currency,
          negativeCarryover: deal.negativeCarryover,
          holdbackDays: (deal.terms as any)?.holdbackDays || 0,
          highRollerExclusion: deal.highRollerExclusion,
          highRollerThreshold: deal.highRollerThreshold ? Number(deal.highRollerThreshold) : undefined,
          deductions: deal.deductions as DealConfig['deductions'] || undefined,
          productRates: deal.useProductRates ? deal.productRates as DealConfig['productRates'] : undefined,
        };
        this.logger.log(`Using custom deal ${deal.id} for affiliate ${affiliateId} (no tier assigned)`);
      } else {
        this.logger.warn(`No tier or active deal for affiliate ${affiliateId}`);
        return { success: false, reason: 'No tier or active deal' };
      }

      // Get player activities for this affiliate and period.
      // activityPeriod can be YYYY-MM (monthly, legacy) or YYYY-MM-DD (daily, new).
      // Use startsWith to match both: "2026-03" matches "2026-03", "2026-03-01", "2026-03-15", etc.
      // For weekly scoping, job.data may include startDate/endDate for precise date ranges.
      const activityStartDate = (job.data as any).activityStartDate;
      const activityEndDate = (job.data as any).activityEndDate;

      const activities = await this.prisma.playerActivity.findMany({
        where: {
          tenantId,
          affiliateId,
          ...(activityStartDate && activityEndDate
            ? { period: { gte: activityStartDate, lte: activityEndDate } }
            : { period: { startsWith: activityPeriod } }),
        },
      });

      if (activities.length === 0) {
        this.logger.debug(`No activities found for affiliate ${affiliateId} in activity period ${activityPeriod}`);
        return { success: true, commissions: 0 };
      }

      // High-roller exclusion: filter out players whose totalBets exceed threshold
      let filteredActivities = activities;
      if (dealConfig.highRollerExclusion && dealConfig.highRollerThreshold) {
        const threshold = Number(dealConfig.highRollerThreshold);
        filteredActivities = activities.filter(act => Number(act.totalBets) <= threshold);
        const excluded = activities.length - filteredActivities.length;
        if (excluded > 0) {
          this.logger.log(`Excluded ${excluded} high-roller player(s) (threshold: ${threshold}) for affiliate ${affiliateId}`);
        }
      }

      // Aggregate totals with product breakdown
      const totals = filteredActivities.reduce(
        (acc, act) => ({
          totalBets: acc.totalBets + Number(act.totalBets),
          totalWins: acc.totalWins + Number(act.totalWins),
          netRevenue: acc.netRevenue + Number(act.netRevenue),
          playerCount: acc.playerCount + 1,
        }),
        { totalBets: 0, totalWins: 0, netRevenue: 0, playerCount: 0 },
      );

      // GGR safety net: recalculate from raw bets/wins and compare against accumulated netRevenue.
      // If they diverge by more than 0.01 (e.g. due to pre-existing race-condition corruption),
      // log a warning and use the recalculated value as the authoritative GGR.
      const recalculatedGGR = totals.totalBets - totals.totalWins;
      if (Math.abs(recalculatedGGR - totals.netRevenue) > 0.01) {
        this.logger.warn(
          `GGR mismatch for affiliate ${affiliateId}: accumulated netRevenue=${totals.netRevenue}, ` +
            `recalculated GGR (totalBets - totalWins)=${recalculatedGGR}. Using recalculated value.`,
        );
        totals.netRevenue = recalculatedGGR;
      }

      // FX conversion: convert to deal's base currency if needed
      let fxRate = 1;
      if (dealConfig.baseCurrency) {
        const tenantConfig = await this.prisma.tenantAffiliateConfig.findUnique({ where: { tenantId } });
        const rates = (tenantConfig as any)?.exchangeRates as Record<string, Record<string, number>> | null;
        const activityCurrency = dealConfig.currency || 'BDT';
        if (rates && activityCurrency !== dealConfig.baseCurrency) {
          fxRate = rates[activityCurrency]?.[dealConfig.baseCurrency] || 1;
          if (fxRate !== 1) {
            totals.totalBets *= fxRate;
            totals.totalWins *= fxRate;
            totals.netRevenue *= fxRate;
            this.logger.debug(`Applied FX rate ${fxRate} (${activityCurrency} -> ${dealConfig.baseCurrency}) for affiliate ${affiliateId}`);
          }
        }
      }

      // Get bonus data for affiliated players in this period
      // This would ideally come from bonus-engine via Kafka, stored in a bonus tracking table
      // For now, estimate from player attributions or use 0 if not tracked
      const bonusData = await this.getBonusDataForPeriod(tenantId, affiliateId, activityPeriod);
      const chargebackData = await this.getChargebackDataForPeriod(tenantId, affiliateId, activityPeriod);
      const depositData = await this.getDepositDataForPeriod(tenantId, affiliateId, activityPeriod);

      // Get product breakdown (casino vs sports vs other)
      const productData = await this.getProductBreakdown(tenantId, affiliateId, activityPeriod);

      // Skip if no revenue to calculate
      if (totals.netRevenue === 0 && dealConfig.dealType !== 'CPA') {
        this.logger.debug(`No net revenue for affiliate ${affiliateId} in period ${period}`);
        return { success: true, commissions: 0 };
      }

      // Calculate gross and net revenue with deductions
      // Note: PlayerActivity.netRevenue stores GGR (bets - wins), not NGR.
      // We call it grossRevenue here, then derive actual netRevenue after deductions.
      let grossRevenue = totals.netRevenue;

      // Apply deductions via pure function (only when GGR > 0, enforced inside calcDeductions)
      let deductionsResult = { netRevenue: grossRevenue, totalDeductions: 0, breakdown: {
        platformFee: 0, processingFee: 0, jackpotFee: 0, providerRoyalty: 0,
        taxFee: 0, licensingFee: 0, depositBonusDeduction: 0, bonusDeduction: 0, chargebackDeduction: 0,
      }};

      if (dealConfig.deductions && grossRevenue > 0) {
        deductionsResult = calcDeductions(
          grossRevenue,
          dealConfig.deductions as DeductionConfig,
          bonusData.totalBonus,
          chargebackData.totalChargeback,
          depositData.totalDeposits,
        );
      }

      const netRevenue = deductionsResult.netRevenue;
      const deductionsTotal = deductionsResult.totalDeductions;
      const bonusDeduction = deductionsResult.breakdown.bonusDeduction;
      const depositBonusDeduction = deductionsResult.breakdown.depositBonusDeduction;
      const chargebackDeduction = deductionsResult.breakdown.chargebackDeduction;
      const jackpotFee = deductionsResult.breakdown.jackpotFee;
      const providerRoyalty = deductionsResult.breakdown.providerRoyalty;
      const taxFee = deductionsResult.breakdown.taxFee;
      const licensingFee = deductionsResult.breakdown.licensingFee;

      // Retrieve previous negative carryover (stored as full net revenue, not commission amount)
      let previousCarryover = 0;
      if (dealConfig.negativeCarryover) {
        previousCarryover = await this.getCarryover(affiliateId, period, tenantId);
        if (previousCarryover !== 0) {
          this.logger.debug(`Retrieved carryover ${previousCarryover} for affiliate ${affiliateId}`);
        }
      }

      // Calculate commission based on deal type
      let commissionAmount = 0;
      let commissionRate = 0;
      let commissionType = dealConfig.dealType;

      // When net revenue is negative, no commission is earned and the full
      // negative net revenue carries forward (not a percentage of it).
      // The affiliate must generate enough positive GGR in future periods
      // to cover the full deficit before earning commission again.
      let carryoverAmount = 0;

      // Apply previous carryover at net revenue level first
      let adjustedNetRevenue = netRevenue + previousCarryover;

      if (adjustedNetRevenue <= 0 && dealConfig.negativeCarryover && dealConfig.dealType !== 'CPA') {
        // Full negative balance carries forward — no commission earned
        carryoverAmount = adjustedNetRevenue;
        commissionAmount = 0;
        commissionRate = dealConfig.revSharePercentage || 0;
        this.logger.debug(
          `Negative adjusted net revenue ${adjustedNetRevenue} for affiliate ${affiliateId} — full amount carries forward`,
        );
      } else {
        // Positive (or non-carryover) path: calculate commission normally
        // Check for product-specific rates
        const hasProductRates = dealConfig.productRates && Object.keys(dealConfig.productRates).length > 0;

        // Deduction ratio: used to scale product-level commission proportionally
        const deductionRatio = grossRevenue > 0 ? netRevenue / grossRevenue : 1;

        // Use adjustedNetRevenue (with carryover applied) for commission calculation
        const commissionableRevenue = dealConfig.negativeCarryover ? adjustedNetRevenue : netRevenue;

        switch (dealConfig.dealType) {
          case 'REVENUE_SHARE':
            if (hasProductRates) {
              // Calculate commission per product, then apply deductions proportionally
              const rawProductCommission = calcProductCommission(
                productData as unknown as ProductData,
                dealConfig.productRates as unknown as ProductRates,
              );
              // Scale by carryover-adjusted ratio if carryover was applied
              const carryoverAdjustment = previousCarryover !== 0 && grossRevenue > 0
                ? commissionableRevenue / netRevenue
                : 1;
              commissionAmount = rawProductCommission * deductionRatio * carryoverAdjustment;
              commissionRate = dealConfig.revSharePercentage || 0;
            } else {
              commissionRate = dealConfig.revSharePercentage || 0;
              commissionAmount = commissionableRevenue * (commissionRate / 100);
            }
            break;

          case 'CPA':
            // CPA is handled separately on registration/FTD events
            commissionAmount = 0;
            break;

          case 'HYBRID':
            // Both rev share and CPA
            if (hasProductRates) {
              const rawHybridCommission = calcProductCommission(
                productData as unknown as ProductData,
                dealConfig.productRates as unknown as ProductRates,
              );
              const carryoverAdjustment = previousCarryover !== 0 && grossRevenue > 0
                ? commissionableRevenue / netRevenue
                : 1;
              commissionAmount = rawHybridCommission * deductionRatio * carryoverAdjustment;
            } else {
              commissionRate = dealConfig.revSharePercentage || 0;
              commissionAmount = commissionableRevenue * (commissionRate / 100);
            }
            break;

          case 'TURNOVER':
            commissionRate = dealConfig.turnoverPercentage || dealConfig.revSharePercentage || 0;
            commissionAmount = calcTurnover(totals.totalBets, commissionRate);
            break;

          case 'CUSTOM':
            commissionAmount = calcCustom(totals.totalBets, commissionableRevenue, {
              formula: (dealConfig as any).customFormula,
              rate: (dealConfig as any).customRate,
              maxCommission: (dealConfig as any).maxCommission,
              minCommission: (dealConfig as any).minCommission,
            });
            break;

          default:
            this.logger.warn(`Unknown deal type: ${dealConfig.dealType}`);
            return { success: false, reason: 'Unknown deal type' };
        }

        // If commission went negative after carryover (shouldn't happen with the check above, safety net)
        if (dealConfig.negativeCarryover && commissionAmount < 0) {
          carryoverAmount = commissionAmount;
          commissionAmount = 0;
        }
      }

      // Commission is now always CALCULATED; minimum payout is handled by weekly settlement.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const commissionStatus: any = 'CALCULATED';

      // Get a representative player for the commission record (FK requirement)
      const firstActivity = activities[0];

      // Calculate holdback date if configured
      const holdbackDays = dealConfig.holdbackDays || 0;
      const availableAt = holdbackDays > 0
        ? new Date(Date.now() + holdbackDays * 24 * 60 * 60 * 1000)
        : null;

      // Build comprehensive product breakdown (cast to JSON-compatible type for Prisma)
      const fullProductBreakdown: Prisma.InputJsonValue = {
        totalBets: totals.totalBets,
        totalWins: totals.totalWins,
        playerCount: totals.playerCount,
        bonusAmount: bonusData.totalBonus,
        chargebackAmount: chargebackData.totalChargeback,
        casino: productData.casino,
        sports: productData.sports,
        liveCasino: productData.liveCasino,
        other: productData.other,
      };

      // Wrap delete+create in a transaction to prevent race conditions
      // with real-time Kafka writes inserting between the two operations.
      // Held commission roll-in is also inside the transaction so the aggregate
      // and the deleteMany of held records are atomic.
      await this.prisma.$transaction(async (tx) => {
        // Delete ALL existing commission records for this affiliate+commissionPeriod+type
        // to prevent stale per-player records from accumulating.
        // The batch processor always creates a single aggregate record.
        const deleted = await tx.commission.deleteMany({
          where: {
            tenantId,
            affiliateId,
            period: commissionPeriod,
            commissionType,
          },
        });

        if (deleted.count > 0) {
          this.logger.log(`Cleaned up ${deleted.count} existing commission record(s) for affiliate ${affiliateId} period ${commissionPeriod}`);
        }

        // Always create aggregate commission record (even when 0)
        // so dashboard shows correct data and carryover is tracked
        await tx.commission.create({
          data: {
            tenantId,
            affiliateId,
            playerId: firstActivity.playerId,
            calculationDate: new Date(),
            period: commissionPeriod,
            commissionType,
            grossRevenue,
            netRevenue,
            deductions: deductionsTotal,
            commissionRate,
            commissionAmount,
            currency: dealConfig.currency || 'BDT',
            productBreakdown: fullProductBreakdown,
            status: commissionStatus,
            carryoverAmount,
            metadata: {
              holdbackDays,
              availableAt: availableAt?.toISOString(),
              bonusDeduction,
              depositBonusDeduction,
              chargebackDeduction,
              jackpotDeduction: jackpotFee,
              providerRoyaltyDeduction: providerRoyalty,
              taxDeduction: taxFee,
              licensingFeeDeduction: licensingFee,
              calculatedAt: new Date().toISOString(),
              aggregatePlayerCount: totals.playerCount,
              fxRate: fxRate !== 1 ? fxRate : undefined,
            },
          },
        });
      });

      this.logger.log(
        `Created aggregate commission for affiliate ${affiliateId}: ${commissionAmount} ${dealConfig.currency || 'BDT'}` +
        ` (${totals.playerCount} players, netRevenue: ${netRevenue})` +
        (carryoverAmount < 0 ? ` [carryover: ${carryoverAmount}]` : '') +
        (holdbackDays > 0 ? ` [holdback: ${holdbackDays}d]` : '')
      );

      return {
        success: true,
        commissions: 1,
        amount: commissionAmount,
        carryover: carryoverAmount,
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

  private async getCarryover(affiliateId: string, period: string, tenantId: string): Promise<number> {
    const lastCommission = await this.prisma.commission.findFirst({
      where: {
        affiliateId,
        tenantId,
        period: { lt: period },
        carryoverAmount: { not: 0 },
      },
      orderBy: { calculationDate: 'desc' },
    });
    return parseFloat(lastCommission?.carryoverAmount?.toString() || '0');
  }

  /**
   * Get bonus data for affiliated players in a period
   * This aggregates bonus amounts from player activities or bonus tracking
   */
  private async getBonusDataForPeriod(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<{ totalBonus: number; bonusCount: number }> {
    try {
      // Query player activities for bonus amounts
      const activities = await this.prisma.playerActivity.findMany({
        where: {
          tenantId,
          affiliateId,
          period,
        },
        select: {
          bonusAmount: true,
        },
      });

      const totalBonus = activities.reduce(
        (sum, act) => sum + Number(act.bonusAmount || 0),
        0,
      );

      return {
        totalBonus,
        bonusCount: activities.filter(a => Number(a.bonusAmount || 0) > 0).length,
      };
    } catch (error) {
      this.logger.warn(`Failed to get bonus data for affiliate ${affiliateId}: ${error}`);
      return { totalBonus: 0, bonusCount: 0 };
    }
  }

  /**
   * Get chargeback data for affiliated players in a period
   * Chargebacks reduce affiliate earnings when players dispute transactions
   */
  private async getChargebackDataForPeriod(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<{ totalChargeback: number; chargebackCount: number }> {
    try {
      // Query player activities for chargeback amounts
      const activities = await this.prisma.playerActivity.findMany({
        where: {
          tenantId,
          affiliateId,
          period,
        },
        select: {
          chargebackAmount: true,
        },
      });

      const totalChargeback = activities.reduce(
        (sum, act) => sum + Number(act.chargebackAmount || 0),
        0,
      );

      return {
        totalChargeback,
        chargebackCount: activities.filter(a => Number(a.chargebackAmount || 0) > 0).length,
      };
    } catch (error) {
      this.logger.warn(`Failed to get chargeback data for affiliate ${affiliateId}: ${error}`);
      return { totalChargeback: 0, chargebackCount: 0 };
    }
  }

  /**
   * Get deposit data for affiliated players in a period
   * Used to calculate deposit bonus deduction (percentage of deposits)
   */
  private async getDepositDataForPeriod(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<{ totalDeposits: number }> {
    try {
      const activities = await this.prisma.playerActivity.findMany({
        where: { tenantId, affiliateId, period },
        select: { depositAmount: true },
      });

      const totalDeposits = activities.reduce(
        (sum, act) => sum + Number(act.depositAmount || 0),
        0,
      );

      return { totalDeposits };
    } catch (error) {
      this.logger.warn(`Failed to get deposit data for affiliate ${affiliateId}: ${error}`);
      return { totalDeposits: 0 };
    }
  }

  /**
   * Get product breakdown for affiliate's players
   * Categorizes activity by product type (casino, sports, liveCasino, other)
   */
  private async getProductBreakdown(
    tenantId: string,
    affiliateId: string,
    period: string,
  ): Promise<{
    casino: { bets: number; wins: number; ngr: number };
    sports: { bets: number; wins: number; ngr: number };
    liveCasino: { bets: number; wins: number; ngr: number };
    other: { bets: number; wins: number; ngr: number };
  }> {
    try {
      // Query player activities grouped by product type
      const activities = await this.prisma.playerActivity.findMany({
        where: {
          tenantId,
          affiliateId,
          period,
        },
        select: {
          productType: true,
          totalBets: true,
          totalWins: true,
          netRevenue: true,
        },
      });

      const breakdown = {
        casino: { bets: 0, wins: 0, ngr: 0 },
        sports: { bets: 0, wins: 0, ngr: 0 },
        liveCasino: { bets: 0, wins: 0, ngr: 0 },
        other: { bets: 0, wins: 0, ngr: 0 },
      };

      for (const activity of activities) {
        const productType = (activity.productType || 'other').toLowerCase();
        const bets = Number(activity.totalBets || 0);
        const wins = Number(activity.totalWins || 0);
        const ngr = Number(activity.netRevenue || 0);

        switch (productType) {
          case 'casino':
          case 'slots':
          case 'table_games':
            breakdown.casino.bets += bets;
            breakdown.casino.wins += wins;
            breakdown.casino.ngr += ngr;
            break;
          case 'sports':
          case 'sportsbook':
          case 'betting':
            breakdown.sports.bets += bets;
            breakdown.sports.wins += wins;
            breakdown.sports.ngr += ngr;
            break;
          case 'live_casino':
          case 'livecasino':
          case 'live':
            breakdown.liveCasino.bets += bets;
            breakdown.liveCasino.wins += wins;
            breakdown.liveCasino.ngr += ngr;
            break;
          default:
            breakdown.other.bets += bets;
            breakdown.other.wins += wins;
            breakdown.other.ngr += ngr;
            break;
        }
      }

      return breakdown;
    } catch (error) {
      this.logger.warn(`Failed to get product breakdown for affiliate ${affiliateId}: ${error}`);
      return {
        casino: { bets: 0, wins: 0, ngr: 0 },
        sports: { bets: 0, wins: 0, ngr: 0 },
        liveCasino: { bets: 0, wins: 0, ngr: 0 },
        other: { bets: 0, wins: 0, ngr: 0 },
      };
    }
  }

}
