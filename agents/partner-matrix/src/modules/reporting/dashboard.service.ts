import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getAffiliateDashboard(affiliateId: string) {
    const today = new Date();
    const last30Days = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [clicks, players, pendingCommissions, paidCommissions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: { affiliateId, timestamp: { gte: last30Days } },
      }),
      this.prisma.playerAttribution.count({ where: { affiliateId } }),
      this.prisma.commission.aggregate({
        where: { affiliateId, status: 'PENDING' },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { affiliateId, status: 'PAID' },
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
}
