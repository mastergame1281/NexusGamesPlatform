import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLevel, Prisma } from '@prisma/client';

/**
 * GLI-19 §2.10 Compliant Audit Events for Partner Matrix
 */
export enum AffiliateAuditAction {
  // Affiliate Lifecycle
  AFFILIATE_REGISTERED = 'AFFILIATE_REGISTERED',
  AFFILIATE_APPROVED = 'AFFILIATE_APPROVED',
  AFFILIATE_SUSPENDED = 'AFFILIATE_SUSPENDED',
  AFFILIATE_TERMINATED = 'AFFILIATE_TERMINATED',
  AFFILIATE_REACTIVATED = 'AFFILIATE_REACTIVATED',
  AFFILIATE_UPDATED = 'AFFILIATE_UPDATED',

  // Authentication
  AFFILIATE_LOGIN = 'AFFILIATE_LOGIN',
  AFFILIATE_LOGIN_FAILED = 'AFFILIATE_LOGIN_FAILED',
  AFFILIATE_LOGOUT = 'AFFILIATE_LOGOUT',
  PASSWORD_CHANGED = 'PASSWORD_CHANGED',
  API_KEY_GENERATED = 'API_KEY_GENERATED',
  API_KEY_REVOKED = 'API_KEY_REVOKED',

  // Commission
  COMMISSION_CALCULATED = 'COMMISSION_CALCULATED',
  COMMISSION_APPROVED = 'COMMISSION_APPROVED',
  COMMISSION_PAID = 'COMMISSION_PAID',
  COMMISSION_CANCELLED = 'COMMISSION_CANCELLED',
  DEAL_CREATED = 'DEAL_CREATED',
  DEAL_UPDATED = 'DEAL_UPDATED',
  DEAL_TERMINATED = 'DEAL_TERMINATED',

  // Postback
  POSTBACK_SENT = 'POSTBACK_SENT',
  POSTBACK_FAILED = 'POSTBACK_FAILED',
  POSTBACK_RETRIED = 'POSTBACK_RETRIED',

  // Tracking
  TRACKING_LINK_CREATED = 'TRACKING_LINK_CREATED',
  TRACKING_LINK_UPDATED = 'TRACKING_LINK_UPDATED',
  PLAYER_ATTRIBUTED = 'PLAYER_ATTRIBUTED',
  CONVERSION_TRACKED = 'CONVERSION_TRACKED',

  // Reports & Admin
  REPORT_GENERATED = 'REPORT_GENERATED',
  SETTINGS_UPDATED = 'SETTINGS_UPDATED',
  ADMIN_ACTION = 'ADMIN_ACTION',

  // Fraud
  FRAUD_ALERT_RAISED = 'FRAUD_ALERT_RAISED',
  FRAUD_ALERT_RESOLVED = 'FRAUD_ALERT_RESOLVED',
}

export interface CreateAuditLogDto {
  tenantId: string;
  action: AffiliateAuditAction;
  level?: AuditLevel;
  entityType: string;
  entityId: string;
  userId?: string;
  targetUserId?: string;
  affiliateId?: string;
  requestId?: string;
  sessionId?: string;
  previousState?: Record<string, any>;
  newState?: Record<string, any>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  country?: string;
  city?: string;
  description?: string;
  success?: boolean;
}

export interface ListAuditLogsDto {
  page?: number;
  limit?: number;
  tenantId?: string;
  affiliateId?: string;
  action?: AffiliateAuditAction | AffiliateAuditAction[];
  level?: AuditLevel | AuditLevel[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

/**
 * GLI-19 §2.10 Compliant Audit Service for Partner Matrix
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Log audit event with database persistence
   */
  async log(data: CreateAuditLogDto) {
    try {
      const log = await this.prisma.auditLog.create({
        data: {
          tenantId: data.tenantId,
          action: data.action,
          level: data.level || AuditLevel.INFO,
          entityType: data.entityType,
          entityId: data.entityId,
          userId: data.userId,
          targetUserId: data.targetUserId,
          affiliateId: data.affiliateId,
          requestId: data.requestId,
          sessionId: data.sessionId,
          previousState: data.previousState as Prisma.InputJsonValue,
          newState: data.newState as Prisma.InputJsonValue,
          metadata: data.metadata as Prisma.InputJsonValue,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          country: data.country,
          city: data.city,
          description: data.description,
          success: data.success ?? true,
        },
      });

      this.logger.log(
        `[AUDIT] ${data.action} - Affiliate: ${data.affiliateId || 'N/A'} - Entity: ${data.entityType}/${data.entityId}`,
      );

      return log;
    } catch (error) {
      this.logger.error(`Failed to write audit log: ${error.message}`, error.stack);
      console.error('[AUDIT_LOG_FAILURE]', data);
      throw error;
    }
  }

  /**
   * Log affiliate event
   */
  async logAffiliateEvent(
    tenantId: string,
    action: AffiliateAuditAction,
    affiliateId: string,
    options?: {
      userId?: string;
      previousState?: Record<string, any>;
      newState?: Record<string, any>;
      ipAddress?: string;
      userAgent?: string;
      description?: string;
    },
  ) {
    return this.log({
      tenantId,
      action,
      affiliateId,
      entityType: 'affiliate',
      entityId: affiliateId,
      ...options,
    });
  }

  /**
   * Log postback event
   */
  async logPostbackEvent(
    tenantId: string,
    affiliateId: string,
    success: boolean,
    postbackData: {
      url: string;
      event: string;
      statusCode?: number;
      errorMessage?: string;
    },
  ) {
    return this.log({
      tenantId,
      action: success ? AffiliateAuditAction.POSTBACK_SENT : AffiliateAuditAction.POSTBACK_FAILED,
      level: success ? AuditLevel.INFO : AuditLevel.WARNING,
      affiliateId,
      entityType: 'postback',
      entityId: `${affiliateId}-${postbackData.event}`,
      success,
      metadata: postbackData,
      description: success
        ? `Postback sent for ${postbackData.event}`
        : `Postback failed: ${postbackData.errorMessage}`,
    });
  }

  /**
   * Log commission event
   */
  async logCommissionEvent(
    tenantId: string,
    action: AffiliateAuditAction,
    affiliateId: string,
    commissionId: string,
    options?: {
      amount?: number;
      currency?: string;
      period?: string;
      adminId?: string;
    },
  ) {
    return this.log({
      tenantId,
      action,
      affiliateId,
      entityType: 'commission',
      entityId: commissionId,
      userId: options?.adminId,
      metadata: options,
    });
  }

  /**
   * List audit logs with pagination and filters
   */
  async findAll(query: ListAuditLogsDto) {
    const { page = 0, limit = 20, tenantId, affiliateId, action, level, dateFrom, dateTo, search } = query;

    const where: Prisma.AuditLogWhereInput = {};

    if (tenantId) where.tenantId = tenantId;
    if (affiliateId) where.affiliateId = affiliateId;

    if (action) {
      where.action = Array.isArray(action) ? { in: action } : action;
    }

    if (level) {
      where.level = Array.isArray(level) ? { in: level } : level;
    }

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = new Date(dateFrom);
      if (dateTo) where.createdAt.lte = new Date(dateTo);
    }

    if (search) {
      where.OR = [
        { description: { contains: search, mode: 'insensitive' } },
        { entityId: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: page * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Find audit logs by affiliate
   */
  async findByAffiliate(affiliateId: string, tenantId?: string) {
    const where: Prisma.AuditLogWhereInput = { affiliateId };
    if (tenantId) where.tenantId = tenantId;

    return this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  /**
   * Get audit statistics
   */
  async getStatistics(tenantId?: string) {
    const where: Prisma.AuditLogWhereInput = tenantId ? { tenantId } : {};

    const total = await this.prisma.auditLog.count({ where });

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const last24Hours = await this.prisma.auditLog.count({
      where: { ...where, createdAt: { gte: since24h } },
    });

    const failedPostbacks24h = await this.prisma.auditLog.count({
      where: {
        ...where,
        action: AffiliateAuditAction.POSTBACK_FAILED,
        createdAt: { gte: since24h },
      },
    });

    return { total, last24Hours, failedPostbacks24h };
  }
}
