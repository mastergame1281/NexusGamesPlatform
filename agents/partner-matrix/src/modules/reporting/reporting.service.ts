import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ReportingService {
  constructor(private prisma: PrismaService) {}

  async getPlayerReport(affiliateId: string, startDate: Date, endDate: Date) {
    const players = await this.prisma.playerAttribution.findMany({
      where: {
        affiliateId,
        registrationDate: { gte: startDate, lte: endDate },
      },
    });

    const withDeposits = players.filter((p: any) => p.firstDepositDate).length;

    return {
      totalPlayers: players.length,
      depositingPlayers: withDeposits,
      conversionRate: players.length > 0 ? (withDeposits / players.length) * 100 : 0,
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
