import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Get dashboard statistics
   */
  async getDashboardStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalAffiliates,
      activeAffiliates,
      pendingAffiliates,
      suspendedAffiliates,
      pendingCommissions,
      approvedCommissions,
      paidCommissions,
      clicksToday,
      registrationsToday,
      ftdsToday,
      fraudAlertsToday,
    ] = await Promise.all([
      this.prisma.affiliate.count(),
      this.prisma.affiliate.count({ where: { status: 'ACTIVE' } }),
      this.prisma.affiliate.count({ where: { status: 'PENDING' } }),
      this.prisma.affiliate.count({ where: { status: 'SUSPENDED' } }),
      this.prisma.commission.aggregate({
        where: { status: 'PENDING' },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { status: 'APPROVED' },
        _sum: { commissionAmount: true },
      }),
      this.prisma.commission.aggregate({
        where: { status: 'PAID' },
        _sum: { commissionAmount: true },
      }),
      this.prisma.trackingClick.count({
        where: { timestamp: { gte: today } },
      }),
      this.prisma.playerAttribution.count({
        where: { registrationDate: { gte: today } },
      }),
      this.prisma.playerAttribution.count({
        where: { firstDepositDate: { gte: today } },
      }),
      this.prisma.fraudLog.count({
        where: { createdAt: { gte: today } },
      }),
    ]);

    return {
      affiliates: {
        total: totalAffiliates,
        active: activeAffiliates,
        pending: pendingAffiliates,
        suspended: suspendedAffiliates,
      },
      commissions: {
        pending: pendingCommissions._sum.commissionAmount?.toNumber() || 0,
        approved: approvedCommissions._sum.commissionAmount?.toNumber() || 0,
        paid: paidCommissions._sum.commissionAmount?.toNumber() || 0,
      },
      tracking: {
        clicksToday,
        registrationsToday,
        ftdsToday,
      },
      fraud: {
        alertsToday: fraudAlertsToday,
        blockedAffiliates: suspendedAffiliates,
      },
    };
  }

  /**
   * Get affiliates with filters and pagination
   */
  async getAffiliates(filters: {
    status?: string;
    type?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.type) {
      where.type = filters.type;
    }

    if (filters.search) {
      where.OR = [
        { code: { contains: filters.search, mode: 'insensitive' } },
        { companyName: { contains: filters.search, mode: 'insensitive' } },
        { contactEmail: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [affiliates, total] = await Promise.all([
      this.prisma.affiliate.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              attributions: true,
              commissions: true,
            },
          },
        },
      }),
      this.prisma.affiliate.count({ where }),
    ]);

    return {
      data: affiliates,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get single affiliate by ID
   */
  async getAffiliateById(id: string) {
    return this.prisma.affiliate.findUnique({
      where: { id },
      include: {
        deals: true,
        agentCredit: true,
        _count: {
          select: {
            attributions: true,
            commissions: true,
            payments: true,
          },
        },
      },
    });
  }

  /**
   * Activate an affiliate
   */
  async activateAffiliate(id: string) {
    const affiliate = await this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'ACTIVE',
        activatedAt: new Date(),
      },
    });

    this.logger.log(`Affiliate ${id} activated`);
    return affiliate;
  }

  /**
   * Suspend an affiliate
   */
  async suspendAffiliate(id: string, reason: string) {
    const affiliate = await this.prisma.affiliate.update({
      where: { id },
      data: {
        status: 'SUSPENDED',
        metadata: {
          suspendedAt: new Date().toISOString(),
          suspendReason: reason,
        },
      },
    });

    this.logger.log(`Affiliate ${id} suspended: ${reason}`);
    return affiliate;
  }

  /**
   * Get commissions with filters
   */
  async getCommissions(filters: {
    affiliateId?: string;
    status?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
  }) {
    const page = filters.page || 1;
    const limit = filters.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {};

    if (filters.affiliateId) {
      where.affiliateId = filters.affiliateId;
    }

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.startDate || filters.endDate) {
      where.calculationDate = {};
      if (filters.startDate) {
        where.calculationDate.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        where.calculationDate.lte = new Date(filters.endDate);
      }
    }

    const [commissions, total] = await Promise.all([
      this.prisma.commission.findMany({
        where,
        skip,
        take: limit,
        orderBy: { calculationDate: 'desc' },
        include: {
          affiliate: {
            select: {
              id: true,
              code: true,
              companyName: true,
            },
          },
        },
      }),
      this.prisma.commission.count({ where }),
    ]);

    return {
      data: commissions,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Approve multiple commissions
   */
  async approveCommissions(commissionIds: string[]) {
    const result = await this.prisma.commission.updateMany({
      where: { id: { in: commissionIds } },
      data: { status: 'APPROVED' },
    });

    this.logger.log(`Approved ${result.count} commissions`);
    return { approved: result.count };
  }

  /**
   * Get fraud alerts
   */
  async getFraudAlerts(filters: {
    affiliateId?: string;
    type?: string;
    severity?: string;
    startDate?: string;
    endDate?: string;
  }) {
    const where: any = {};

    if (filters.affiliateId) {
      where.affiliateId = filters.affiliateId;
    }

    if (filters.type) {
      where.type = filters.type;
    }

    if (filters.severity) {
      where.severity = filters.severity;
    }

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) {
        where.createdAt.gte = new Date(filters.startDate);
      }
      if (filters.endDate) {
        where.createdAt.lte = new Date(filters.endDate);
      }
    }

    return this.prisma.fraudLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * Get audit logs
   */
  async getAuditLogs(filters: {
    entityType?: string;
    entityId?: string;
    action?: string;
    limit?: number;
  }) {
    const where: any = {};

    if (filters.entityType) {
      where.entityType = filters.entityType;
    }

    if (filters.entityId) {
      where.entityId = filters.entityId;
    }

    if (filters.action) {
      where.action = filters.action;
    }

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: filters.limit || 50,
    });
  }
}
