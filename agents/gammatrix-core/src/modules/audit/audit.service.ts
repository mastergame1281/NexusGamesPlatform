import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In, Like } from 'typeorm';
import { AuditLog, AuditAction, AuditLevel } from './entities/audit-log.entity';

export interface ListAuditLogsDto {
  page?: number;
  limit?: number;
  adminId?: string;
  playerId?: string;
  action?: AuditAction | AuditAction[];
  entityType?: string;
  entityId?: string;
  level?: AuditLevel | AuditLevel[];
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  sortBy?: 'createdAt' | 'level' | 'action';
  sortOrder?: 'asc' | 'desc';
  tenantId?: string;
}

export interface PaginatedAuditLogs {
  data: AuditLog[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private auditRepo: Repository<AuditLog>,
  ) {}

  async log(data: {
    tenantId: string;
    action: AuditAction;
    entityType: string;
    entityId: string;
    playerId?: string;
    adminId?: string;
    oldValues?: any;
    newValues?: any;
    metadata?: any;
    ipAddress?: string;
    userAgent?: string;
    description?: string;
    level?: AuditLevel;
  }): Promise<AuditLog> {
    const log = this.auditRepo.create({
      ...data,
      level: data.level || AuditLevel.INFO,
    });

    return this.auditRepo.save(log);
  }

  /**
   * List audit logs with pagination and filters
   */
  async findAll(query: ListAuditLogsDto): Promise<PaginatedAuditLogs> {
    const {
      page = 0,
      limit = 20,
      adminId,
      playerId,
      action,
      entityType,
      entityId,
      level,
      dateFrom,
      dateTo,
      search,
      sortBy = 'createdAt',
      sortOrder = 'desc',
      tenantId,
    } = query;

    const queryBuilder = this.auditRepo.createQueryBuilder('log');

    // Apply tenant filter
    if (tenantId) {
      queryBuilder.andWhere('log.tenantId = :tenantId', { tenantId });
    }

    // Apply filters
    if (adminId) {
      queryBuilder.andWhere('log.adminId = :adminId', { adminId });
    }

    if (playerId) {
      queryBuilder.andWhere('log.playerId = :playerId', { playerId });
    }

    if (action) {
      const actions = Array.isArray(action) ? action : [action];
      queryBuilder.andWhere('log.action IN (:...actions)', { actions });
    }

    if (entityType) {
      queryBuilder.andWhere('log.entityType = :entityType', { entityType });
    }

    if (entityId) {
      queryBuilder.andWhere('log.entityId = :entityId', { entityId });
    }

    if (level) {
      const levels = Array.isArray(level) ? level : [level];
      queryBuilder.andWhere('log.level IN (:...levels)', { levels });
    }

    if (dateFrom) {
      queryBuilder.andWhere('log.createdAt >= :dateFrom', { dateFrom: new Date(dateFrom) });
    }

    if (dateTo) {
      queryBuilder.andWhere('log.createdAt <= :dateTo', { dateTo: new Date(dateTo) });
    }

    if (search) {
      queryBuilder.andWhere(
        '(log.description ILIKE :search OR log.entityType ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    // Apply sorting
    const sortColumn = `log.${sortBy}`;
    queryBuilder.orderBy(sortColumn, sortOrder.toUpperCase() as 'ASC' | 'DESC');

    // Get total count
    const total = await queryBuilder.getCount();

    // Apply pagination
    queryBuilder.skip(page * limit).take(limit);

    // Execute query
    const logs = await queryBuilder.getMany();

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

  async findByEntity(entityType: string, entityId: string): Promise<AuditLog[]> {
    return this.auditRepo.find({
      where: { entityType, entityId },
      order: { createdAt: 'DESC' },
    });
  }

  async findByPlayer(playerId: string): Promise<AuditLog[]> {
    return this.auditRepo.find({
      where: { playerId },
      order: { createdAt: 'DESC' },
    });
  }

  async findById(id: string): Promise<AuditLog | null> {
    return this.auditRepo.findOne({ where: { id } });
  }

  /**
   * Get audit statistics
   */
  async getStatistics(tenantId?: string): Promise<{
    total: number;
    byAction: Record<string, number>;
    byLevel: Record<string, number>;
    last24Hours: number;
  }> {
    const queryBuilder = this.auditRepo.createQueryBuilder('log');

    if (tenantId) {
      queryBuilder.where('log.tenantId = :tenantId', { tenantId });
    }

    // Get counts by action
    const actionCounts = await queryBuilder
      .clone()
      .select('log.action', 'action')
      .addSelect('COUNT(*)', 'count')
      .groupBy('log.action')
      .getRawMany();

    // Get counts by level
    const levelCounts = await queryBuilder
      .clone()
      .select('log.level', 'level')
      .addSelect('COUNT(*)', 'count')
      .groupBy('log.level')
      .getRawMany();

    // Get total
    const total = await queryBuilder.clone().getCount();

    // Get last 24 hours count
    const last24Hours = await queryBuilder
      .clone()
      .andWhere('log.createdAt >= :since', {
        since: new Date(Date.now() - 24 * 60 * 60 * 1000),
      })
      .getCount();

    const byAction: Record<string, number> = {};
    actionCounts.forEach((row) => {
      byAction[row.action] = parseInt(row.count, 10);
    });

    const byLevel: Record<string, number> = {};
    levelCounts.forEach((row) => {
      byLevel[row.level] = parseInt(row.count, 10);
    });

    return { total, byAction, byLevel, last24Hours };
  }
}
