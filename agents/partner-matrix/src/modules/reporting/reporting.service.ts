import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportingService {
  constructor(private prisma: PrismaService) {}

  async getPlayerReport(
    affiliateId: string,
    startDate: Date,
    endDate: Date,
    options?: { status?: string; page?: number; limit?: number },
  ) {
    const page = options?.page || 1;
    const limit = Math.min(options?.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = {
      affiliateId,
      registrationDate: { gte: startDate, lte: endDate },
    };

    if (options?.status) {
      where.status = options.status;
    }

    const [players, total, allPlayers] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { registrationDate: 'desc' },
      }),
      this.prisma.playerAttribution.count({ where }),
      this.prisma.playerAttribution.findMany({
        where: { affiliateId, registrationDate: { gte: startDate, lte: endDate } },
        select: {
          firstDepositDate: true,
          firstDepositAmount: true,
        },
      }),
    ]);

    // Calculate summary from first deposit amounts
    const totalDeposits = allPlayers.reduce(
      (sum: number, p: any) => sum + parseFloat(p.firstDepositAmount?.toString() || '0'),
      0,
    );
    const totalNetRevenue = totalDeposits; // Use first deposits as proxy for net revenue

    // Format player data per spec
    const data = players.map((p: any) => ({
      playerId: p.playerId,
      username: p.username || `player_${p.playerId.slice(0, 8)}`,
      registrationDate: p.registrationDate,
      firstDepositDate: p.firstDepositDate,
      firstDepositAmount: parseFloat(p.firstDepositAmount?.toString() || '0'),
      totalDeposits: parseFloat(p.totalDeposits?.toString() || '0'),
      totalWithdrawals: parseFloat(p.totalWithdrawals?.toString() || '0'),
      netRevenue: parseFloat(p.netRevenue?.toString() || '0'),
      currency: p.currency || 'USD',
      source: p.source,
      status: p.status || 'ACTIVE',
    }));

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        totalPlayers: total,
        totalDeposits,
        totalNetRevenue,
      },
    };
  }

  async getCommissionReport(affiliateId: string, period: string) {
    const commissions = await this.prisma.commission.findMany({
      where: { affiliateId, period },
    });

    const total = commissions.reduce((sum: number, c: any) => sum + parseFloat(c.commissionAmount.toString()), 0);
    const byType = commissions.reduce((acc: any, c: any) => {
      acc[c.commissionType] = (acc[c.commissionType] || 0) + parseFloat(c.commissionAmount.toString());
      return acc;
    }, {} as Record<string, number>);

    return { total, count: commissions.length, byType };
  }

  async getPerformanceMetrics(affiliateId: string, period: string) {
    const [players, clicks, commissions] = await Promise.all([
      this.prisma.playerAttribution.count({ where: { affiliateId } }),
      this.prisma.trackingClick.count({ where: { affiliateId } }),
      this.prisma.commission.findMany({ where: { affiliateId, period } }),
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
