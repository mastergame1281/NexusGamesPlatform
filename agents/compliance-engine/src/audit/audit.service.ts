import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import {
  ComplianceAuditLog,
  ComplianceAuditAction,
  AuditLevel,
} from './entities/audit-log.entity';

export interface CreateAuditLogDto {
  tenantId: string;
  action: ComplianceAuditAction;
  level?: AuditLevel;
  playerId?: string;
  performedBy?: string;
  performedByType?: string;
  targetId?: string;
  targetType?: string;
  description?: string;
  previousState?: Record<string, any>;
  newState?: Record<string, any>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  jurisdiction?: string;
  success?: boolean;
  errorCode?: string;
  errorMessage?: string;
}

export interface AuditQueryDto {
  tenantId?: string;
  playerId?: string;
  action?: ComplianceAuditAction | ComplianceAuditAction[];
  level?: AuditLevel | AuditLevel[];
  dateFrom?: string;
  dateTo?: string;
  targetType?: string;
  page?: number;
  limit?: number;
}

export interface PaginatedAuditLogs {
  data: ComplianceAuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * GLI-19 Section 2.10 Compliant Audit Service
 * Provides immutable audit trail for all compliance-related activities
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(ComplianceAuditLog)
    private readonly auditRepo: Repository<ComplianceAuditLog>,
  ) {}

  /**
   * Create an audit log entry
   */
  async log(data: CreateAuditLogDto): Promise<ComplianceAuditLog> {
    try {
      const log = this.auditRepo.create({
        ...data,
        level: data.level || AuditLevel.INFO,
        success: data.success ?? true,
      });

      const saved = await this.auditRepo.save(log);

      // Also output to application logger for immediate visibility
      const logMessage = {
        action: data.action,
        tenantId: data.tenantId,
        playerId: data.playerId || 'N/A',
        targetId: data.targetId || 'N/A',
        level: data.level || AuditLevel.INFO,
      };

      if (data.level === AuditLevel.CRITICAL || data.level === AuditLevel.REGULATORY) {
        this.logger.warn(`[AUDIT] ${JSON.stringify(logMessage)}`);
      } else {
        this.logger.log(`[AUDIT] ${JSON.stringify(logMessage)}`);
      }

      return saved;
    } catch (error) {
      // Critical: audit logging should never fail silently
      this.logger.error(`Failed to write audit log: ${error.message}`, error.stack);
      console.error('[AUDIT_LOG_FAILURE]', data);
      throw error;
    }
  }

  /**
   * Log AML-related event
   */
  async logAmlEvent(
    tenantId: string,
    action: ComplianceAuditAction,
    options: {
      playerId?: string;
      alertId?: string;
      performedBy?: string;
      description?: string;
      metadata?: Record<string, any>;
      jurisdiction?: string;
    },
  ): Promise<ComplianceAuditLog> {
    return this.log({
      tenantId,
      action,
      level: AuditLevel.REGULATORY,
      playerId: options.playerId,
      performedBy: options.performedBy,
      targetId: options.alertId,
      targetType: 'aml_alert',
      description: options.description,
      metadata: options.metadata,
      jurisdiction: options.jurisdiction,
    });
  }

  /**
   * Log KYC-related event
   */
  async logKycEvent(
    tenantId: string,
    action: ComplianceAuditAction,
    options: {
      playerId: string;
      verificationId?: string;
      performedBy?: string;
      description?: string;
      previousState?: Record<string, any>;
      newState?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ComplianceAuditLog> {
    return this.log({
      tenantId,
      action,
      level: AuditLevel.REGULATORY,
      playerId: options.playerId,
      performedBy: options.performedBy,
      targetId: options.verificationId,
      targetType: 'kyc_verification',
      description: options.description,
      previousState: options.previousState,
      newState: options.newState,
      metadata: options.metadata,
    });
  }

  /**
   * Log screening event (PEP/Sanctions)
   */
  async logScreeningEvent(
    tenantId: string,
    action: ComplianceAuditAction,
    options: {
      playerId: string;
      screeningId?: string;
      screeningType: 'PEP' | 'SANCTIONS';
      matchFound: boolean;
      matchScore?: number;
      metadata?: Record<string, any>;
    },
  ): Promise<ComplianceAuditLog> {
    return this.log({
      tenantId,
      action,
      level: options.matchFound ? AuditLevel.WARNING : AuditLevel.INFO,
      playerId: options.playerId,
      targetId: options.screeningId,
      targetType: `${options.screeningType.toLowerCase()}_screening`,
      description: options.matchFound
        ? `${options.screeningType} potential match found (score: ${options.matchScore})`
        : `${options.screeningType} screening clear`,
      metadata: options.metadata,
    });
  }

  /**
   * Log Responsible Gaming event
   */
  async logRgEvent(
    tenantId: string,
    action: ComplianceAuditAction,
    options: {
      playerId: string;
      targetId?: string;
      targetType?: string;
      description?: string;
      previousState?: Record<string, any>;
      newState?: Record<string, any>;
      metadata?: Record<string, any>;
    },
  ): Promise<ComplianceAuditLog> {
    return this.log({
      tenantId,
      action,
      level: AuditLevel.REGULATORY,
      playerId: options.playerId,
      targetId: options.targetId,
      targetType: options.targetType || 'player_rg',
      description: options.description,
      previousState: options.previousState,
      newState: options.newState,
      metadata: options.metadata,
    });
  }

  /**
   * Query audit logs with pagination
   */
  async findAll(query: AuditQueryDto): Promise<PaginatedAuditLogs> {
    const {
      tenantId,
      playerId,
      action,
      level,
      dateFrom,
      dateTo,
      targetType,
      page = 0,
      limit = 50,
    } = query;

    const qb = this.auditRepo.createQueryBuilder('log');

    if (tenantId) {
      qb.andWhere('log.tenantId = :tenantId', { tenantId });
    }

    if (playerId) {
      qb.andWhere('log.playerId = :playerId', { playerId });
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

    if (targetType) {
      qb.andWhere('log.targetType = :targetType', { targetType });
    }

    qb.orderBy('log.createdAt', 'DESC');

    const total = await qb.getCount();
    qb.skip(page * limit).take(limit);

    const data = await qb.getMany();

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
   * Get audit logs for a specific player
   */
  async findByPlayer(
    playerId: string,
    tenantId?: string,
    limit = 100,
  ): Promise<ComplianceAuditLog[]> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;

    return this.auditRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Get regulatory audit logs (for compliance reports)
   */
  async getRegulatoryLogs(
    tenantId: string,
    dateFrom: Date,
    dateTo: Date,
  ): Promise<ComplianceAuditLog[]> {
    return this.auditRepo.find({
      where: {
        tenantId,
        level: AuditLevel.REGULATORY,
        createdAt: Between(dateFrom, dateTo),
      },
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Get audit statistics
   */
  async getStatistics(
    tenantId: string,
    days = 30,
  ): Promise<{
    totalLogs: number;
    byAction: Record<string, number>;
    byLevel: Record<string, number>;
    criticalCount: number;
    regulatoryCount: number;
  }> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const qb = this.auditRepo
      .createQueryBuilder('log')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.createdAt >= :since', { since });

    const totalLogs = await qb.clone().getCount();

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

    const byAction: Record<string, number> = {};
    actionCounts.forEach((row) => {
      byAction[row.action] = parseInt(row.count, 10);
    });

    const byLevel: Record<string, number> = {};
    levelCounts.forEach((row) => {
      byLevel[row.level] = parseInt(row.count, 10);
    });

    return {
      totalLogs,
      byAction,
      byLevel,
      criticalCount: byLevel[AuditLevel.CRITICAL] || 0,
      regulatoryCount: byLevel[AuditLevel.REGULATORY] || 0,
    };
  }
}
