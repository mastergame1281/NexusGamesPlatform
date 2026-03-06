import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface EnhancedPlayerReport {
  playerId: string;
  username: string;
  registrationDate: Date;
  firstDepositDate: Date | null;
  firstDepositAmount: number;
  totalDeposits: number;
  totalBets: number;
  totalWins: number;
  netResult: number;
  ggr: number;
  betCount: number;
  avgBetSize: number;
  lastActivityDate: Date | null;
  source: string | null;
  currency: string;
  status: 'ACTIVE' | 'INACTIVE';
}

@Injectable()
export class ReportingService {
  constructor(private prisma: PrismaService) {}

  async getPlayerReport(
    tenantId: string,
    affiliateId: string,
    startDate: Date,
    endDate: Date,
    options?: { status?: string; page?: number; limit?: number },
  ) {
    const page = options?.page || 1;
    const limit = Math.min(options?.limit || 20, 100);
    const skip = (page - 1) * limit;

    // Get date range for period filtering — supports both YYYY-MM and YYYY-MM-DD
    const startPeriod = `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`;
    const endPeriod = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-31`;

    // Calculate 30-day threshold for active status
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const where: any = {
      tenantId,
      affiliateId,
      registrationDate: { gte: startDate, lte: endDate },
    };

    // Get players with their activity data
    const [players, total] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { registrationDate: 'desc' },
        include: {
          activities: {
            where: {
              period: { gte: startPeriod, lte: endPeriod },
            },
          },
        },
      }),
      this.prisma.playerAttribution.count({ where }),
    ]);

    // Format player data with enhanced metrics
    const data: EnhancedPlayerReport[] = players.map((p: any) => {
      // Aggregate activity data across all periods
      const totalBets = p.activities.reduce(
        (sum: number, a: any) => sum + parseFloat(a.totalBets?.toString() || '0'),
        0,
      );
      const totalWins = p.activities.reduce(
        (sum: number, a: any) => sum + parseFloat(a.totalWins?.toString() || '0'),
        0,
      );
      const betCount = p.activities.reduce(
        (sum: number, a: any) => sum + (a.betCount || 0),
        0,
      );

      // Calculate derived metrics
      const netResult = totalWins - totalBets; // Player perspective (negative = player lost)
      const ggr = totalBets - totalWins; // Operator perspective (positive = operator profit)
      const avgBetSize = betCount > 0 ? totalBets / betCount : 0;

      // Determine last activity date from activities or registration
      const lastActivityDate = p.activities.length > 0
        ? new Date(Math.max(...p.activities.map((a: any) => new Date(a.updatedAt).getTime())))
        : p.firstDepositDate || p.registrationDate;

      // Determine status based on last activity
      const status: 'ACTIVE' | 'INACTIVE' = lastActivityDate && new Date(lastActivityDate) >= thirtyDaysAgo
        ? 'ACTIVE'
        : 'INACTIVE';

      // Mask username for privacy (show first 2 chars + ***)
      const rawUsername = (p as any).username || `player_${p.playerId.slice(0, 8)}`;
      const maskedUsername = rawUsername.length > 2 ? rawUsername.slice(0, 2) + '***' : rawUsername;

      return {
        playerId: p.playerId,
        username: maskedUsername,
        registrationDate: p.registrationDate,
        firstDepositDate: p.firstDepositDate,
        firstDepositAmount: parseFloat(p.firstDepositAmount?.toString() || '0'),
        totalDeposits: parseFloat(p.firstDepositAmount?.toString() || '0'), // Use first deposit as proxy
        totalBets: Math.round(totalBets * 100) / 100,
        totalWins: Math.round(totalWins * 100) / 100,
        netResult: Math.round(netResult * 100) / 100,
        ggr: Math.round(ggr * 100) / 100,
        betCount,
        avgBetSize: Math.round(avgBetSize * 100) / 100,
        lastActivityDate,
        source: p.source,
        currency: 'USD',
        status,
      };
    });

    // Apply status filter if provided
    const filteredData = options?.status
      ? data.filter((d) => d.status === options.status)
      : data;

    // Calculate summary
    const summaryTotalBets = filteredData.reduce((sum, p) => sum + p.totalBets, 0);
    const summaryTotalWins = filteredData.reduce((sum, p) => sum + p.totalWins, 0);
    const summaryGgr = filteredData.reduce((sum, p) => sum + p.ggr, 0);
    const totalDeposits = filteredData.reduce((sum, p) => sum + p.totalDeposits, 0);

    return {
      success: true,
      data: filteredData,
      pagination: {
        page,
        limit,
        total: options?.status ? filteredData.length : total,
        totalPages: Math.ceil((options?.status ? filteredData.length : total) / limit),
      },
      summary: {
        totalPlayers: options?.status ? filteredData.length : total,
        totalDeposits: Math.round(totalDeposits * 100) / 100,
        totalBets: Math.round(summaryTotalBets * 100) / 100,
        totalWins: Math.round(summaryTotalWins * 100) / 100,
        totalGgr: Math.round(summaryGgr * 100) / 100,
        activePlayers: filteredData.filter((p) => p.status === 'ACTIVE').length,
        inactivePlayers: filteredData.filter((p) => p.status === 'INACTIVE').length,
      },
    };
  }

  async getCommissionReport(tenantId: string, affiliateId: string, period: string) {
    const commissions = await this.prisma.commission.findMany({
      where: { tenantId, affiliateId, period },
    });

    const total = commissions.reduce((sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()), 0);
    const byType = commissions.reduce((acc: any, c: any) => {
      acc[c.commissionType] = (acc[c.commissionType] || 0) + parseFloat(c.commissionAmount.toString());
      return acc;
    }, {} as Record<string, number>);

    return { total, count: commissions.length, byType };
  }

  async getPerformanceMetrics(tenantId: string, affiliateId: string, period: string) {
    const [players, clicks, commissions] = await Promise.all([
      this.prisma.playerAttribution.count({ where: { tenantId, affiliateId } }),
      this.prisma.trackingClick.count({ where: { tenantId, affiliateId } }),
      this.prisma.commission.findMany({ where: { tenantId, affiliateId, period } }),
    ]);

    const totalCommission = commissions.reduce((sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()), 0);

    return {
      totalPlayers: players,
      totalClicks: clicks,
      totalCommissions: totalCommission,
      avgCommissionPerPlayer: players > 0 ? totalCommission / players : 0,
    };
  }
}
