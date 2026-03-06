import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface AffiliateKPIs {
  clicks: number;
  registrations: number;
  ftds: number;
  deposits: number;
  revenue: number;
  conversionRates: {
    clickToReg: number;
    regToFTD: number;
    clickToFTD: number;
  };
  averagePlayerValue: number;
  lifetimeValueEstimate: number;
  activePlayersCount: number;
}

export interface CohortData {
  cohortMonth: string;
  playerCount: number;
  monthlyRevenue: Record<number, number>; // monthNumber -> revenue
  retentionRate: Record<number, number>; // monthNumber -> retention %
  totalRevenue: number;
  avgRevenuePerPlayer: number;
}

export interface TopPerformer {
  affiliateId: string;
  affiliateCode: string;
  companyName: string;
  metricValue: number;
  trend: 'up' | 'down' | 'stable';
  trendPercentage: number;
  rank: number;
}

interface CampaignROI {
  campaignId: string;
  campaignName: string;
  cost: number;
  revenue: number;
  roi: number;
  roiPercentage: number;
  cpa: number;
  targetCPA: number;
  conversions: number;
  clicks: number;
  impressions: number;
  conversionRate: number;
  topCreatives: Array<{
    materialId: string;
    name: string;
    clicks: number;
    conversions: number;
    conversionRate: number;
  }>;
}

@Injectable()
export class AnalyticsService {
  constructor(private prisma: PrismaService) {}

  /**
   * Get comprehensive KPIs for an affiliate
   */
  async getAffiliateKPIs(
    affiliateId: string,
    dateRange: { startDate: Date; endDate: Date },
  ): Promise<AffiliateKPIs> {
    const { startDate, endDate } = dateRange;

    // Get clicks
    const clicks = await this.prisma.trackingClick.count({
      where: {
        affiliateId,
        timestamp: { gte: startDate, lte: endDate },
      },
    });

    // Get registrations
    const registrations = await this.prisma.playerAttribution.count({
      where: {
        affiliateId,
        registrationDate: { gte: startDate, lte: endDate },
      },
    });

    // Get FTDs (First Time Deposits)
    const ftds = await this.prisma.playerAttribution.count({
      where: {
        affiliateId,
        registrationDate: { gte: startDate, lte: endDate },
        firstDepositDate: { not: null },
      },
    });

    // Get total deposits amount
    const depositsData = await this.prisma.playerAttribution.aggregate({
      where: {
        affiliateId,
        registrationDate: { gte: startDate, lte: endDate },
        firstDepositDate: { not: null },
      },
      _sum: {
        firstDepositAmount: true,
      },
    });

    const deposits = parseFloat(depositsData._sum.firstDepositAmount?.toString() || '0');

    // Get revenue from player activity
    const periodStart = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;
    const periodEnd = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}`;

    // Use totalBets - totalWins for authoritative GGR
    const betsTotal = await this.prisma.playerActivity.aggregate({
      where: { affiliateId, period: { gte: periodStart, lte: periodEnd } },
      _sum: { totalBets: true, totalWins: true },
    });
    const revenue = Number(betsTotal._sum?.totalBets || 0) - Number(betsTotal._sum?.totalWins || 0);

    // Calculate conversion rates
    const clickToReg = clicks > 0 ? (registrations / clicks) * 100 : 0;
    const regToFTD = registrations > 0 ? (ftds / registrations) * 100 : 0;
    const clickToFTD = clicks > 0 ? (ftds / clicks) * 100 : 0;

    // Calculate average player value
    const averagePlayerValue = registrations > 0 ? revenue / registrations : 0;

    // Estimate lifetime value (LTV = avg player value * estimated lifetime multiplier)
    // Typical multiplier is 3-5x first period value
    const lifetimeValueEstimate = averagePlayerValue * 4;

    // Get active players count (players with activity in last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const currentPeriod = `${thirtyDaysAgo.getFullYear()}-${String(thirtyDaysAgo.getMonth() + 1).padStart(2, '0')}`;

    const activePlayersCount = await this.prisma.playerActivity.count({
      where: {
        affiliateId,
        period: { gte: currentPeriod },
        betCount: { gt: 0 },
      },
    });

    return {
      clicks,
      registrations,
      ftds,
      deposits: Math.round(deposits * 100) / 100,
      revenue: Math.round(revenue * 100) / 100,
      conversionRates: {
        clickToReg: Math.round(clickToReg * 100) / 100,
        regToFTD: Math.round(regToFTD * 100) / 100,
        clickToFTD: Math.round(clickToFTD * 100) / 100,
      },
      averagePlayerValue: Math.round(averagePlayerValue * 100) / 100,
      lifetimeValueEstimate: Math.round(lifetimeValueEstimate * 100) / 100,
      activePlayersCount,
    };
  }

  /**
   * Get player cohort analysis for an affiliate
   */
  async getPlayerCohortAnalysis(affiliateId: string): Promise<CohortData[]> {
    // Get all players grouped by registration month
    const players = await this.prisma.playerAttribution.findMany({
      where: { affiliateId },
      select: {
        playerId: true,
        registrationDate: true,
      },
      orderBy: {
        registrationDate: 'asc',
      },
    });

    if (players.length === 0) {
      return [];
    }

    // Group players by cohort month
    const cohorts = new Map<string, string[]>();

    players.forEach((player) => {
      const cohortMonth = `${player.registrationDate.getFullYear()}-${String(player.registrationDate.getMonth() + 1).padStart(2, '0')}`;
      if (!cohorts.has(cohortMonth)) {
        cohorts.set(cohortMonth, []);
      }
      cohorts.get(cohortMonth)!.push(player.playerId);
    });

    // For each cohort, get monthly revenue
    const cohortDataPromises = Array.from(cohorts.entries()).map(async ([cohortMonth, playerIds]) => {
      // Get all activity for these players
      const activities = await this.prisma.playerActivity.findMany({
        where: {
          playerId: { in: playerIds },
          affiliateId,
        },
        select: {
          period: true,
          netRevenue: true,
          playerId: true,
        },
      });

      // Calculate month index for each period (0 = cohort month, 1 = next month, etc.)
      const [cohortYear, cohortMonthNum] = cohortMonth.split('-').map(Number);
      const cohortDate = new Date(cohortYear, cohortMonthNum - 1, 1);

      const monthlyRevenue: Record<number, number> = {};
      const activePlayersPerMonth: Record<number, Set<string>> = {};

      activities.forEach((activity) => {
        const [year, month] = activity.period.split('-').map(Number);
        const activityDate = new Date(year, month - 1, 1);

        // Calculate month index
        const monthIndex = Math.floor(
          (activityDate.getTime() - cohortDate.getTime()) / (30 * 24 * 60 * 60 * 1000),
        );

        if (monthIndex >= 0) {
          // Add revenue
          monthlyRevenue[monthIndex] = (monthlyRevenue[monthIndex] || 0) + parseFloat(activity.netRevenue.toString());

          // Track active players
          if (!activePlayersPerMonth[monthIndex]) {
            activePlayersPerMonth[monthIndex] = new Set();
          }
          activePlayersPerMonth[monthIndex].add(activity.playerId);
        }
      });

      // Calculate retention rates
      const retentionRate: Record<number, number> = {};
      const cohortSize = playerIds.length;

      Object.keys(activePlayersPerMonth).forEach((monthIndexStr) => {
        const monthIndex = parseInt(monthIndexStr);
        const activeCount = activePlayersPerMonth[monthIndex].size;
        retentionRate[monthIndex] = (activeCount / cohortSize) * 100;
      });

      const totalRevenue = Object.values(monthlyRevenue).reduce((sum, rev) => sum + rev, 0);
      const avgRevenuePerPlayer = totalRevenue / cohortSize;

      return {
        cohortMonth,
        playerCount: cohortSize,
        monthlyRevenue,
        retentionRate,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        avgRevenuePerPlayer: Math.round(avgRevenuePerPlayer * 100) / 100,
      };
    });

    return Promise.all(cohortDataPromises);
  }

  /**
   * Get top performing affiliates
   */
  async getTopPerformers(
    limit: number = 10,
    metric: 'revenue' | 'conversions' | 'players' = 'revenue',
  ): Promise<TopPerformer[]> {
    const last30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const previous30Days = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);

    // Get current period data
    let affiliateMetrics: Array<{ affiliateId: string; value: number }> = [];

    if (metric === 'revenue') {
      // Get revenue by affiliate
      const currentPeriod = `${last30Days.getFullYear()}-${String(last30Days.getMonth() + 1).padStart(2, '0')}`;
      const revenueData = await this.prisma.playerActivity.groupBy({
        by: ['affiliateId'],
        where: {
          period: { gte: currentPeriod },
        },
        _sum: { totalBets: true, totalWins: true },
      });

      affiliateMetrics = revenueData.map((item) => ({
        affiliateId: item.affiliateId,
        value: Number(item._sum?.totalBets || 0) - Number(item._sum?.totalWins || 0),
      }));
      // Sort by value descending and take top N
      affiliateMetrics.sort((a, b) => b.value - a.value);
      affiliateMetrics = affiliateMetrics.slice(0, limit);
    } else if (metric === 'conversions') {
      // Get FTD count by affiliate
      const conversionData = await this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: {
          firstDepositDate: { gte: last30Days },
        },
        _count: {
          playerId: true,
        },
        orderBy: {
          _count: {
            playerId: 'desc',
          },
        },
        take: limit,
      });

      affiliateMetrics = conversionData.map((item) => ({
        affiliateId: item.affiliateId,
        value: item._count.playerId,
      }));
    } else if (metric === 'players') {
      // Get player count by affiliate
      const playerData = await this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: {
          registrationDate: { gte: last30Days },
        },
        _count: {
          playerId: true,
        },
        orderBy: {
          _count: {
            playerId: 'desc',
          },
        },
        take: limit,
      });

      affiliateMetrics = playerData.map((item) => ({
        affiliateId: item.affiliateId,
        value: item._count.playerId,
      }));
    }

    // Get affiliate details
    const affiliateIds = affiliateMetrics.map((m) => m.affiliateId);
    const affiliates = await this.prisma.affiliate.findMany({
      where: {
        id: { in: affiliateIds },
      },
      select: {
        id: true,
        code: true,
        companyName: true,
      },
    });

    const affiliateMap = new Map(affiliates.map((a) => [a.id, a]));

    // Get previous period data for trend calculation
    const previousMetrics = await this.getPreviousPeriodMetrics(affiliateIds, metric, previous30Days, last30Days);

    // Build result
    const topPerformers: TopPerformer[] = affiliateMetrics.map((item, index) => {
      const affiliate = affiliateMap.get(item.affiliateId);
      const previousValue = previousMetrics.get(item.affiliateId) || 0;

      let trend: 'up' | 'down' | 'stable' = 'stable';
      let trendPercentage = 0;

      if (previousValue > 0) {
        const change = ((item.value - previousValue) / previousValue) * 100;
        trendPercentage = Math.round(change * 10) / 10;

        if (change > 5) trend = 'up';
        else if (change < -5) trend = 'down';
      } else if (item.value > 0) {
        trend = 'up';
        trendPercentage = 100;
      }

      return {
        affiliateId: item.affiliateId,
        affiliateCode: affiliate?.code || 'N/A',
        companyName: affiliate?.companyName || 'Unknown',
        metricValue: Math.round(item.value * 100) / 100,
        trend,
        trendPercentage,
        rank: index + 1,
      };
    });

    return topPerformers;
  }

  /**
   * Get campaign ROI analysis
   */
  async getCampaignROI(campaignId: string): Promise<CampaignROI> {
    const campaign = await this.prisma.campaign.findUnique({
      where: { id: campaignId },
      include: {
        trackingClicks: {
          select: {
            converted: true,
          },
        },
      },
    });

    if (!campaign) {
      throw new Error(`Campaign ${campaignId} not found`);
    }

    const cost = parseFloat(campaign.budget?.toString() || '0');
    const revenue = parseFloat(campaign.revenue.toString());
    const clicks = campaign.clicks;
    const impressions = campaign.impressions;
    const conversions = campaign.trackingClicks.filter((c) => c.converted).length;

    // Calculate ROI
    const roi = cost > 0 ? revenue - cost : revenue;
    const roiPercentage = cost > 0 ? ((revenue - cost) / cost) * 100 : 0;

    // Calculate CPA (Cost Per Acquisition)
    const cpa = conversions > 0 ? cost / conversions : 0;

    // Get target CPA from campaign metadata
    const metadata = campaign.metadata as any;
    const targetCPA = metadata?.targetCPA || 0;

    // Calculate conversion rate
    const conversionRate = clicks > 0 ? (conversions / clicks) * 100 : 0;

    // Get top performing creatives/materials
    const materials = await this.prisma.marketingMaterial.findMany({
      where: {
        affiliateId: campaign.affiliateId,
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        clicks: true,
        conversions: true,
      },
      orderBy: {
        conversions: 'desc',
      },
      take: 5,
    });

    const topCreatives = materials.map((m) => ({
      materialId: m.id,
      name: m.name,
      clicks: m.clicks,
      conversions: m.conversions,
      conversionRate: m.clicks > 0 ? (m.conversions / m.clicks) * 100 : 0,
    }));

    return {
      campaignId,
      campaignName: campaign.name,
      cost: Math.round(cost * 100) / 100,
      revenue: Math.round(revenue * 100) / 100,
      roi: Math.round(roi * 100) / 100,
      roiPercentage: Math.round(roiPercentage * 100) / 100,
      cpa: Math.round(cpa * 100) / 100,
      targetCPA,
      conversions,
      clicks,
      impressions,
      conversionRate: Math.round(conversionRate * 100) / 100,
      topCreatives,
    };
  }

  /**
   * Helper method to get previous period metrics for trend calculation
   */
  private async getPreviousPeriodMetrics(
    affiliateIds: string[],
    metric: 'revenue' | 'conversions' | 'players',
    startDate: Date,
    endDate: Date,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();

    if (metric === 'revenue') {
      const periodStart = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;
      const periodEnd = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}`;

      const data = await this.prisma.playerActivity.groupBy({
        by: ['affiliateId'],
        where: {
          affiliateId: { in: affiliateIds },
          period: { gte: periodStart, lte: periodEnd },
        },
        _sum: {
          netRevenue: true,
        },
      });

      data.forEach((item) => {
        result.set(item.affiliateId, parseFloat(item._sum.netRevenue?.toString() || '0'));
      });
    } else if (metric === 'conversions') {
      const data = await this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: {
          affiliateId: { in: affiliateIds },
          firstDepositDate: { gte: startDate, lte: endDate },
        },
        _count: {
          playerId: true,
        },
      });

      data.forEach((item) => {
        result.set(item.affiliateId, item._count.playerId);
      });
    } else if (metric === 'players') {
      const data = await this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: {
          affiliateId: { in: affiliateIds },
          registrationDate: { gte: startDate, lte: endDate },
        },
        _count: {
          playerId: true,
        },
      });

      data.forEach((item) => {
        result.set(item.affiliateId, item._count.playerId);
      });
    }

    return result;
  }
}
