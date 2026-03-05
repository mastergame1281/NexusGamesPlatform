import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { MemberSearchDto } from './dto/member-search.dto';
import { PerformanceQueryDto, ClicksReportQueryDto, CommissionQueryDto, ActivityQueryDto, PlayerPerformanceQueryDto, DailyStatsQueryDto, ProductBreakdownQueryDto, PresetPeriod } from './dto/performance-report.dto';
import { ExportMembersDto, ExportFormat } from './dto/export-members.dto';
import { BettingHistoryQueryDto, BettingHistoryResponse, BetOutcome, GameType } from './dto/betting-history.dto';
import { TransactionsQueryDto, TransactionType, TransactionStatus, MemberTransactionsResponse } from './dto/member-transactions.dto';
import { DownlinePerformanceQueryDto } from './dto/downline-performance.dto';
import { GammatrixIntegration, GammatrixPlayerProfile } from '../integration/gammatrix.integration';

@Injectable()
export class ReportService {
  private readonly logger = new Logger(ReportService.name);

  constructor(
    private prisma: PrismaService,
    private gammatrixIntegration: GammatrixIntegration,
  ) {}

  /**
   * Resolve usernames for player attributions that are missing metadata.username.
   * Batch-fetches from gammatrix-core and lazy-backfills the metadata.
   * Returns a Map of playerId -> username.
   */
  private async resolvePlayerUsernames(
    attributions: Array<{ playerId: string; metadata: any }>,
  ): Promise<Map<string, GammatrixPlayerProfile>> {
    const missingIds = attributions
      .filter(a => {
        const meta = a.metadata as Record<string, any> | null;
        return !meta?.username;
      })
      .map(a => a.playerId);

    if (!missingIds.length) return new Map();

    const profiles = await this.gammatrixIntegration.getPlayerProfiles(missingIds);

    // Lazy backfill: update metadata for players that were missing usernames
    for (const [playerId, profile] of profiles) {
      this.prisma.playerAttribution.update({
        where: { playerId },
        data: {
          metadata: {
            ...(attributions.find(a => a.playerId === playerId)?.metadata as Record<string, any> || {}),
            username: profile.username,
            email: profile.email,
          },
        },
      }).catch(err => this.logger.warn(`Lazy backfill failed for ${playerId}: ${err.message}`));
    }

    return profiles;
  }

  async searchMembers(tenantId: string, affiliateId: string, query: MemberSearchDto) {
    const [affiliate, tenantConfig] = await Promise.all([
      this.prisma.affiliate.findFirst({
        where: { id: affiliateId, tenantId },
        include: {
          affiliateLinks: { where: { status: 'ACTIVE' }, take: 1 },
        },
      }),
      this.prisma.tenantAffiliateConfig.findUnique({
        where: { tenantId },
      }),
    ]);
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const where: any = { tenantId, affiliateId };

    // Filter by username - search both playerId and metadata.username
    if (query.username?.trim()) {
      where.OR = [
        { playerId: { contains: query.username.trim(), mode: 'insensitive' } },
        { metadata: { path: ['username'], string_contains: query.username.trim() } },
      ];
    }

    // Filter by registration date range (these are dates, keep as-is)
    if (query.registeredDateFrom || query.registeredDateTo) {
      where.registrationDate = {};
      if (query.registeredDateFrom) {
        where.registrationDate.gte = new Date(query.registeredDateFrom);
      }
      if (query.registeredDateTo) {
        where.registrationDate.lte = new Date(query.registeredDateTo + 'T23:59:59.999Z');
      }
    }

    // Filter by currency - ONLY if non-empty
    if (query.currencyType?.trim()) {
      where.metadata = { path: ['currency'], equals: query.currencyType.trim() };
    }

    // Filter by last deposit date - ONLY if non-empty
    if (query.lastDepositSince?.trim()) {
      where.firstDepositDate = { gte: new Date(query.lastDepositSince) };
    }

    const skip = ((query.page || 1) - 1) * (query.limit || 10);
    const take = query.limit || 10;

    // Get attributions with related activities for lastBetTime
    const [attributions, total] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take,
        orderBy: { registrationDate: 'desc' },
        include: {
          activities: {
            orderBy: { updatedAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.playerAttribution.count({ where }),
    ]);

    // Build affiliate URL from link or tenant tracking domain
    const affiliateLink = affiliate.affiliateLinks?.[0];
    const trackingDomain = tenantConfig?.trackingDomain || affiliateLink?.domain;
    const refCode = affiliateLink?.keywords || affiliate.code;
    const baseUrl = affiliateLink?.trackingUrl || (trackingDomain ? `https://${trackingDomain}?ref=${refCode}` : null);

    // Resolve missing usernames from gammatrix-core (lazy backfill)
    const playerProfiles = await this.resolvePlayerUsernames(attributions);

    // Calculate 30-day threshold for active status
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return {
      data: attributions.map(attr => {
        const metadata = attr.metadata as Record<string, any> | null;
        const profile = playerProfiles.get(attr.playerId);
        const lastActivity = attr.activities?.[0];
        const lastActivityDate = lastActivity?.updatedAt || attr.firstDepositDate || attr.registrationDate;
        const isActive = lastActivityDate && new Date(lastActivityDate) >= thirtyDaysAgo;

        return {
          // Required fields
          id: attr.playerId,
          registeredTime: attr.registrationDate,
          username: metadata?.username || profile?.username || ('*******' + attr.playerId.slice(-4)),
          affiliateUrl: baseUrl,
          phoneNumber: metadata?.phoneNumber || metadata?.phone || null,
          emailAddress: metadata?.email || metadata?.emailAddress || null,
          lastLoginIP: metadata?.lastLoginIP || metadata?.ipAddress || null,
          signUpSource: attr.source || 'direct',
          lastLoginTime: metadata?.lastLoginTime || lastActivity?.updatedAt || null,
          lastDeposit: attr.firstDepositDate,
          lastBetTime: lastActivity?.updatedAt || null,
          currencyType: metadata?.currency || affiliate.defaultCurrency || 'BDT',
          status: isActive ? 'active' : 'inactive',

          // Additional useful fields
          ftdAmount: attr.firstDepositAmount,
          campaign: attr.campaign,
          medium: attr.medium,
          tags: attr.tags,
        };
      }),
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

    // Count unique clicks by distinct IP address from TrackingClick records
    const uniqueClickRecords = await this.prisma.trackingClick.findMany({
      where: { affiliateId, tenantId },
      select: { ipAddress: true },
      distinct: ['ipAddress'],
    });
    const uniqueClickCount = uniqueClickRecords.length;

    return {
      period: query.period || 'monthly',
      stats: {
        clicks: linksData._sum?.clicks || 0,
        uniqueClicks: uniqueClickCount,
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

  async getMemberByUsername(tenantId: string, affiliateId: string, username: string) {
    // Verify affiliate access
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Find member by playerId (username)
    const member = await this.prisma.playerAttribution.findFirst({
      where: {
        playerId: username,
        tenantId,
        affiliateId,
      },
      include: {
        activities: {
          take: 5,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!member) throw new NotFoundException('Member not found');

    // Calculate 30-day threshold for active status
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const lastActivity = member.firstDepositDate || member.registrationDate;
    const status = lastActivity && new Date(lastActivity) >= thirtyDaysAgo ? 'Active' : 'Inactive';

    // Get commission totals for this member
    const commissions = await this.prisma.commission.aggregate({
      where: { tenantId, playerId: member.playerId },
      _sum: { commissionAmount: true, netRevenue: true },
    });

    return {
      playerId: member.playerId,
      memberCode: member.playerId,
      registeredDate: member.registrationDate,
      ftdDate: member.firstDepositDate,
      ftdAmount: member.firstDepositAmount,
      status,
      source: member.source,
      campaign: member.campaign,
      totalRevenue: commissions._sum?.netRevenue || 0,
      totalCommission: commissions._sum?.commissionAmount || 0,
      recentActivity: member.activities.map(act => ({
        period: act.period,
        totalBets: act.totalBets,
        totalWins: act.totalWins,
        netRevenue: act.netRevenue,
        betCount: act.betCount,
      })),
    };
  }

  async getMemberActivity(tenantId: string, affiliateId: string, username: string, query: ActivityQueryDto) {
    // Verify affiliate access
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Verify member belongs to this affiliate
    const member = await this.prisma.playerAttribution.findFirst({
      where: {
        playerId: username,
        tenantId,
        affiliateId,
      },
    });
    if (!member) throw new NotFoundException('Member not found');

    // Build where clause for activities
    const where: any = {
      tenantId,
      playerId: username,
      affiliateId,
    };

    // Apply date filters if provided
    if (query.dateFrom || query.dateTo) {
      // Filter by period field — supports both YYYY-MM (legacy) and YYYY-MM-DD (daily) formats
      const periodFilter: any = {};
      if (query.dateFrom) {
        const fromDate = new Date(query.dateFrom);
        // Use YYYY-MM as lower bound (matches both monthly and daily records for that month)
        periodFilter.gte = `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}`;
      }
      if (query.dateTo) {
        const toDate = new Date(query.dateTo);
        // Use YYYY-MM-31 as upper bound to include all daily records in that month
        periodFilter.lte = `${toDate.getFullYear()}-${String(toDate.getMonth() + 1).padStart(2, '0')}-31`;
      }
      if (Object.keys(periodFilter).length > 0) {
        where.period = periodFilter;
      }
    }

    // Pagination
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    // Fetch activities with pagination
    const [activities, total] = await Promise.all([
      this.prisma.playerActivity.findMany({
        where,
        skip,
        take: limit,
        orderBy: { period: 'desc' },
      }),
      this.prisma.playerActivity.count({ where }),
    ]);

    // Calculate summary
    const summary = await this.prisma.playerActivity.aggregate({
      where: { tenantId, playerId: username, affiliateId },
      _sum: {
        totalBets: true,
        totalWins: true,
        netRevenue: true,
        betCount: true,
      },
    });

    return {
      data: activities.map(act => ({
        id: act.id,
        period: act.period,
        type: 'betting', // Activity type
        totalBets: act.totalBets,
        totalWins: act.totalWins,
        netRevenue: act.netRevenue,
        betCount: act.betCount,
        createdAt: act.createdAt,
        updatedAt: act.updatedAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        totalBets: summary._sum?.totalBets || 0,
        totalWins: summary._sum?.totalWins || 0,
        netRevenue: summary._sum?.netRevenue || 0,
        totalBetCount: summary._sum?.betCount || 0,
      },
    };
  }

  async exportMembers(tenantId: string, affiliateId: string, query: ExportMembersDto): Promise<string> {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    const where: any = { tenantId, affiliateId };

    // Apply date filters
    if (query.dateFrom || query.dateTo) {
      where.registrationDate = {};
      if (query.dateFrom) {
        where.registrationDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.registrationDate.lte = new Date(query.dateTo);
      }
    }

    // Fetch all members for export (no pagination for export)
    const attributions = await this.prisma.playerAttribution.findMany({
      where,
      orderBy: { registrationDate: 'desc' },
    });

    // Calculate 30-day threshold for active status
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Transform data
    const members = attributions.map(attr => {
      const lastActivity = attr.firstDepositDate || attr.registrationDate;
      const status = lastActivity && new Date(lastActivity) >= thirtyDaysAgo ? 'Active' : 'Inactive';

      return {
        playerId: attr.playerId,
        memberCode: attr.playerId,
        registeredDate: attr.registrationDate?.toISOString() || '',
        ftdDate: attr.firstDepositDate?.toISOString() || '',
        ftdAmount: attr.firstDepositAmount?.toString() || '0',
        status,
        source: attr.source || '',
        campaign: attr.campaign || '',
      };
    });

    // Apply status filter if provided
    const filteredMembers = query.status
      ? members.filter(m => m.status.toLowerCase() === query.status?.toLowerCase())
      : members;

    // Generate output based on format
    if (query.format === ExportFormat.JSON) {
      return JSON.stringify(filteredMembers, null, 2);
    }

    // Default to CSV format
    return this.generateCsv(filteredMembers);
  }

  private generateCsv(data: Array<Record<string, any>>): string {
    if (data.length === 0) {
      return 'playerId,memberCode,registeredDate,ftdDate,ftdAmount,status,source,campaign\n';
    }

    const headers = Object.keys(data[0]);
    const headerRow = headers.join(',');

    const dataRows = data.map(row => {
      return headers.map(header => {
        const value = row[header];
        // Escape values that contain commas, quotes, or newlines
        if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value ?? '';
      }).join(',');
    });

    return [headerRow, ...dataRows].join('\n');
  }

  async getDownlinePerformance(tenantId: string, affiliateId: string, query: DownlinePerformanceQueryDto) {
    // Verify the parent affiliate exists
    const [affiliate, tenantConfig] = await Promise.all([
      this.prisma.affiliate.findFirst({
        where: { id: affiliateId, tenantId },
      }),
      this.prisma.tenantAffiliateConfig.findUnique({ where: { tenantId } }),
    ]);
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Build date filter for player attributions and commissions
    const dateFilter: any = {};
    if (query.dateFrom) {
      dateFilter.gte = new Date(query.dateFrom);
    }
    if (query.dateTo) {
      dateFilter.lte = new Date(query.dateTo);
    }

    // Get pagination params
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const hierarchyLevel = query.hierarchyLevel || 1;

    // Build sub-affiliate filter
    const subAffiliateWhere: any = { tenantId };

    // If specific downlineId requested, filter to that affiliate only
    if (query.downlineId) {
      subAffiliateWhere.id = query.downlineId;
      subAffiliateWhere.parentId = affiliateId; // Ensure it's actually a child
    } else if (hierarchyLevel === 1) {
      // Direct children only
      subAffiliateWhere.parentId = affiliateId;
    } else {
      // Multi-level hierarchy: get all descendants up to hierarchyLevel
      const descendantIds = await this.getDescendantIds(tenantId, affiliateId, hierarchyLevel);
      subAffiliateWhere.id = { in: descendantIds };
    }

    // Get sub-affiliates with their links for click data
    const [subAffiliates, totalSubAffiliates] = await Promise.all([
      this.prisma.affiliate.findMany({
        where: subAffiliateWhere,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          affiliateLinks: { select: { clicks: true, conversions: true } },
        },
      }),
      this.prisma.affiliate.count({
        where: subAffiliateWhere,
      }),
    ]);

    // Get performance data for each sub-affiliate
    const subAffiliateIds = subAffiliates.map(sa => sa.id);

    // Build attribution where clause with optional date filter
    const attributionWhere: any = {
      tenantId,
      affiliateId: { in: subAffiliateIds },
    };
    if (Object.keys(dateFilter).length > 0) {
      attributionWhere.registrationDate = dateFilter;
    }

    // Build activity where clause for turnover and performance data
    const activityWhere: any = {
      tenantId,
      affiliateId: { in: subAffiliateIds },
    };
    if (query.dateFrom || query.dateTo) {
      const fromPeriod = query.dateFrom ? new Date(query.dateFrom).toISOString().slice(0, 7) : undefined;
      const toPeriod = query.dateTo ? new Date(query.dateTo).toISOString().slice(0, 7) + '-31' : undefined;
      if (fromPeriod && toPeriod) {
        activityWhere.period = { gte: fromPeriod, lte: toPeriod };
      } else if (fromPeriod) {
        activityWhere.period = { gte: fromPeriod };
      } else if (toPeriod) {
        activityWhere.period = { lte: toPeriod };
      }
    }

    // Build commission where clause with optional date and currency filter
    const commissionWhere: any = {
      tenantId,
      affiliateId: { in: subAffiliateIds },
    };
    if (Object.keys(dateFilter).length > 0) {
      commissionWhere.calculationDate = dateFilter;
    }
    if (query.currency) {
      commissionWhere.currency = query.currency.toUpperCase();
    }

    // Build withdrawal where clause with optional date filter
    const withdrawalWhere: any = {
      tenantId,
      affiliateId: { in: subAffiliateIds },
    };
    if (Object.keys(dateFilter).length > 0) {
      withdrawalWhere.withdrawalDate = dateFilter;
    }

    // Get aggregated data for all sub-affiliates
    const [attributionsByAffiliate, activitiesByAffiliate, commissionsByAffiliate, withdrawalsByAffiliate] = await Promise.all([
      this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: attributionWhere,
        _count: { playerId: true },
        _sum: { firstDepositAmount: true },
      }),
      this.prisma.playerActivity.groupBy({
        by: ['affiliateId'],
        where: activityWhere,
        _sum: { totalBets: true, totalWins: true, netRevenue: true, bonusAmount: true },
        _count: { id: true },
      }),
      this.prisma.commission.groupBy({
        by: ['affiliateId'],
        where: commissionWhere,
        _sum: { commissionAmount: true, netRevenue: true },
      }),
      this.prisma.playerWithdrawal.groupBy({
        by: ['affiliateId'],
        where: withdrawalWhere,
        _sum: { amount: true },
      }),
    ]);

    // Get FTD counts separately
    const ftdCounts = await this.prisma.playerAttribution.groupBy({
      by: ['affiliateId'],
      where: {
        ...attributionWhere,
        firstDepositDate: { not: null },
      },
      _count: { playerId: true },
    });

    // Get distinct IP counts per sub-affiliate for accurate unique click counts
    const clickWhere: any = { tenantId, affiliateId: { in: subAffiliateIds } };
    if (Object.keys(dateFilter).length > 0) {
      clickWhere.timestamp = dateFilter;
    }
    const uniqueClickRows = await this.prisma.trackingClick.findMany({
      where: clickWhere,
      select: { affiliateId: true, ipAddress: true },
      distinct: ['affiliateId', 'ipAddress'],
    });
    const uniqueClicksMap = new Map<string, number>();
    for (const row of uniqueClickRows) {
      uniqueClicksMap.set(row.affiliateId, (uniqueClicksMap.get(row.affiliateId) || 0) + 1);
    }

    // Create lookup maps
    const attributionsMap = new Map(
      attributionsByAffiliate.map(a => [a.affiliateId, a]),
    );
    const activitiesMap = new Map(
      activitiesByAffiliate.map(a => [a.affiliateId, a]),
    );
    const commissionsMap = new Map(
      commissionsByAffiliate.map(c => [c.affiliateId, c]),
    );
    const withdrawalsMap = new Map(
      withdrawalsByAffiliate.map(w => [w.affiliateId, w]),
    );
    const ftdCountsMap = new Map(
      ftdCounts.map(f => [f.affiliateId, f._count.playerId]),
    );

    // Payment processing percentage from tenant config (default 3%)
    const paymentFeePercent = (tenantConfig?.revenueSharePercent ? 3 : 3) / 100;

    // Build response data with 32 fields in exact order
    const records = subAffiliates.map(sa => {
      const attrData = attributionsMap.get(sa.id);
      const actData = activitiesMap.get(sa.id);
      const commData = commissionsMap.get(sa.id);
      const ftdCount = ftdCountsMap.get(sa.id) || 0;

      const wdData = withdrawalsMap.get(sa.id);
      const clicks = sa.affiliateLinks.reduce((sum, l) => sum + (l.clicks || 0), 0);
      const registrations = attrData?._count?.playerId || 0;
      const ftdAmount = Number(attrData?._sum?.firstDepositAmount || 0);
      const totalDeposit = ftdAmount;
      const totalWithdrawal = Number(wdData?._sum?.amount || 0);
      const depositFee = totalDeposit * paymentFeePercent;
      const withdrawalFee = totalWithdrawal * paymentFeePercent;
      const totalTurnover = Number(actData?._sum?.totalBets || 0);
      const totalWins = Number(actData?._sum?.totalWins || 0);
      const profitLoss = Number(actData?._sum?.totalBets || 0) - Number(actData?._sum?.totalWins || 0);
      const jackpot = profitLoss * 0.01;
      const bonus = Number(actData?._sum?.bonusAmount || 0);
      const commission = Number(commData?._sum?.commissionAmount || 0);

      // Return fields in exact order expected by frontend (32 fields)
      return {
        username: sa.username || sa.code,
        affiliateCode: sa.code,
        name: sa.companyName || `${sa.firstName || ''} ${sa.lastName || ''}`.trim() || sa.username || sa.code,
        keyword: sa.code,
        currency: query.currency || sa.defaultCurrency || 'BDT',
        registrationTime: sa.createdAt,
        status: sa.status,
        level: hierarchyLevel,
        clicks,
        uniqueClicks: uniqueClicksMap.get(sa.id) || 0,
        registrations,
        ftdCount,
        ftdAmount: Math.round(ftdAmount * 100) / 100,
        activeMembers: registrations,
        newDeposits: ftdCount,
        totalDeposit: Math.round(totalDeposit * 100) / 100,
        totalDepositPaymentFee: Math.round(depositFee * 100) / 100,
        totalWithdrawal: Math.round(totalWithdrawal * 100) / 100,
        totalWithdrawalPaymentFee: Math.round(withdrawalFee * 100) / 100,
        totalNumberOfBets: actData?._count?.id || 0,
        totalTurnover: Math.round(totalTurnover * 100) / 100,
        totalWins: Math.round(totalWins * 100) / 100,
        profitLoss: Math.round(profitLoss * 100) / 100,
        totalJackpot: Math.round(jackpot * 100) / 100,
        bonus: Math.round(bonus * 100) / 100,
        totalRecycleAmount: 0,
        totalCancelFee: 0,
        vipCashBonus: 0,
        referralCommission: Math.round(commission * 100) / 100,
        revenueAdjustment: 0,
        totalCommission: Math.round(commission * 100) / 100,
        netRevenue: Math.round(profitLoss * 100) / 100,
      };
    });

    // Calculate page totals
    const pageTotal = this.calculateDownlinePerformanceTotals(records);

    // Get grand totals for all sub-affiliates (without pagination)
    const allSubAffiliates = await this.prisma.affiliate.findMany({
      where: subAffiliateWhere,
      include: {
        affiliateLinks: { select: { clicks: true } },
      },
    });
    const allSubAffiliateIds = allSubAffiliates.map(sa => sa.id);

    const [allAttributions, allActivities, allCommissions, allFtdCounts, allWithdrawals] = await Promise.all([
      this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: { ...attributionWhere, affiliateId: { in: allSubAffiliateIds } },
        _count: { playerId: true },
        _sum: { firstDepositAmount: true },
      }),
      this.prisma.playerActivity.groupBy({
        by: ['affiliateId'],
        where: { ...activityWhere, affiliateId: { in: allSubAffiliateIds } },
        _sum: { totalBets: true, totalWins: true, netRevenue: true, bonusAmount: true },
        _count: { id: true },
      }),
      this.prisma.commission.groupBy({
        by: ['affiliateId'],
        where: { ...commissionWhere, affiliateId: { in: allSubAffiliateIds } },
        _sum: { commissionAmount: true, netRevenue: true },
      }),
      this.prisma.playerAttribution.groupBy({
        by: ['affiliateId'],
        where: { ...attributionWhere, affiliateId: { in: allSubAffiliateIds }, firstDepositDate: { not: null } },
        _count: { playerId: true },
      }),
      this.prisma.playerWithdrawal.groupBy({
        by: ['affiliateId'],
        where: { ...withdrawalWhere, affiliateId: { in: allSubAffiliateIds } },
        _sum: { amount: true },
      }),
    ]);

    // Build grand total maps
    const allAttrMap = new Map(allAttributions.map(a => [a.affiliateId, a]));
    const allActMap = new Map(allActivities.map(a => [a.affiliateId, a]));
    const allCommMap = new Map(allCommissions.map(c => [c.affiliateId, c]));
    const allFtdMap = new Map(allFtdCounts.map(f => [f.affiliateId, f._count.playerId]));
    const allWdMap = new Map(allWithdrawals.map(w => [w.affiliateId, w]));

    // Get distinct IP counts for all sub-affiliates (grand total scope)
    const allClickWhere: any = { tenantId, affiliateId: { in: allSubAffiliateIds } };
    if (Object.keys(dateFilter).length > 0) {
      allClickWhere.timestamp = dateFilter;
    }
    const allUniqueClickRows = await this.prisma.trackingClick.findMany({
      where: allClickWhere,
      select: { affiliateId: true, ipAddress: true },
      distinct: ['affiliateId', 'ipAddress'],
    });
    const allUniqueClicksMap = new Map<string, number>();
    for (const row of allUniqueClickRows) {
      allUniqueClicksMap.set(row.affiliateId, (allUniqueClicksMap.get(row.affiliateId) || 0) + 1);
    }

    const allRecords = allSubAffiliates.map(sa => {
      const attrData = allAttrMap.get(sa.id);
      const actData = allActMap.get(sa.id);
      const commData = allCommMap.get(sa.id);
      const ftdCount = allFtdMap.get(sa.id) || 0;
      const wdData = allWdMap.get(sa.id);

      const clicks = sa.affiliateLinks.reduce((sum, l) => sum + (l.clicks || 0), 0);
      const registrations = attrData?._count?.playerId || 0;
      const ftdAmount = Number(attrData?._sum?.firstDepositAmount || 0);
      const totalDeposit = ftdAmount;
      const totalWithdrawal = Number(wdData?._sum?.amount || 0);
      const depositFee = totalDeposit * paymentFeePercent;
      const withdrawalFee = totalWithdrawal * paymentFeePercent;
      const totalTurnover = Number(actData?._sum?.totalBets || 0);
      const totalWins = Number(actData?._sum?.totalWins || 0);
      const profitLoss = Number(actData?._sum?.totalBets || 0) - Number(actData?._sum?.totalWins || 0);
      const jackpot = profitLoss * 0.01;
      const bonus = Number(actData?._sum?.bonusAmount || 0);
      const commission = Number(commData?._sum?.commissionAmount || 0);

      return {
        clicks,
        uniqueClicks: allUniqueClicksMap.get(sa.id) || 0,
        registrations,
        ftdCount,
        ftdAmount,
        activeMembers: registrations,
        newDeposits: ftdCount,
        totalDeposit,
        totalDepositPaymentFee: depositFee,
        totalWithdrawal,
        totalWithdrawalPaymentFee: withdrawalFee,
        totalNumberOfBets: actData?._count?.id || 0,
        totalTurnover,
        totalWins,
        profitLoss,
        totalJackpot: jackpot,
        bonus,
        totalRecycleAmount: 0,
        totalCancelFee: 0,
        vipCashBonus: 0,
        referralCommission: commission,
        revenueAdjustment: 0,
        totalCommission: commission,
        netRevenue: profitLoss,
      };
    });

    const grandTotal = this.calculateDownlinePerformanceTotals(allRecords);

    return {
      records,
      pageTotal,
      grandTotal,
      pagination: {
        page,
        limit,
        total: totalSubAffiliates,
        totalPages: Math.ceil(totalSubAffiliates / limit),
      },
    };
  }

  async getMemberTransactions(
    tenantId: string,
    affiliateId: string,
    username: string,
    query: TransactionsQueryDto,
  ): Promise<MemberTransactionsResponse> {
    // Verify affiliate exists and has access
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Verify the member (player) belongs to this affiliate
    const player = await this.prisma.playerAttribution.findFirst({
      where: {
        playerId: username,
        affiliateId,
        tenantId,
      },
    });
    if (!player) throw new NotFoundException('Member not found or not attributed to this affiliate');

    // Since transaction data comes from the main platform via events,
    // we return simulated transaction data based on player activity.
    // In production, this would integrate with the platform's transaction service.
    const page = query.page || 1;
    const limit = query.limit || 10;

    // Get player activity to derive transaction patterns
    const activities = await this.prisma.playerActivity.findMany({
      where: {
        playerId: username,
        affiliateId,
        tenantId,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    // Generate transactions based on player activity and first deposit info
    const transactions: Array<{
      id: string;
      type: TransactionType;
      amount: number;
      currency: string;
      status: TransactionStatus;
      date: Date;
      paymentMethod?: string;
      reference?: string;
    }> = [];

    // Add first deposit if available
    if (player.firstDepositDate && player.firstDepositAmount) {
      transactions.push({
        id: `txn_ftd_${player.playerId}`,
        type: TransactionType.DEPOSIT,
        amount: Number(player.firstDepositAmount),
        currency: 'USD',
        status: TransactionStatus.COMPLETED,
        date: player.firstDepositDate,
        paymentMethod: 'Bank Transfer',
        reference: `FTD-${player.playerId.substring(0, 8)}`,
      });
    }

    // Generate additional transactions from activity data
    activities.forEach((activity, index) => {
      // Simulate deposits based on total bets
      if (Number(activity.totalBets) > 0) {
        transactions.push({
          id: `txn_dep_${activity.id}_${index}`,
          type: TransactionType.DEPOSIT,
          amount: Math.round(Number(activity.totalBets) * 0.3 * 100) / 100,
          currency: 'USD',
          status: TransactionStatus.COMPLETED,
          date: activity.createdAt,
          paymentMethod: index % 2 === 0 ? 'Bank Transfer' : 'E-Wallet',
          reference: `DEP-${activity.period}-${index}`,
        });
      }

    });

    // Add real withdrawal records from PlayerWithdrawal table
    const withdrawals = await this.prisma.playerWithdrawal.findMany({
      where: {
        playerId: username,
        affiliateId,
        tenantId,
      },
      orderBy: { withdrawalDate: 'desc' },
    });

    withdrawals.forEach((wd) => {
      transactions.push({
        id: `txn_wd_${wd.id}`,
        type: TransactionType.WITHDRAWAL,
        amount: Number(wd.amount),
        currency: wd.currency,
        status: TransactionStatus.COMPLETED,
        date: wd.withdrawalDate,
        paymentMethod: 'Bank Transfer',
        reference: wd.transactionId,
      });
    });

    // Apply type filter
    let filteredTransactions = transactions;
    if (query.type) {
      filteredTransactions = transactions.filter(t => t.type === query.type);
    }

    // Apply date filters
    if (query.dateFrom) {
      const fromDate = new Date(query.dateFrom);
      filteredTransactions = filteredTransactions.filter(t => t.date >= fromDate);
    }
    if (query.dateTo) {
      const toDate = new Date(query.dateTo);
      filteredTransactions = filteredTransactions.filter(t => t.date <= toDate);
    }

    // Sort by date descending
    filteredTransactions.sort((a, b) => b.date.getTime() - a.date.getTime());

    // Calculate pagination
    const total = filteredTransactions.length;
    const totalPages = Math.ceil(total / limit);
    const skip = (page - 1) * limit;
    const paginatedTransactions = filteredTransactions.slice(skip, skip + limit);

    // Calculate summary
    const totalDeposits = filteredTransactions
      .filter(t => t.type === TransactionType.DEPOSIT && t.status === TransactionStatus.COMPLETED)
      .reduce((sum, t) => sum + t.amount, 0);

    const totalWithdrawals = filteredTransactions
      .filter(t => t.type === TransactionType.WITHDRAWAL && t.status === TransactionStatus.COMPLETED)
      .reduce((sum, t) => sum + t.amount, 0);

    return {
      data: paginatedTransactions,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
      summary: {
        totalDeposits: Math.round(totalDeposits * 100) / 100,
        totalWithdrawals: Math.round(totalWithdrawals * 100) / 100,
        netAmount: Math.round((totalDeposits - totalWithdrawals) * 100) / 100,
      },
    };
  }

  async getMemberBettingHistory(
    tenantId: string,
    affiliateId: string,
    username: string,
    query: BettingHistoryQueryDto,
  ): Promise<BettingHistoryResponse> {
    // Verify affiliate exists
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Verify member belongs to affiliate
    const member = await this.prisma.playerAttribution.findFirst({
      where: {
        playerId: username,
        affiliateId,
        tenantId,
      },
    });
    if (!member) throw new NotFoundException('Member not found for this affiliate');

    // Build date filter for player activities
    const activityWhere: any = {
      playerId: username,
      affiliateId,
      tenantId,
    };

    // Filter by period if dates are provided
    if (query.dateFrom || query.dateTo) {
      // Convert dates to period range — supports both YYYY-MM and YYYY-MM-DD
      if (query.dateFrom) {
        const fromDate = new Date(query.dateFrom);
        activityWhere.period = {
          gte: `${fromDate.getFullYear()}-${String(fromDate.getMonth() + 1).padStart(2, '0')}`,
        };
      }
      if (query.dateTo) {
        const toDate = new Date(query.dateTo);
        const toPeriod = `${toDate.getFullYear()}-${String(toDate.getMonth() + 1).padStart(2, '0')}-31`;
        if (activityWhere.period) {
          activityWhere.period.lte = toPeriod;
        } else {
          activityWhere.period = { lte: toPeriod };
        }
      }
    }

    // Fetch player activities (aggregated betting data per period)
    const activities = await this.prisma.playerActivity.findMany({
      where: activityWhere,
      orderBy: { period: 'desc' },
    });

    // Calculate totals from player activities
    const totals = activities.reduce(
      (acc, activity) => ({
        totalBets: acc.totalBets + activity.betCount,
        totalWagered: acc.totalWagered + Number(activity.totalBets),
        totalWon: acc.totalWon + Number(activity.totalWins),
        netResult: acc.netResult + Number(activity.netRevenue),
      }),
      { totalBets: 0, totalWagered: 0, totalWon: 0, netResult: 0 },
    );

    // Generate synthetic betting history from player activity data
    // In production, this would come from a dedicated betting history table
    const bettingHistory = this.generateBettingHistoryFromActivities(
      activities,
      username,
      query,
    );

    // Apply pagination
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;
    const paginatedData = bettingHistory.slice(skip, skip + limit);

    return {
      data: paginatedData,
      pagination: {
        page,
        limit,
        total: bettingHistory.length,
        totalPages: Math.ceil(bettingHistory.length / limit),
      },
      summary: {
        totalBets: totals.totalBets,
        totalWagered: totals.totalWagered,
        totalWon: totals.totalWon,
        netResult: totals.netResult,
      },
    };
  }

  private generateBettingHistoryFromActivities(
    activities: any[],
    playerId: string,
    query: BettingHistoryQueryDto,
  ): any[] {
    const gameTypes = [
      { type: GameType.SLOTS, games: ['Fortune Tiger', 'Sweet Bonanza', 'Gates of Olympus', 'Starlight Princess'] },
      { type: GameType.LIVE_CASINO, games: ['Lightning Roulette', 'Blackjack VIP', 'Baccarat Pro', 'Crazy Time'] },
      { type: GameType.SPORTS, games: ['Football', 'Basketball', 'Tennis', 'eSports'] },
      { type: GameType.TABLE_GAMES, games: ['Roulette', 'Blackjack', 'Baccarat', 'Poker'] },
    ];

    const bets: any[] = [];

    activities.forEach((activity) => {
      const betCount = activity.betCount || 0;
      const totalBetsAmount = Number(activity.totalBets) || 0;

      // Generate synthetic bets for the period
      for (let i = 0; i < Math.min(betCount, 50); i++) {
        const gameCategory = gameTypes[Math.floor(Math.random() * gameTypes.length)];
        const game = gameCategory.games[Math.floor(Math.random() * gameCategory.games.length)];

        // Skip if filtering by gameType and doesn't match
        if (query.gameType && query.gameType !== GameType.ALL && query.gameType !== gameCategory.type) {
          continue;
        }

        const avgBetAmount = betCount > 0 ? totalBetsAmount / betCount : 0;
        const betAmount = Math.max(1, avgBetAmount * (0.5 + Math.random()));
        const isWin = Math.random() < 0.45; // 45% win rate
        const winAmount = isWin ? betAmount * (1 + Math.random() * 2) : 0;

        // Parse period (YYYY-MM) to create date
        const [year, month] = activity.period.split('-').map(Number);
        const day = Math.floor(Math.random() * 28) + 1;
        const betDate = new Date(year, month - 1, day, Math.floor(Math.random() * 24), Math.floor(Math.random() * 60));

        bets.push({
          betId: `BET-${playerId.slice(0, 4)}-${activity.period}-${i + 1}`.toUpperCase(),
          game,
          gameType: gameCategory.type,
          amount: Number(betAmount.toFixed(2)),
          outcome: isWin ? BetOutcome.WIN : BetOutcome.LOSS,
          winAmount: isWin ? Number(winAmount.toFixed(2)) : null,
          date: betDate,
          currency: 'USD',
        });
      }
    });

    // Sort by date descending
    bets.sort((a, b) => b.date.getTime() - a.date.getTime());

    // Apply date filters
    return bets.filter((bet) => {
      if (query.dateFrom && bet.date < new Date(query.dateFrom)) return false;
      if (query.dateTo && bet.date > new Date(query.dateTo)) return false;
      return true;
    });
  }

  async getPlayerPerformance(tenantId: string, affiliateId: string, query: PlayerPerformanceQueryDto) {
    const [affiliate, tenantConfig] = await Promise.all([
      this.prisma.affiliate.findFirst({
        where: { id: affiliateId, tenantId },
        include: { affiliateLinks: { where: { status: 'ACTIVE' }, take: 1 } },
      }),
      this.prisma.tenantAffiliateConfig.findUnique({ where: { tenantId } }),
    ]);
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Build where clause for player attributions
    const where: any = { tenantId, affiliateId };

    // Filter by player username
    if (query.player) {
      where.playerId = { contains: query.player, mode: 'insensitive' };
    }

    // Filter by keywords
    if (query.keywords) {
      where.source = { contains: query.keywords, mode: 'insensitive' };
    }

    // Filter by date range (registration date)
    if (query.dateFrom || query.dateTo) {
      where.registrationDate = {};
      if (query.dateFrom) {
        where.registrationDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.registrationDate.lte = new Date(query.dateTo + 'T23:59:59.999Z');
      }
    }

    // Pagination
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    // Fetch players with their activity data
    const [players, total] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { registrationDate: 'desc' },
        include: {
          activities: true,
          commissions: true,
          withdrawals: true,
        },
      }),
      this.prisma.playerAttribution.count({ where }),
    ]);

    // Payment processing percentage from tenant config (default 3%)
    const paymentFeePercent = (tenantConfig?.revenueSharePercent ? 3 : 3) / 100;

    // Resolve missing usernames from gammatrix-core (lazy backfill)
    const playerProfiles = await this.resolvePlayerUsernames(players);

    // Transform to player performance records with exact field names in order
    const records = players.map(player => {
      const metadata = player.metadata as Record<string, any> | null;
      const profile = playerProfiles.get(player.playerId);

      // Aggregate activity data for this player
      const activityTotals = player.activities.reduce(
        (acc, act) => ({
          totalBets: acc.totalBets + Number(act.totalBets || 0),
          totalWins: acc.totalWins + Number(act.totalWins || 0),
          netRevenue: acc.netRevenue + Number(act.netRevenue || 0),
          betCount: acc.betCount + (act.betCount || 0),
          bonusAmount: acc.bonusAmount + Number(act.bonusAmount || 0),
        }),
        { totalBets: 0, totalWins: 0, netRevenue: 0, betCount: 0, bonusAmount: 0 },
      );

      // Per-product breakdown (game type details)
      const productMap = new Map<string, { count: number; bet: number; turnover: number; profitLoss: number; jackpot: number }>();
      for (const act of player.activities) {
        const type = (act.productType || 'Other').charAt(0).toUpperCase() + (act.productType || 'other').slice(1);
        const existing = productMap.get(type) || { count: 0, bet: 0, turnover: 0, profitLoss: 0, jackpot: 0 };
        const bets = Number(act.totalBets || 0);
        const wins = Number(act.totalWins || 0);
        const ggr = bets - wins;
        existing.count += act.betCount || 0;
        existing.bet += bets;
        existing.turnover += bets;
        existing.profitLoss += ggr;
        existing.jackpot += ggr * 0.01;
        productMap.set(type, existing);
      }
      const gameTypeBreakdown = Array.from(productMap.entries()).map(([gameType, data]) => ({
        gameType,
        count: data.count,
        bet: Math.round(data.bet * 100) / 100,
        turnover: Math.round(data.turnover * 100) / 100,
        profitLoss: Math.round(data.profitLoss * 100) / 100,
        jackpot: Math.round(data.jackpot * 100) / 100,
      }));

      // Aggregate commission data
      const commissionTotals = player.commissions.reduce(
        (acc, comm) => ({
          commissionAmount: acc.commissionAmount + Number(comm.commissionAmount || 0),
        }),
        { commissionAmount: 0 },
      );

      // Aggregate withdrawal data
      const totalWithdrawal = player.withdrawals.reduce(
        (sum, w) => sum + Number(w.amount || 0), 0,
      );

      const ftdAmount = Number(player.firstDepositAmount || 0);
      const totalDeposit = ftdAmount;
      const depositFee = totalDeposit * paymentFeePercent;
      const withdrawalFee = totalWithdrawal * paymentFeePercent;
      const profitLoss = activityTotals.totalBets - activityTotals.totalWins;
      const jackpot = profitLoss * 0.01; // 1% jackpot contribution estimate

      // Return fields in exact order expected by frontend
      return {
        username: metadata?.username || profile?.username || ('*******' + player.playerId.slice(-4)),
        keyword: player.source || player.campaign || '',
        signUpCountry: metadata?.country || metadata?.signUpCountry || 'BD',
        currency: metadata?.currency || query.currency || affiliate.defaultCurrency || 'BDT',
        registrationTime: player.registrationDate,
        firstDepositTime: player.firstDepositDate,
        phoneNumber: metadata?.phoneNumber || metadata?.phone || null,
        emailAddress: metadata?.email || metadata?.emailAddress || null,
        signUpIP: metadata?.signUpIP || metadata?.ipAddress || null,
        lastLoginIP: metadata?.lastLoginIP || null,
        lastLoginTime: metadata?.lastLoginTime || player.activities?.[0]?.updatedAt || null,
        totalDeposit: Math.round(totalDeposit * 100) / 100,
        totalDepositPaymentFee: Math.round(depositFee * 100) / 100,
        totalWithdrawal: Math.round(totalWithdrawal * 100) / 100,
        totalWithdrawalPaymentFee: Math.round(withdrawalFee * 100) / 100,
        totalNumberOfBets: activityTotals.betCount,
        totalTurnover: Math.round(activityTotals.totalBets * 100) / 100,
        profitLoss: Math.round(profitLoss * 100) / 100,
        totalJackpot: Math.round(jackpot * 100) / 100,
        bonus: Math.round(activityTotals.bonusAmount * 100) / 100,
        totalRecycleAmount: 0,
        totalCancelFee: 0,
        vipCashBonus: 0,
        referralCommission: Math.round(commissionTotals.commissionAmount * 100) / 100,
        revenueAdjustment: 0,
        gameTypeBreakdown,
      };
    });

    // Calculate page totals
    const pageTotal = this.calculatePlayerPerformanceTotals(records);

    // Get grand totals (all records without pagination)
    const allPlayers = await this.prisma.playerAttribution.findMany({
      where,
      include: { activities: true, commissions: true, withdrawals: true },
    });

    const allRecords = allPlayers.map(player => {
      const activityTotals = player.activities.reduce(
        (acc, act) => ({
          totalBets: acc.totalBets + Number(act.totalBets || 0),
          netRevenue: acc.netRevenue + Number(act.netRevenue || 0),
          betCount: acc.betCount + (act.betCount || 0),
          bonusAmount: acc.bonusAmount + Number(act.bonusAmount || 0),
        }),
        { totalBets: 0, netRevenue: 0, betCount: 0, bonusAmount: 0 },
      );

      const commissionTotals = player.commissions.reduce(
        (acc, comm) => ({
          commissionAmount: acc.commissionAmount + Number(comm.commissionAmount || 0),
        }),
        { commissionAmount: 0 },
      );

      const totalWithdrawal = player.withdrawals.reduce(
        (sum, w) => sum + Number(w.amount || 0), 0,
      );

      const ftdAmount = Number(player.firstDepositAmount || 0);
      const depositFee = ftdAmount * paymentFeePercent;
      const withdrawalFee = totalWithdrawal * paymentFeePercent;
      const profitLoss = activityTotals.netRevenue;
      const jackpot = profitLoss * 0.01;

      return {
        totalDeposit: ftdAmount,
        totalDepositPaymentFee: depositFee,
        totalWithdrawal,
        totalWithdrawalPaymentFee: withdrawalFee,
        totalNumberOfBets: activityTotals.betCount,
        totalTurnover: activityTotals.totalBets,
        profitLoss,
        totalJackpot: jackpot,
        bonus: activityTotals.bonusAmount,
        totalRecycleAmount: 0,
        totalCancelFee: 0,
        vipCashBonus: 0,
        referralCommission: commissionTotals.commissionAmount,
        revenueAdjustment: 0,
      };
    });

    const grandTotal = this.calculatePlayerPerformanceTotals(allRecords);

    return {
      records,
      pageTotal,
      grandTotal,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Calculate totals for player performance records (26-field structure)
   */
  private calculatePlayerPerformanceTotals(records: any[]) {
    return {
      totalDeposit: Math.round(records.reduce((sum, r) => sum + (r.totalDeposit || 0), 0) * 100) / 100,
      totalDepositPaymentFee: Math.round(records.reduce((sum, r) => sum + (r.totalDepositPaymentFee || 0), 0) * 100) / 100,
      totalWithdrawal: Math.round(records.reduce((sum, r) => sum + (r.totalWithdrawal || 0), 0) * 100) / 100,
      totalWithdrawalPaymentFee: Math.round(records.reduce((sum, r) => sum + (r.totalWithdrawalPaymentFee || 0), 0) * 100) / 100,
      totalNumberOfBets: records.reduce((sum, r) => sum + (r.totalNumberOfBets || 0), 0),
      totalTurnover: Math.round(records.reduce((sum, r) => sum + (r.totalTurnover || 0), 0) * 100) / 100,
      profitLoss: Math.round(records.reduce((sum, r) => sum + (r.profitLoss || 0), 0) * 100) / 100,
      totalJackpot: Math.round(records.reduce((sum, r) => sum + (r.totalJackpot || 0), 0) * 100) / 100,
      bonus: Math.round(records.reduce((sum, r) => sum + (r.bonus || 0), 0) * 100) / 100,
      totalRecycleAmount: Math.round(records.reduce((sum, r) => sum + (r.totalRecycleAmount || 0), 0) * 100) / 100,
      totalCancelFee: Math.round(records.reduce((sum, r) => sum + (r.totalCancelFee || 0), 0) * 100) / 100,
      vipCashBonus: Math.round(records.reduce((sum, r) => sum + (r.vipCashBonus || 0), 0) * 100) / 100,
      referralCommission: Math.round(records.reduce((sum, r) => sum + (r.referralCommission || 0), 0) * 100) / 100,
      revenueAdjustment: Math.round(records.reduce((sum, r) => sum + (r.revenueAdjustment || 0), 0) * 100) / 100,
    };
  }

  /**
   * Calculate totals for downline performance records (32-field structure)
   */
  private calculateDownlinePerformanceTotals(records: any[]) {
    return {
      clicks: records.reduce((sum, r) => sum + (r.clicks || 0), 0),
      uniqueClicks: records.reduce((sum, r) => sum + (r.uniqueClicks || 0), 0),
      registrations: records.reduce((sum, r) => sum + (r.registrations || 0), 0),
      ftdCount: records.reduce((sum, r) => sum + (r.ftdCount || 0), 0),
      ftdAmount: Math.round(records.reduce((sum, r) => sum + (r.ftdAmount || 0), 0) * 100) / 100,
      activeMembers: records.reduce((sum, r) => sum + (r.activeMembers || 0), 0),
      newDeposits: records.reduce((sum, r) => sum + (r.newDeposits || 0), 0),
      totalDeposit: Math.round(records.reduce((sum, r) => sum + (r.totalDeposit || 0), 0) * 100) / 100,
      totalDepositPaymentFee: Math.round(records.reduce((sum, r) => sum + (r.totalDepositPaymentFee || 0), 0) * 100) / 100,
      totalWithdrawal: Math.round(records.reduce((sum, r) => sum + (r.totalWithdrawal || 0), 0) * 100) / 100,
      totalWithdrawalPaymentFee: Math.round(records.reduce((sum, r) => sum + (r.totalWithdrawalPaymentFee || 0), 0) * 100) / 100,
      totalNumberOfBets: records.reduce((sum, r) => sum + (r.totalNumberOfBets || 0), 0),
      totalTurnover: Math.round(records.reduce((sum, r) => sum + (r.totalTurnover || 0), 0) * 100) / 100,
      totalWins: Math.round(records.reduce((sum, r) => sum + (r.totalWins || 0), 0) * 100) / 100,
      profitLoss: Math.round(records.reduce((sum, r) => sum + (r.profitLoss || 0), 0) * 100) / 100,
      totalJackpot: Math.round(records.reduce((sum, r) => sum + (r.totalJackpot || 0), 0) * 100) / 100,
      bonus: Math.round(records.reduce((sum, r) => sum + (r.bonus || 0), 0) * 100) / 100,
      totalRecycleAmount: Math.round(records.reduce((sum, r) => sum + (r.totalRecycleAmount || 0), 0) * 100) / 100,
      totalCancelFee: Math.round(records.reduce((sum, r) => sum + (r.totalCancelFee || 0), 0) * 100) / 100,
      vipCashBonus: Math.round(records.reduce((sum, r) => sum + (r.vipCashBonus || 0), 0) * 100) / 100,
      referralCommission: Math.round(records.reduce((sum, r) => sum + (r.referralCommission || 0), 0) * 100) / 100,
      revenueAdjustment: Math.round(records.reduce((sum, r) => sum + (r.revenueAdjustment || 0), 0) * 100) / 100,
      totalCommission: Math.round(records.reduce((sum, r) => sum + (r.totalCommission || 0), 0) * 100) / 100,
      netRevenue: Math.round(records.reduce((sum, r) => sum + (r.netRevenue || 0), 0) * 100) / 100,
    };
  }

  async exportPlayerPerformance(
    tenantId: string,
    affiliateId: string,
    query: PlayerPerformanceQueryDto,
    format: 'csv' | 'xlsx',
  ): Promise<string | Buffer> {
    // Get all player performance data without pagination
    const fullQuery = { ...query, page: 1, limit: 10000 };
    const result = await this.getPlayerPerformance(tenantId, affiliateId, fullQuery);

    if (format === 'csv') {
      return this.generatePlayerPerformanceCsv(result.records);
    }

    // For xlsx, return CSV for now (xlsx would need a library like exceljs)
    return this.generatePlayerPerformanceCsv(result.records);
  }

  private generatePlayerPerformanceCsv(records: any[]): string {
    const headers = [
      'userName', 'currency', 'keywords', 'clicks', 'registrations',
      'ftdCount', 'ftdAmount', 'depositsCount', 'depositsAmount',
      'withdrawalsCount', 'withdrawalsAmount', 'validTurnover', 'winLoss',
      'bonus', 'rebate', 'netGaming', 'affiliateCommission', 'totalCommission',
    ];

    const headerRow = headers.join(',');
    const dataRows = records.map(record =>
      headers.map(h => {
        const value = record[h];
        if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value ?? '';
      }).join(','),
    );

    return [headerRow, ...dataRows].join('\n');
  }

  /**
   * Get registrations and FTDs report for an affiliate
   * Returns player registrations with FTD (First Time Deposit) information
   */
  async getRegistrationsFtds(
    tenantId: string,
    affiliateId: string,
    query: {
      dateFrom?: string;
      dateTo?: string;
      keywords?: string;
      currency?: string;
      page?: number;
      limit?: number;
    },
  ) {
    // Verify affiliate exists
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { id: affiliateId, tenantId },
    });
    if (!affiliate) throw new NotFoundException('Affiliate not found');

    // Build where clause
    const where: any = { tenantId, affiliateId };

    // Filter by date range (registration date)
    if (query.dateFrom || query.dateTo) {
      where.registrationDate = {};
      if (query.dateFrom) {
        where.registrationDate.gte = new Date(query.dateFrom);
      }
      if (query.dateTo) {
        where.registrationDate.lte = new Date(query.dateTo + 'T23:59:59.999Z');
      }
    }

    // Filter by keywords (source/campaign)
    if (query.keywords?.trim()) {
      where.OR = [
        { source: { contains: query.keywords.trim(), mode: 'insensitive' } },
        { campaign: { contains: query.keywords.trim(), mode: 'insensitive' } },
      ];
    }

    // Pagination
    const page = query.page || 1;
    const limit = query.limit || 10;
    const skip = (page - 1) * limit;

    // Fetch player attributions with activities
    const [players, total] = await Promise.all([
      this.prisma.playerAttribution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { registrationDate: 'desc' },
        include: {
          activities: {
            orderBy: { updatedAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.playerAttribution.count({ where }),
    ]);

    // Get FTD stats
    const ftdStats = await this.prisma.playerAttribution.aggregate({
      where: { ...where, firstDepositDate: { not: null } },
      _count: { playerId: true },
      _sum: { firstDepositAmount: true },
    });

    // Resolve missing usernames from gammatrix-core (lazy backfill)
    const playerProfiles = await this.resolvePlayerUsernames(players);

    // Transform to response format
    const data = players.map(player => {
      const metadata = player.metadata as Record<string, any> | null;
      const profile = playerProfiles.get(player.playerId);
      const hasFtd = player.firstDepositDate !== null;
      const playerCurrency = metadata?.currency || query.currency || affiliate.defaultCurrency || 'BDT';

      return {
        playerId: player.playerId,
        username: metadata?.username || profile?.username || ('*******' + player.playerId.slice(-4)),
        registrationDate: player.registrationDate,
        registrationSource: player.source || 'direct',
        campaign: player.campaign || null,
        medium: player.medium || null,
        currency: playerCurrency,
        // FTD information
        hasFtd,
        ftdDate: player.firstDepositDate,
        ftdAmount: player.firstDepositAmount ? Number(player.firstDepositAmount) : null,
        // Additional info
        country: metadata?.country || metadata?.signUpCountry || null,
        lastActivity: player.activities?.[0]?.updatedAt || player.firstDepositDate || player.registrationDate,
      };
    });

    // Calculate summary
    const totalRegistrations = total;
    const totalFtds = ftdStats._count?.playerId || 0;
    const totalFtdAmount = Number(ftdStats._sum?.firstDepositAmount || 0);
    const conversionRate = totalRegistrations > 0 ? (totalFtds / totalRegistrations) * 100 : 0;

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      summary: {
        totalRegistrations,
        totalFtds,
        totalFtdAmount: Math.round(totalFtdAmount * 100) / 100,
        conversionRate: Math.round(conversionRate * 100) / 100,
        currency: query.currency || affiliate.defaultCurrency || 'BDT',
      },
    };
  }

  /**
   * Get all descendant affiliate IDs up to a given hierarchy level
   */
  private async getDescendantIds(tenantId: string, parentId: string, maxLevel: number): Promise<string[]> {
    const allDescendants: string[] = [];
    let currentLevel = [parentId];

    for (let level = 1; level <= maxLevel; level++) {
      if (currentLevel.length === 0) break;

      const children = await this.prisma.affiliate.findMany({
        where: { tenantId, parentId: { in: currentLevel } },
        select: { id: true },
      });

      const childIds = children.map(c => c.id);
      allDescendants.push(...childIds);
      currentLevel = childIds;
    }

    return allDescendants;
  }

  private resolveDateRange(period?: PresetPeriod, startDate?: string, endDate?: string): { start: Date; end: Date } {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (period) {
      switch (period) {
        case PresetPeriod.TODAY:
          return { start: today, end: today };
        case PresetPeriod.YESTERDAY: {
          const yesterday = new Date(today.getTime() - 24 * 60 * 60 * 1000);
          return { start: yesterday, end: yesterday };
        }
        case PresetPeriod.THIS_WEEK: {
          const dayOfWeek = now.getDay();
          const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
          const weekStart = new Date(today.getTime() + mondayOffset * 24 * 60 * 60 * 1000);
          return { start: weekStart, end: today };
        }
        case PresetPeriod.LAST_WEEK: {
          const dayOfWeek = now.getDay();
          const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
          const thisWeekStart = new Date(today.getTime() + mondayOffset * 24 * 60 * 60 * 1000);
          const lastWeekStart = new Date(thisWeekStart.getTime() - 7 * 24 * 60 * 60 * 1000);
          const lastWeekEnd = new Date(thisWeekStart.getTime() - 24 * 60 * 60 * 1000);
          return { start: lastWeekStart, end: lastWeekEnd };
        }
        case PresetPeriod.THIS_MONTH:
          return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: today };
        case PresetPeriod.LAST_MONTH: {
          const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
          return { start: lastMonthStart, end: lastMonthEnd };
        }
      }
    }

    if (startDate || endDate) {
      return {
        start: startDate ? new Date(startDate) : new Date(now.getFullYear(), now.getMonth(), 1),
        end: endDate ? new Date(endDate) : today,
      };
    }

    // Default: current month
    return { start: new Date(now.getFullYear(), now.getMonth(), 1), end: today };
  }

  async getDailyStats(tenantId: string, affiliateId: string, query: DailyStatsQueryDto) {
    const { start, end } = this.resolveDateRange(query.period, query.startDate, query.endDate);
    const page = query.page ?? 1;
    const limit = query.limit ?? 31;
    const skip = (page - 1) * limit;

    const where = {
      tenantId,
      affiliateId,
      date: { gte: start, lte: end },
    };

    const [data, total, aggregates] = await Promise.all([
      this.prisma.affiliateDailyStat.findMany({
        where,
        orderBy: { date: 'asc' },
        skip,
        take: limit,
      }),
      this.prisma.affiliateDailyStat.count({ where }),
      this.prisma.affiliateDailyStat.aggregate({
        where,
        _sum: {
          turnover: true,
          totalWins: true,
          ggr: true,
          totalDeductions: true,
          netRevenue: true,
          commission: true,
          playerCount: true,
          betCount: true,
          platformFee: true,
          paymentFee: true,
          jackpotFee: true,
          providerRoyalty: true,
          taxFee: true,
          licensingFee: true,
          bonusDeduction: true,
          chargebackDeduction: true,
        },
      }),
    ]);

    return {
      data: data.map(row => ({
        date: row.date,
        turnover: Number(row.turnover),
        totalWins: Number(row.totalWins),
        ggr: Number(row.ggr),
        playerCount: row.playerCount,
        betCount: row.betCount,
        platformFee: Number(row.platformFee),
        paymentFee: Number(row.paymentFee),
        jackpotFee: Number(row.jackpotFee),
        providerRoyalty: Number(row.providerRoyalty),
        taxFee: Number(row.taxFee),
        licensingFee: Number(row.licensingFee),
        bonusDeduction: Number(row.bonusDeduction),
        chargebackDeduction: Number(row.chargebackDeduction),
        totalDeductions: Number(row.totalDeductions),
        netRevenue: Number(row.netRevenue),
        commission: Number(row.commission),
        carryover: Number(row.carryover),
      })),
      summary: {
        turnover: Number(aggregates._sum.turnover ?? 0),
        totalWins: Number(aggregates._sum.totalWins ?? 0),
        ggr: Number(aggregates._sum.ggr ?? 0),
        playerCount: aggregates._sum.playerCount ?? 0,
        betCount: aggregates._sum.betCount ?? 0,
        totalDeductions: Number(aggregates._sum.totalDeductions ?? 0),
        netRevenue: Number(aggregates._sum.netRevenue ?? 0),
        commission: Number(aggregates._sum.commission ?? 0),
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getProductBreakdown(tenantId: string, affiliateId: string, query: ProductBreakdownQueryDto) {
    const { start, end } = this.resolveDateRange(query.period, query.startDate, query.endDate);

    // Convert date range to period range — supports both YYYY-MM and YYYY-MM-DD formats
    const startPeriod = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}`;
    const endPeriod = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-31`;

    const where = {
      tenantId,
      affiliateId,
      period: { gte: startPeriod, lte: endPeriod },
    };

    // Get aggregated sums per productType
    const grouped = await this.prisma.playerActivity.groupBy({
      by: ['productType'],
      where,
      _sum: {
        totalBets: true,
        totalWins: true,
        betCount: true,
      },
    });

    // Get distinct player counts per productType via raw query
    const distinctCounts = await this.prisma.$queryRaw<Array<{ product_type: string | null; player_count: number }>>`
      SELECT product_type, COUNT(DISTINCT player_id)::int as player_count
      FROM player_activities
      WHERE tenant_id = ${tenantId}
        AND affiliate_id = ${affiliateId}
        AND period >= ${startPeriod}
        AND period <= ${endPeriod}
      GROUP BY product_type
    `;

    const playerCountMap = new Map<string | null, number>();
    for (const row of distinctCounts) {
      playerCountMap.set(row.product_type, row.player_count);
    }

    // Calculate totals
    let totalTurnover = 0;
    const products = grouped.map(g => {
      const turnover = Number(g._sum.totalBets ?? 0);
      totalTurnover += turnover;
      return {
        productType: g.productType ?? 'unknown',
        turnover,
        totalWins: Number(g._sum.totalWins ?? 0),
        ggr: turnover - Number(g._sum.totalWins ?? 0),
        betCount: g._sum.betCount ?? 0,
        playerCount: playerCountMap.get(g.productType) ?? 0,
        percentage: 0,
      };
    });

    // Compute percentages
    for (const p of products) {
      p.percentage = totalTurnover > 0 ? Math.round((p.turnover / totalTurnover) * 10000) / 100 : 0;
    }

    const totalWins = products.reduce((sum, p) => sum + p.totalWins, 0);
    const totalGgr = products.reduce((sum, p) => sum + p.ggr, 0);
    const totalBets = products.reduce((sum, p) => sum + p.betCount, 0);

    return {
      data: products,
      totals: {
        turnover: totalTurnover,
        totalWins,
        ggr: totalGgr,
        betCount: totalBets,
      },
    };
  }
}
