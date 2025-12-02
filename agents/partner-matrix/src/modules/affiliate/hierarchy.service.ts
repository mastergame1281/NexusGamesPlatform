import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HierarchyService {
  constructor(private prisma: PrismaService) {}

  async getHierarchy(affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
      include: {
        parent: true,
        children: {
          include: {
            _count: {
              select: {
                children: true,
                attributions: true,
              },
            },
          },
        },
      },
    });

    return affiliate;
  }

  async getUpline(affiliateId: string): Promise<any[]> {
    const upline = [];
    let current = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
      include: { parent: true },
    });

    while (current?.parent) {
      upline.push({
        id: current.parent.id,
        code: current.parent.code,
        companyName: current.parent.companyName,
        type: current.parent.type,
        tierLevel: current.parent.tierLevel,
      });
      current = await this.prisma.affiliate.findUnique({
        where: { id: current.parent.id },
        include: { parent: true },
      });
    }

    return upline;
  }

  async getDownline(affiliateId: string, depth: number = 3): Promise<any[]> {
    const downline = await this.getDownlineRecursive(affiliateId, depth, 0);
    return downline;
  }

  private async getDownlineRecursive(
    affiliateId: string,
    maxDepth: number,
    currentDepth: number,
  ): Promise<any[]> {
    if (currentDepth >= maxDepth) {
      return [];
    }

    const children = await this.prisma.affiliate.findMany({
      where: { parentId: affiliateId },
      include: {
        _count: {
          select: {
            children: true,
            attributions: true,
            commissions: true,
          },
        },
      },
    });

    const result = [];
    for (const child of children) {
      const subChildren = await this.getDownlineRecursive(
        child.id,
        maxDepth,
        currentDepth + 1,
      );

      result.push({
        ...child,
        children: subChildren,
        depth: currentDepth + 1,
      });
    }

    return result;
  }

  async getAttributionChain(playerId: string) {
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
      include: {
        affiliate: true,
      },
    });

    if (!attribution) {
      return null;
    }

    // Get upline for commission distribution
    const upline = await this.getUpline(attribution.affiliateId);

    return {
      player: playerId,
      directAffiliate: attribution.affiliate,
      chain: upline,
      fullChain: [attribution.affiliate, ...upline],
    };
  }

  async countTotalDownline(affiliateId: string): Promise<number> {
    const downline = await this.getDownline(affiliateId, 10); // Max 10 levels
    return this.countNodes(downline);
  }

  private countNodes(nodes: any[]): number {
    let count = nodes.length;
    for (const node of nodes) {
      if (node.children && node.children.length > 0) {
        count += this.countNodes(node.children);
      }
    }
    return count;
  }

  async getNetworkStats(affiliateId: string) {
    const [totalDownline, directChildren, activeDownline, totalPlayers, revenueData] =
      await Promise.all([
        this.countTotalDownline(affiliateId),
        this.prisma.affiliate.count({ where: { parentId: affiliateId } }),
        this.prisma.affiliate.count({ where: { parentId: affiliateId, status: 'ACTIVE' } }),
        this.prisma.playerAttribution.count({ where: { affiliateId } }),
        this.prisma.commission.aggregate({
          where: { affiliateId, status: 'PAID' },
          _sum: { commissionAmount: true },
        }),
      ]);

    return {
      totalDownline,
      directChildren,
      activeDownline,
      totalPlayers,
      totalRevenue: parseFloat(revenueData._sum.commissionAmount?.toString() || '0'),
      currency: 'USD',
    };
  }
}
