import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { AuthAuditLog, AuthAuditAction, AuditLevel } from './entities/audit-log.entity';

export interface CreateAuditLogDto {
  tenantId: string;
  action: AuthAuditAction;
  level?: AuditLevel;
  userId?: string;
  userType?: string;
  targetUserId?: string;
  requestId?: string;
  sessionId?: string;
  ipAddress?: string;
  userAgent?: string;
  country?: string;
  city?: string;
  previousState?: Record<string, any>;
  newState?: Record<string, any>;
  metadata?: Record<string, any>;
  description?: string;
  errorCode?: string;
  errorMessage?: string;
  success?: boolean;
}

export interface ListAuditLogsDto {
  page?: number;
  limit?: number;
  userId?: string;
  action?: AuthAuditAction | AuthAuditAction[];
  level?: AuditLevel | AuditLevel[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  tenantId?: string;
  success?: boolean;
}

export interface PaginatedAuditLogs {
  data: AuthAuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * GLI-19 §2.10 Compliant Audit Service
 * Logs security-related events with database persistence
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuthAuditLog)
    private auditRepo: Repository<AuthAuditLog>,
  ) {}

  /**
   * Legacy method for backwards compatibility
   */
  async logEvent(entry: {
    eventType: string;
    userId?: string;
    tenantId?: string;
    ip?: string;
    userAgent?: string;
    metadata?: Record<string, any>;
    timestamp?: Date;
  }): Promise<void> {
    await this.log({
      tenantId: entry.tenantId || 'default',
      action: entry.eventType as AuthAuditAction,
      userId: entry.userId,
      ipAddress: entry.ip,
      userAgent: entry.userAgent,
      metadata: entry.metadata,
    });
  }

  /**
   * Log audit event with database persistence
   */
  async log(data: CreateAuditLogDto): Promise<AuthAuditLog> {
    try {
      const log = this.auditRepo.create({
        ...data,
        level: data.level || AuditLevel.INFO,
        success: data.success ?? true,
      });

      const saved = await this.auditRepo.save(log);

      // Also log to application logger for immediate visibility
      this.logger.log(
        `[AUDIT] ${data.action} - User: ${data.userId || 'N/A'} - Tenant: ${data.tenantId}`,
      );

      return saved;
    } catch (error) {
      // Critical: audit logging should never fail silently
      this.logger.error(`Failed to write audit log: ${error.message}`, error.stack);
      // Fallback to console
      console.error('[AUDIT_LOG_FAILURE]', data);
      throw error;
    }
  }

  /**
   * Log login attempt
   */
  async logLoginAttempt(
    tenantId: string,
    userId: string,
    success: boolean,
    ipAddress: string,
    userAgent: string,
    metadata?: Record<string, any>,
  ): Promise<AuthAuditLog> {
    return this.log({
      tenantId,
      action: success ? AuthAuditAction.LOGIN_SUCCESS : AuthAuditAction.LOGIN_FAILURE,
      level: success ? AuditLevel.INFO : AuditLevel.WARNING,
      userId,
      userType: 'player',
      ipAddress,
      userAgent,
      success,
      metadata,
      description: success ? 'User logged in successfully' : 'Login attempt failed',
    });
  }

  /**
   * Log MFA event
   */
  async logMfaEvent(
    tenantId: string,
    userId: string,
    eventType: 'ENABLED' | 'DISABLED' | 'VERIFIED' | 'FAILED',
    ipAddress?: string,
    metadata?: Record<string, any>,
  ): Promise<AuthAuditLog> {
    const actionMap = {
      ENABLED: AuthAuditAction.MFA_ENABLED,
      DISABLED: AuthAuditAction.MFA_DISABLED,
      VERIFIED: AuthAuditAction.MFA_VERIFIED,
      FAILED: AuthAuditAction.MFA_FAILED,
    };

    return this.log({
      tenantId,
      action: actionMap[eventType],
      level: eventType === 'FAILED' ? AuditLevel.WARNING : AuditLevel.INFO,
      userId,
      ipAddress,
      success: eventType !== 'FAILED',
      metadata,
      description: `MFA ${eventType.toLowerCase()}`,
    });
  }

  /**
   * Log account event
   */
  async logAccountEvent(
    tenantId: string,
    action: AuthAuditAction,
    userId: string,
    options?: {
      targetUserId?: string;
      ipAddress?: string;
      userAgent?: string;
      previousState?: Record<string, any>;
      newState?: Record<string, any>;
      metadata?: Record<string, any>;
      description?: string;
    },
  ): Promise<AuthAuditLog> {
    return this.log({
      tenantId,
      action,
      userId,
      ...options,
    });
  }

  /**
   * List audit logs with pagination and filters
   */
  async findAll(query: ListAuditLogsDto): Promise<PaginatedAuditLogs> {
    const {
      page = 0,
      limit = 20,
      userId,
      action,
      level,
      dateFrom,
      dateTo,
      search,
      tenantId,
      success,
    } = query;

    const qb = this.auditRepo.createQueryBuilder('log');

    if (tenantId) {
      qb.andWhere('log.tenantId = :tenantId', { tenantId });
    }

    if (userId) {
      qb.andWhere('log.userId = :userId', { userId });
    }

    if (action) {
      const actions = Array.isArray(action) ? action : [action];
      qb.andWhere('log.action IN (:...actions)', { actions });
    }

    if (level) {
      const levels = Array.isArray(level) ? level : [level];
      qb.andWhere('log.level IN (:...levels)', { levels });
    }

    if (dateFrom) {
      qb.andWhere('log.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
    }

    if (dateTo) {
      qb.andWhere('log.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
    }

    if (search) {
      qb.andWhere('(log.description ILIKE :search OR log.userId ILIKE :search)', {
        search: `%${search}%`,
      });
    }

    if (success !== undefined) {
      qb.andWhere('log.success = :success', { success });
    }

    qb.orderBy('log.createdAt', 'DESC');

    const total = await qb.getCount();
    qb.skip(page * limit).take(limit);

    const logs = await qb.getMany();

    return {
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Find audit logs by user
   */
  async findByUser(userId: string, tenantId?: string): Promise<AuthAuditLog[]> {
    const where: any = { userId };
    if (tenantId) where.tenantId = tenantId;

    return this.auditRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  /**
   * Get audit statistics
   */
  async getStatistics(tenantId?: string): Promise<{
    total: number;
    byAction: Record<string, number>;
    byLevel: Record<string, number>;
    last24Hours: number;
    failedLogins24h: number;
  }> {
    const qb = this.auditRepo.createQueryBuilder('log');

    if (tenantId) {
      qb.where('log.tenantId = :tenantId', { tenantId });
    }

    const actionCounts = await qb
      .clone()
      .select('log.action', 'action')
      .addSelect('COUNT(*)', 'count')
      .groupBy('log.action')
      .getRawMany();

    const levelCounts = await qb
      .clone()
      .select('log.level', 'level')
      .addSelect('COUNT(*)', 'count')
      .groupBy('log.level')
      .getRawMany();

    const total = await qb.clone().getCount();

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const last24Hours = await qb
      .clone()
      .andWhere('log.createdAt >= :since', { since: since24h })
      .getCount();

    const failedLogins24h = await qb
      .clone()
      .andWhere('log.createdAt >= :since', { since: since24h })
      .andWhere('log.action = :action', { action: AuthAuditAction.LOGIN_FAILURE })
      .getCount();

    const byAction: Record<string, number> = {};
    actionCounts.forEach((row) => {
      byAction[row.action] = parseInt(row.count, 10);
    });

    const byLevel: Record<string, number> = {};
    levelCounts.forEach((row) => {
      byLevel[row.level] = parseInt(row.count, 10);
    });

    return { total, byAction, byLevel, last24Hours, failedLogins24h };
  }
}
