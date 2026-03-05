import { Injectable } from '@nestjs/common';
import { startOfISOWeek, endOfISOWeek, getISOWeek, getISOWeekYear } from 'date-fns';
import { PrismaService } from '../../prisma/prisma.service';
import { SummaryTotals, CommissionBreakdown, PeriodMetricsResponse, PeriodData } from './dto/dashboard.dto';

interface HourlyBreakdown {
  hour: number;
  earnings: number;
  conversions: number;
}

interface DailyCommissionData {
  date: string;
  total: number;
  pending: number;
  approved: number;
  paid: number;
}

interface RealtimeStats {
  todayEarnings: number;
  hourlyBreakdown: HourlyBreakdown[];
  liveConversionCount: number;
  todayClicks: number;
  todayConversions: number;
  conversionRate: number;
}

interface CommissionTrend {
  dailyData: DailyCommissionData[];
  totalEarnings: number;
  avgDailyEarnings: number;
}

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getAffiliateDashboard(tenantId: string, affiliateId: string) {
    const today = new Date();
    const last30Days = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [clicks, players, pendingCommissions, paidCommissions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: { tenantId, affiliateId, timestamp: { gte: last30Days } },
      }),
      this.prisma.playerAttribution.count({ where: { tenantId, affiliateId } }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: { in: ['PENDING', 'APPROVED', 'HELD'] } },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: 'PAID' },
        _sum: { commissionAmount: true },
      }),
    ]);

    return {
      clicks30Days: clicks,
      totalPlayers: players,
      pendingCommissions: parseFloat(pendingCommissions._sum.commissionAmount?.toString() || '0'),
      paidCommissions: parseFloat(paidCommissions._sum.commissionAmount?.toString() || '0'),
    };
  }

  /**
   * Get real-time statistics for today
   */
  async getRealtimeStats(tenantId: string, affiliateId: string): Promise<RealtimeStats> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const now = new Date();

    // Get today's commissions
    const todayCommissions = await this.prisma.commission.findMany({
      where: {
        tenantId,
        affiliateId,
        calculationDate: {
          gte: today,
        },
      },
      select: {
        commissionAmount: true,
        createdAt: true,
      },
    });

    // Calculate today's earnings
    const todayEarnings = todayCommissions.reduce(
      (sum, c) => sum + parseFloat(c.commissionAmount.toString()),
      0,
    );

    // Group by hour for hourly breakdown
    const hourlyMap = new Map<number, { earnings: number; conversions: number }>();
    for (let i = 0; i < 24; i++) {
      hourlyMap.set(i, { earnings: 0, conversions: 0 });
    }

    todayCommissions.forEach((c) => {
      const hour = new Date(c.createdAt).getHours();
      const current = hourlyMap.get(hour)!;
      current.earnings += parseFloat(c.commissionAmount.toString());
      current.conversions += 1;
      hourlyMap.set(hour, current);
    });

    const hourlyBreakdown: HourlyBreakdown[] = Array.from(hourlyMap.entries()).map(
      ([hour, data]) => ({
        hour,
        earnings: Math.round(data.earnings * 100) / 100,
        conversions: data.conversions,
      }),
    );

    // Get today's clicks and conversions
    const [todayClicks, todayConversions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          tenantId,
          affiliateId,
          timestamp: { gte: today },
        },
      }),
      this.prisma.trackingClick.count({
        where: {
          tenantId,
          affiliateId,
          timestamp: { gte: today },
          converted: true,
        },
      }),
    ]);

    const conversionRate = todayClicks > 0 ? (todayConversions / todayClicks) * 100 : 0;

    return {
      todayEarnings: Math.round(todayEarnings * 100) / 100,
      hourlyBreakdown,
      liveConversionCount: todayConversions,
      todayClicks,
      todayConversions,
      conversionRate: Math.round(conversionRate * 100) / 100,
    };
  }

  /**
   * Get commission trend over specified number of days
   */
  async getCommissionTrend(tenantId: string, affiliateId: string, days: number = 7): Promise<CommissionTrend> {
    const endDate = new Date();
    endDate.setHours(23, 59, 59, 999);
    const startDate = new Date(endDate.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
    startDate.setHours(0, 0, 0, 0);

    // Get all commissions in the date range
    const commissions = await this.prisma.commission.findMany({
      where: {
        tenantId,
        affiliateId,
        calculationDate: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        calculationDate: true,
        commissionAmount: true,
        status: true,
      },
      orderBy: {
        calculationDate: 'asc',
      },
    });

    // Group by date
    const dailyMap = new Map<string, { total: number; pending: number; approved: number; paid: number }>();

    // Initialize all dates in range
    for (let i = 0; i < days; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateStr = date.toISOString().split('T')[0];
      dailyMap.set(dateStr, { total: 0, pending: 0, approved: 0, paid: 0 });
    }

    // Aggregate commissions by date and status
    commissions.forEach((c) => {
      const dateStr = new Date(c.calculationDate).toISOString().split('T')[0];
      const amount = parseFloat(c.commissionAmount.toString());
      const current = dailyMap.get(dateStr);

      if (current) {
        current.total += amount;
        if (c.status === 'PENDING') current.pending += amount;
        else if (c.status === 'APPROVED') current.approved += amount;
        else if (c.status === 'PAID') current.paid += amount;
        dailyMap.set(dateStr, current);
      }
    });

    const dailyData: DailyCommissionData[] = Array.from(dailyMap.entries()).map(
      ([date, data]) => ({
        date,
        total: Math.round(data.total * 100) / 100,
        pending: Math.round(data.pending * 100) / 100,
        approved: Math.round(data.approved * 100) / 100,
        paid: Math.round(data.paid * 100) / 100,
      }),
    );

    const totalEarnings = dailyData.reduce((sum, d) => sum + d.total, 0);
    const avgDailyEarnings = totalEarnings / days;

    return {
      dailyData,
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      avgDailyEarnings: Math.round(avgDailyEarnings * 100) / 100,
    };
  }

  /**
   * Get commission breakdown by status (for dashboard widget)
   */
  async getCommissionBreakdown(tenantId: string, affiliateId: string) {
    const [pending, approved, paid] = await Promise.all([
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: 'PENDING' },
        _sum: { commissionAmount: true },
        _count: true,
      }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: 'APPROVED' },
        _sum: { commissionAmount: true },
        _count: true,
      }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: 'PAID' },
        _sum: { commissionAmount: true },
        _count: true,
      }),
    ]);

    return {
      pending: {
        amount: parseFloat(pending._sum.commissionAmount?.toString() || '0'),
        count: pending._count,
      },
      approved: {
        amount: parseFloat(approved._sum.commissionAmount?.toString() || '0'),
        count: approved._count,
      },
      paid: {
        amount: parseFloat(paid._sum.commissionAmount?.toString() || '0'),
        count: paid._count,
      },
    };
  }

  /**
   * Get recent conversions for live feed
   */
  async getRecentConversions(tenantId: string, affiliateId: string, limit: number = 10) {
    const recentCommissions = await this.prisma.commission.findMany({
      where: { tenantId, affiliateId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        playerId: true,
        commissionAmount: true,
        createdAt: true,
        status: true,
      },
    });

    return recentCommissions.map((c) => ({
      id: c.id,
      playerId: this.maskPlayerId(c.playerId),
      amount: parseFloat(c.commissionAmount.toString()),
      timestamp: c.createdAt,
      status: c.status,
    }));
  }

  /**
   * Mask player ID for privacy (show first 8 chars + ***)
   */
  private maskPlayerId(playerId: string): string {
    if (playerId.length <= 8) return playerId;
    return playerId.slice(0, 8) + '***';
  }

  /**
   * Get summary totals for the current week (Mon-Sun) for an affiliate.
   * - totalProfitLoss = this week's GGR from daily stats
   * - negativeCarryForward = cumulative carryover from all previous weeks
   * - totalNetProfit = P&L - deductions - carry forward
   * - earnings = commission amount (0 if net profit is negative)
   */
  async getSummaryTotals(tenantId: string, affiliateId: string): Promise<SummaryTotals> {
    // Current week boundaries (Mon-Sun)
    const now = new Date();
    const weekStart = startOfISOWeek(now);
    const weekEnd = endOfISOWeek(now);

    // Get affiliate with tier config for payment fee percentage
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { tier: true },
    });

    const dealConfig = affiliate?.tier?.dealConfig as Record<string, any> | null;
    const paymentProcessingPercentage = dealConfig?.deductions?.paymentProcessingPercentage || 3; // Default 3%

    const [
      dailyStatsTotals,
      currentMonthStatsCount,
      activityTotals,
      commissionTotals,
      adjustmentCommissions,
      referralCommissions,
      subAffiliateCommissions,
      paymentFees,
      depositTotals,
    ] = await Promise.all([
      // This week's daily stats (Mon-Sun)
      this.prisma.affiliateDailyStat.aggregate({
        where: { tenantId, affiliateId, date: { gte: weekStart, lte: weekEnd } },
        _sum: {
          turnover: true,
          ggr: true,
          jackpotFee: true,
          totalDeductions: true,
          bonusDeduction: true,
          commission: true,
          carryover: true,
        },
      }),
      // Check if daily_stats has any record for current week (for real-time fallback)
      this.prisma.affiliateDailyStat.count({
        where: { tenantId, affiliateId, date: { gte: weekStart, lte: weekEnd } },
      }),
      // Player activity totals for current month (bonus fallback)
      // Uses startsWith to match both YYYY-MM (legacy) and YYYY-MM-DD (daily) period formats
      this.prisma.playerActivity.aggregate({
        where: { tenantId, affiliateId, period: { startsWith: now.toISOString().slice(0, 7) } },
        _sum: { totalBets: true, bonusAmount: true },
      }),
      // This week's commission totals
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, calculationDate: { gte: weekStart, lte: weekEnd } },
        _sum: { deductions: true, commissionAmount: true },
      }),
      // This week's adjustment commissions
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, commissionType: { in: ['ADJUSTMENT', 'MANUAL_ADJUSTMENT'] }, calculationDate: { gte: weekStart, lte: weekEnd } },
        _sum: { commissionAmount: true },
      }),
      // This week's referral commissions
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, commissionType: { in: ['REFERRAL', 'REFERRAL_BONUS'] }, calculationDate: { gte: weekStart, lte: weekEnd } },
        _sum: { commissionAmount: true },
      }),
      // This week's sub-affiliate commissions
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, commissionType: { in: ['SUB_AFFILIATE', 'OVERRIDE', 'MULTI_TIER'] }, calculationDate: { gte: weekStart, lte: weekEnd } },
        _sum: { commissionAmount: true },
      }),
      // Payment processing fees (all-time — fees are not period-scoped)
      this.prisma.payment.aggregate({
        where: { tenantId, affiliateId },
        _sum: { processingFee: true },
      }),
      // Deposit totals for calculating payment fee
      this.prisma.playerAttribution.aggregate({
        where: { tenantId, affiliateId },
        _sum: { firstDepositAmount: true },
      }),
    ]);

    // Use bonusDeduction from this week's daily stats (already aggregated above)
    let totalBonus = parseFloat(dailyStatsTotals._sum?.bonusDeduction?.toString() || '0');
    let totalVipCashBonus = 0;
    let totalJackpot = 0;

    // If no daily stats bonus, fall back to player activity bonus for the current month
    if (totalBonus === 0) {
      const activityBonus = parseFloat(activityTotals._sum?.bonusAmount?.toString() || '0');
      if (activityBonus > 0) {
        totalBonus = activityBonus;
      }
    }

    // Get VIP bonus and jackpot from this week's commission productBreakdown
    const weekCommissions = await this.prisma.commission.findMany({
      where: { tenantId, affiliateId, calculationDate: { gte: weekStart, lte: weekEnd } },
      select: { productBreakdown: true },
    });

    weekCommissions.forEach((c) => {
      const breakdown = c.productBreakdown as Record<string, any> | null;
      if (breakdown) {
        totalVipCashBonus += parseFloat(breakdown.vipBonus?.toString() || breakdown.vipCashBonus?.toString() || '0');
        totalJackpot += parseFloat(breakdown.jackpot?.toString() || breakdown.jackpotContribution?.toString() || '0');
      }
    });

    // Calculate referral commission (combine all referral-type commissions)
    const referralAmount = parseFloat(referralCommissions._sum?.commissionAmount?.toString() || '0');
    const subAffiliateAmount = parseFloat(subAffiliateCommissions._sum?.commissionAmount?.toString() || '0');
    const totalReferralCommission = referralAmount + subAffiliateAmount;

    // Calculate payment fee - use actual fees if available, otherwise estimate from deposits
    let totalPaymentFee = parseFloat(paymentFees._sum?.processingFee?.toString() || '0');
    if (totalPaymentFee === 0) {
      // Estimate payment fee from first deposits × payment processing percentage
      // In a real scenario, this would come from a deposits table tracking all deposits
      const totalDeposits = parseFloat(depositTotals._sum?.firstDepositAmount?.toString() || '0');
      if (totalDeposits > 0) {
        totalPaymentFee = totalDeposits * (paymentProcessingPercentage / 100);
      }
    }

    // Use jackpotFee from daily stats; fall back to commission productBreakdown or 1% estimate
    const dailyStatsJackpot = parseFloat(dailyStatsTotals._sum?.jackpotFee?.toString() || '0');
    if (dailyStatsJackpot > 0) {
      totalJackpot = dailyStatsJackpot;
    } else if (totalJackpot === 0) {
      const turnover = parseFloat(activityTotals._sum?.totalBets?.toString() || '0');
      // Only estimate if there's actual activity and no daily stats yet
      if (turnover > 0) {
        totalJackpot = turnover * 0.01; // 1% jackpot contribution
      }
    }

    // Real-time fallback: if no daily_stats for this week yet, read from player_activities
    // Scope to current week (Mon-Sun) using YYYY-MM-DD date range on period field
    let todayGGR = 0;
    let todayTurnover = 0;
    if (currentMonthStatsCount === 0) {
      const weekStartStr = weekStart.toISOString().slice(0, 10);
      const weekEndStr = weekEnd.toISOString().slice(0, 10);
      const realTime = await this.prisma.playerActivity.aggregate({
        where: { tenantId, affiliateId, period: { gte: weekStartStr, lte: weekEndStr } },
        _sum: { totalBets: true, totalWins: true },
      });
      todayGGR = Number(realTime._sum?.totalBets || 0) - Number(realTime._sum?.totalWins || 0);
      todayTurnover = Number(realTime._sum?.totalBets || 0);
    }

    // Negative carry forward: get the LATEST carryoverAmount from periods before this week.
    // Uses period-based comparison (same as batch processor's getCarryover) because
    // calculationDate = new Date() when batch runs, not the period's actual date.
    const currentWeekPeriod = `${getISOWeekYear(now)}-W${String(getISOWeek(now)).padStart(2, '0')}`;
    const lastCarryoverRecord = await this.prisma.commission.findFirst({
      where: {
        tenantId,
        affiliateId,
        period: { lt: currentWeekPeriod },
        carryoverAmount: { not: 0 },
      },
      orderBy: { calculationDate: 'desc' },
      select: { carryoverAmount: true },
    });
    const negativeCarryForward = parseFloat(lastCarryoverRecord?.carryoverAmount?.toString() || '0');

    // Commission percentage from tier config
    const commissionPercentage = dealConfig?.revSharePercentage || 0;

    // This week's P&L
    const totalProfitLoss = parseFloat(dailyStatsTotals._sum?.ggr?.toString() || '0') + todayGGR;
    const totalDeduction = parseFloat(dailyStatsTotals._sum?.totalDeductions?.toString() || '0');
    const totalBonusVal = Math.round(totalBonus * 100) / 100;
    const totalVipCashBonusVal = Math.round(totalVipCashBonus * 100) / 100;
    const totalJackpotVal = Math.round(totalJackpot * 100) / 100;
    const totalRevenueAdjustmentVal = parseFloat(adjustmentCommissions._sum?.commissionAmount?.toString() || '0');
    const totalReferralCommissionVal = Math.round(totalReferralCommission * 100) / 100;
    const totalPaymentFeeVal = Math.round(totalPaymentFee * 100) / 100;

    // Net profit = P&L - jackpot - deduction - bonus - vip - adjustment - referral - payment fee + carry forward
    const totalNetProfit = Math.round((
      totalProfitLoss
      - totalJackpotVal
      - totalDeduction
      - totalBonusVal
      - totalVipCashBonusVal
      - totalRevenueAdjustmentVal
      - totalReferralCommissionVal
      - totalPaymentFeeVal
      + negativeCarryForward
    ) * 100) / 100;

    // Earnings = commission on net profit (only if positive)
    const earnings = totalNetProfit > 0
      ? Math.round(totalNetProfit * (commissionPercentage / 100) * 100) / 100
      : 0;

    return {
      totalProfitLoss: Math.round(totalProfitLoss * 100) / 100,
      totalJackpot: totalJackpotVal,
      totalBonusRecycle: 0,
      totalDeduction,
      totalRevenueTurnover: parseFloat(dailyStatsTotals._sum?.turnover?.toString() || '0') + todayTurnover,
      totalBonus: totalBonusVal,
      totalVipCashBonus: totalVipCashBonusVal,
      totalRevenueAdjustment: totalRevenueAdjustmentVal,
      totalReferralCommission: totalReferralCommissionVal,
      totalPaymentFee: totalPaymentFeeVal,
      negativeCarryForward: Math.round(negativeCarryForward * 100) / 100,
      totalNetProfit,
      commissionPercentage,
      earnings,
    };
  }

  /**
   * Get commission breakdown by status with processing withdrawal
   */
  async getCommissionBreakdownWithProcessing(tenantId: string, affiliateId: string): Promise<CommissionBreakdown> {
    const [pending, approved, processingPayments] = await Promise.all([
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: { in: ['PENDING', 'HELD'] }, commissionAmount: { gt: 0 } },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { tenantId, affiliateId, status: 'APPROVED', commissionAmount: { gt: 0 } },
        _sum: { commissionAmount: true },
      }),
      this.prisma.payment.aggregate({
        where: { tenantId, affiliateId, status: 'PROCESSING' },
        _sum: { amount: true },
      }),
    ]);

    return {
      pending: parseFloat(pending._sum?.commissionAmount?.toString() || '0'),
      available: parseFloat(approved._sum?.commissionAmount?.toString() || '0'),
      processingWithdrawal: parseFloat(processingPayments._sum?.amount?.toString() || '0'),
    };
  }

  /**
   * Get period metrics for dashboard - aggregates data by time periods
   */
  async getPeriodMetrics(tenantId: string, affiliateId: string): Promise<PeriodMetricsResponse> {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);

    // Calculate week boundaries (Monday start)
    const dayOfWeek = now.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const thisWeekStart = new Date(today.getTime() + mondayOffset * 24 * 60 * 60 * 1000);
    const lastWeekStart = new Date(thisWeekStart.getTime() - 7 * 24 * 60 * 60 * 1000);
    const lastWeekEnd = new Date(thisWeekStart.getTime() - 1);

    // Calculate month boundaries
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastMonthEnd = new Date(thisMonthStart.getTime() - 1);

    const periods = [
      { name: 'Today', start: today, end: now },
      { name: 'Yesterday', start: yesterday, end: today },
      { name: 'This Week', start: thisWeekStart, end: now },
      { name: 'Last Week', start: lastWeekStart, end: lastWeekEnd },
      { name: 'This Month', start: thisMonthStart, end: now },
      { name: 'Last Month', start: lastMonthStart, end: lastMonthEnd },
    ];

    // Helper function to get metrics for a period
    const getMetricsForPeriod = async (start: Date, end: Date) => {
      const [registrations, firstDepositData, revenueData, commissions, dailyStatsData, activityData, withdrawalData] = await Promise.all([
        // Registered users (player attributions)
        this.prisma.playerAttribution.count({
          where: {
            tenantId,
            affiliateId,
            registrationDate: { gte: start, lte: end },
          },
        }),
        // First deposits - count AND sum amount
        this.prisma.playerAttribution.aggregate({
          where: {
            tenantId,
            affiliateId,
            firstDepositDate: { gte: start, lte: end },
          },
          _count: { playerId: true },
          _sum: { firstDepositAmount: true },
        }),
        // Revenue data (grossRevenue, netRevenue)
        this.prisma.commission.aggregate({
          where: {
            tenantId,
            affiliateId,
            calculationDate: { gte: start, lte: end },
          },
          _sum: { grossRevenue: true, netRevenue: true, deductions: true },
          _count: true,
        }),
        // Commission earnings
        this.prisma.commission.aggregate({
          where: {
            tenantId,
            affiliateId,
            calculationDate: { gte: start, lte: end },
          },
          _sum: { commissionAmount: true },
        }),
        // Daily stats for accurate pre-computed GGR (historical periods)
        this.prisma.affiliateDailyStat.aggregate({
          where: {
            tenantId,
            affiliateId,
            date: { gte: start, lte: end },
          },
          _sum: { turnover: true, ggr: true, totalDeductions: true },
          _count: true,
        }),
        // Real-time fallback: raw player activity for turnover + live GGR calculation
        // Range covers both legacy YYYY-MM and new YYYY-MM-DD period formats:
        // gte "2026-03" matches "2026-03" and gte "2026-03-01"; lte "2026-03-31" caps daily records
        this.prisma.playerActivity.aggregate({
          where: {
            tenantId,
            affiliateId,
            period: {
              gte: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`,
              lte: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-31`,
            },
          },
          _sum: { totalBets: true, totalWins: true },
          _count: { playerId: true },
        }),
        // Withdrawal data
        this.prisma.playerWithdrawal.aggregate({
          where: {
            tenantId,
            affiliateId,
            withdrawalDate: { gte: start, lte: end },
          },
          _sum: { amount: true },
          _count: true,
        }),
      ]);

      const ftdCount = firstDepositData._count?.playerId || 0;
      const ftdAmount = parseFloat(firstDepositData._sum?.firstDepositAmount?.toString() || '0');
      const grossRevenue = parseFloat(revenueData._sum?.grossRevenue?.toString() || '0');
      const netRevenue = parseFloat(revenueData._sum?.netRevenue?.toString() || '0');
      const deductions = parseFloat(revenueData._sum?.deductions?.toString() || '0');
      const commissionAmount = parseFloat(commissions._sum?.commissionAmount?.toString() || '0');
      // Use daily_stats GGR for historical accuracy; fall back to real-time totalBets-totalWins
      // Use _count to check if daily_stats has data (don't use || since GGR can be 0 or negative)
      const activityNetRevenue = (dailyStatsData._count ?? 0) > 0
        ? parseFloat(dailyStatsData._sum?.ggr?.toString() || '0')
        : (Number(activityData._sum?.totalBets || 0) - Number(activityData._sum?.totalWins || 0));

      // Get bonus data from commission productBreakdown for this period
      const periodCommissions = await this.prisma.commission.findMany({
        where: {
          tenantId,
          affiliateId,
          calculationDate: { gte: start, lte: end },
        },
        select: { productBreakdown: true },
      });

      let bonusAmount = 0;
      let vipCashBonusAmount = 0;

      periodCommissions.forEach((c) => {
        const breakdown = c.productBreakdown as Record<string, any> | null;
        if (breakdown) {
          bonusAmount += parseFloat(breakdown.bonus?.toString() || '0');
          vipCashBonusAmount += parseFloat(breakdown.vipBonus?.toString() || breakdown.vipCashBonus?.toString() || '0');
        }
      });

      // Use daily_stats turnover for historical accuracy; fall back to real-time totalBets
      const turnoverAmount = (dailyStatsData._count ?? 0) > 0
        ? parseFloat(dailyStatsData._sum?.turnover?.toString() || '0')
        : parseFloat(activityData._sum?.totalBets?.toString() || '0');

      return {
        registeredUsers: { count: registrations, amount: 0 },
        firstDeposit: { count: ftdCount, amount: ftdAmount },
        deposits: { count: ftdCount, amount: ftdAmount },
        withdrawals: { count: withdrawalData._count, amount: parseFloat(withdrawalData._sum?.amount?.toString() || '0') },
        netGaming: { count: 0, amount: activityNetRevenue },
        commission: { count: revenueData._count, amount: commissionAmount },
        bonus: { count: 0, amount: bonusAmount },
        vipCashBonus: { count: 0, amount: vipCashBonusAmount },
        turnover: { count: 0, amount: turnoverAmount },
      };
    };

    // Get metrics for all periods in parallel
    const periodMetrics = await Promise.all(
      periods.map(async (p) => ({
        period: p.name,
        metrics: await getMetricsForPeriod(p.start, p.end),
      })),
    );

    // Get summary and commission breakdown in parallel
    const [summary, commissionBreakdown] = await Promise.all([
      this.getSummaryTotals(tenantId, affiliateId),
      this.getCommissionBreakdownWithProcessing(tenantId, affiliateId),
    ]);

    // Calculate comparison values (last period vs current)
    const lastMonthCommission = periodMetrics.find((p) => p.period === 'Last Month')?.metrics.commission.amount || 0;
    const lastMonthPlayers = periodMetrics.find((p) => p.period === 'Last Month')?.metrics.registeredUsers.count || 0;

    // Transform to expected format
    const result: PeriodMetricsResponse = {
      registeredUsers: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.registeredUsers.count,
        amount: p.metrics.registeredUsers.amount,
      })),
      firstDeposit: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.firstDeposit.count,
        amount: p.metrics.firstDeposit.amount,
      })),
      deposits: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.deposits.count,
        amount: p.metrics.deposits.amount,
      })),
      withdrawals: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.withdrawals.count,
        amount: p.metrics.withdrawals.amount,
      })),
      netGaming: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.netGaming.count,
        amount: p.metrics.netGaming.amount,
      })),
      commission: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.commission.count,
        amount: p.metrics.commission.amount,
      })),
      bonus: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.bonus.count,
        amount: p.metrics.bonus.amount,
      })),
      vipCashBonus: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.vipCashBonus.count,
        amount: p.metrics.vipCashBonus.amount,
      })),
      turnover: periodMetrics.map((p) => ({
        period: p.period,
        count: p.metrics.turnover.count,
        amount: p.metrics.turnover.amount,
      })),
      lastPeriodCommission: lastMonthCommission,
      lastPeriodPlayers: lastMonthPlayers,
      summary,
      commissionBreakdown,
    };

    return result;
  }
}
