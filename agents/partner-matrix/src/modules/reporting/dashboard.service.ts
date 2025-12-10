import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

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
        where: { tenantId, affiliateId, status: 'PENDING' },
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
}
