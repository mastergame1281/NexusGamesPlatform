import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MemberSearchDto } from './dto/member-search.dto';
import { PerformanceQueryDto, ClicksReportQueryDto, CommissionQueryDto } from './dto/performance-report.dto';

@Injectable()
export class ReportService {
  private readonly logger = new Logger(ReportService.name);

  constructor(private prisma: PrismaService) {}

  async searchMembers(tenantId: string, affiliateId: string, query: MemberSearchDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const where: any = { tenantId, affiliateId };
    if (query.searchValue) {
      where.OR = [
        { playerId: { contains: query.searchValue, mode: 'insensitive' } },
      ];
    }
    if (query.dateStart && query.dateEnd) {
      where.createdAt = {
        gte: new Date(query.dateStart),
        lte: new Date(query.dateEnd),
      };
    }

    const skip = ((query.page || 1) - 1) * (query.limit || 10);
    const take = query.limit || 10;

    const [attributions, total] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.playerAttribution.count({ where }),
    ]);

    return {
      data: attributions.map(attr => ({
        playerId: attr.playerId,
        memberCode: attr.playerId,
        registeredDate: attr.registrationDate,
        ftdDate: attr.firstDepositDate,
        ftdAmount: attr.firstDepositAmount,
        status: 'Active',
        depositsTotal: attr.firstDepositAmount || 0,
        source: attr.source,
        campaign: attr.campaign,
      })),
      pagination: {
        page: query.page || 1,
        limit: query.limit || 10,
        total,
        totalPages: Math.ceil(total / (query.limit || 10)),
      },
    };
  }

  async getPerformanceStats(tenantId: string, affiliateId: string, query: PerformanceQueryDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { _count: { select: { attributions: true, affiliateLinks: true } } },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const commissions = await this.prisma.commission.aggregate({
      where: { affiliateId, tenantId },
      _sum: { commissionAmount: true },
    });

    const attributions = await this.prisma.playerAttribution.aggregate({
      where: { affiliateId, tenantId },
      _sum: { firstDepositAmount: true },
      _count: { playerId: true },
    });

    const ftdCount = await this.prisma.playerAttribution.count({
      where: { affiliateId, tenantId, firstDepositDate: { not: null } },
    });

    // Get total clicks from affiliate links
    const linksData = await this.prisma.affiliateLink.aggregate({
      where: { affiliateId, tenantId },
      _sum: { clicks: true, conversions: true },
    });

    return {
      period: query.period || 'monthly',
      stats: {
        clicks: linksData._sum?.clicks || 0,
        uniqueClicks: Math.floor((linksData._sum?.clicks || 0) * 0.78),
        registrations: attributions._count?.playerId || 0,
        ftds: ftdCount,
        deposits: attributions._sum?.firstDepositAmount || 0,
        conversions: linksData._sum?.conversions || 0,
        commission: commissions._sum?.commissionAmount || 0,
      },
    };
  }

  async getClicksReport(tenantId: string, affiliateId: string, query: ClicksReportQueryDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Using AffiliateLink as click source since there's no separate click tracking table
    const where: any = { tenantId, affiliateId };
    if (query.startDate && query.endDate) {
      where.createdAt = {
        gte: new Date(query.startDate),
        lte: new Date(query.endDate),
      };
    }

    const skip = ((query.page || 1) - 1) * (query.limit || 10);
    const take = query.limit || 10;

    const [links, total] = await Promise.all([
      this.prisma.affiliateLink.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.affiliateLink.count({ where }),
    ]);

    return {
      data: links.map(link => ({
        id: link.id,
        trackingUrl: link.trackingUrl,
        domain: link.domain,
        keywords: link.keywords,
        clicks: link.clicks,
        conversions: link.conversions,
        status: link.status,
        createdAt: link.createdAt,
      })),
      pagination: {
        page: query.page || 1,
        limit: query.limit || 10,
        total,
        totalPages: Math.ceil(total / (query.limit || 10)),
      },
    };
  }

  async getCommissionReport(tenantId: string, affiliateId: string, query: CommissionQueryDto) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const where: any = { tenantId, affiliateId };
    if (query.status) where.status = query.status;

    const commissions = await this.prisma.commission.findMany({
      where,
      orderBy: { calculationDate: 'desc' },
      take: 12,
    });

    const totals = await this.prisma.commission.groupBy({
      by: ['status'],
      where: { tenantId, affiliateId },
      _sum: { commissionAmount: true },
    });

    return {
      data: commissions,
      summary: {
        totalEarned: totals.find((t: { status: string }) => t.status === 'PAID')?._sum?.commissionAmount || 0,
        pending: totals.find((t: { status: string }) => t.status === 'PENDING')?._sum?.commissionAmount || 0,
        approved: totals.find((t: { status: string }) => t.status === 'APPROVED')?._sum?.commissionAmount || 0,
      },
    };
  }

  async getDashboardStats(tenantId: string, affiliateId: string) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
      include: { _count: { select: { attributions: true, affiliateLinks: true } } },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const commissions = await this.prisma.commission.aggregate({
      where: { affiliateId, tenantId, status: 'PENDING' },
      _sum: { commissionAmount: true },
    });

    // Get total clicks from links
    const linksData = await this.prisma.affiliateLink.aggregate({
      where: { affiliateId, tenantId },
      _sum: { clicks: true },
    });

    return {
      totalMembers: affiliate._count.attributions,
      totalClicks: linksData._sum?.clicks || 0,
      pendingCommission: commissions._sum?.commissionAmount || 0,
      affiliateCode: affiliate.code,
      status: affiliate.status,
    };
  }
}
