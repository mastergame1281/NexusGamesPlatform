import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HierarchyService {
  constructor(private prisma: PrismaService) {}

  /**
   * Validate affiliate exists in tenant
   */
  private async validateAffiliateInTenant(tenantId: string, affiliateId: string): Promise<void> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }
  }

  /**
   * Get affiliate hierarchy within tenant
   */
  async getHierarchy(tenantId: string, affiliateId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    await this.validateAffiliateInTenant(tenantId, affiliateId);

    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: {
        parent: true,
        children: {
          where: { tenantId },  // Only same-tenant children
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

  /**
   * Get upline affiliates within tenant
   */
  async getUpline(tenantId: string, affiliateId: string): Promise<any[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    await this.validateAffiliateInTenant(tenantId, affiliateId);

    const upline = [];
    let current = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { parent: true },
    });

    while (current?.parent) {
      // Verify parent is in same tenant
      if (current.parent.tenantId !== tenantId) {
        break;
      }
      upline.push({
        id: current.parent.id,
        code: current.parent.code,
        companyName: current.parent.companyName,
        type: current.parent.type,
        tierLevel: current.parent.tierLevel,
      });
      current = await this.prisma.affiliate.findFirst({
        where: { id: current.parent.id, tenantId },
        include: { parent: true },
      });
    }

    return upline;
  }

  /**
   * Get downline tree within tenant
   */
  async getDownline(tenantId: string, affiliateId: string, depth: number = 3): Promise<any[]> {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    await this.validateAffiliateInTenant(tenantId, affiliateId);

    const downline = await this.getDownlineRecursive(tenantId, affiliateId, depth, 0);
    return downline;
  }

  private async getDownlineRecursive(
    tenantId: string,
    affiliateId: string,
    maxDepth: number,
    currentDepth: number,
  ): Promise<any[]> {
    if (currentDepth >= maxDepth) {
      return [];
    }

    const children = await this.prisma.affiliate.findMany({
      where: { parentId: affiliateId, tenantId },  // Same tenant only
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
        tenantId,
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

  /**
   * Get attribution chain for player within tenant
   */
  async getAttributionChain(tenantId: string, playerId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    const attribution = await this.prisma.playerAttribution.findFirst({
      where: { playerId, tenantId },
      include: {
        affiliate: true,
      },
    });

    if (!attribution) {
      return null;
    }

    // Get upline for commission distribution (same tenant)
    const upline = await this.getUpline(tenantId, attribution.affiliateId);

    return {
      player: playerId,
      directAffiliate: attribution.affiliate,
      chain: upline,
      fullChain: [attribution.affiliate, ...upline],
    };
  }

  /**
   * Count total downline within tenant
   */
  async countTotalDownline(tenantId: string, affiliateId: string): Promise<number> {
    const downline = await this.getDownline(tenantId, affiliateId, 10); // Max 10 levels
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

  /**
   * Get network statistics within tenant
   */
  async getNetworkStats(tenantId: string, affiliateId: string) {
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }

    await this.validateAffiliateInTenant(tenantId, affiliateId);

    const [totalDownline, directChildren, activeDownline, totalPlayers, revenueData] =
      await Promise.all([
        this.countTotalDownline(tenantId, affiliateId),
        this.prisma.affiliate.count({ where: { parentId: affiliateId, tenantId } }),
        this.prisma.affiliate.count({ where: { parentId: affiliateId, tenantId, status: 'ACTIVE' } }),
        this.prisma.playerAttribution.count({ where: { affiliateId, tenantId } }),
        this.prisma.commission.aggregate({
          where: { affiliateId, tenantId, status: 'PAID' },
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
