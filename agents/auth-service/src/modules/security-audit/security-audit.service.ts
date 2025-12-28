import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual } from 'typeorm';
import {
  ISecurityAuditService,
  CreateSecurityAuditDto,
  QuerySecurityAuditDto,
  UpdateRemediationDto,
  SecurityAuditLogResponse,
  SecurityEventType,
  ThreatLevel,
  RemediationStatus,
} from '../../../../../libs/security-audit/src';
import { SecurityAuditLog } from './entities/security-audit-log.entity';

@Injectable()
export class SecurityAuditService implements ISecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(
    @InjectRepository(SecurityAuditLog)
    private readonly repository: Repository<SecurityAuditLog>,
  ) {}

  async log(data: CreateSecurityAuditDto): Promise<SecurityAuditLogResponse> {
    const entity = this.repository.create({
      ...data,
      threatLevel: data.threatLevel ?? ThreatLevel.LOW,
      failedAttempts: data.failedAttempts ?? 0,
      isBlocked: data.isBlocked ?? false,
      remediationStatus: RemediationStatus.PENDING,
    });

    const saved = await this.repository.save(entity);
    return this.toResponse(saved);
  }

  async logAuthFailure(
    tenantId: string,
    userId: string | undefined,
    ipAddress: string,
    reason: string,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse> {
    return this.log({
      tenantId,
      eventType: SecurityEventType.AUTHENTICATION_FAILURE,
      threatLevel: ThreatLevel.MEDIUM,
      userId,
      ipAddress,
      description: reason,
      metadata,
      serviceName: 'auth-service',
    });
  }

  async logUnauthorizedAccess(
    tenantId: string,
    userId: string | undefined,
    resource: string,
    ipAddress: string,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse> {
    return this.log({
      tenantId,
      eventType: SecurityEventType.UNAUTHORIZED_ACCESS,
      threatLevel: ThreatLevel.HIGH,
      userId,
      ipAddress,
      targetResource: resource,
      metadata,
      serviceName: 'auth-service',
    });
  }

  async logSuspiciousActivity(
    tenantId: string,
    userId: string | undefined,
    description: string,
    threatLevel: ThreatLevel,
    metadata?: Record<string, any>,
  ): Promise<SecurityAuditLogResponse> {
    return this.log({
      tenantId,
      eventType: SecurityEventType.SUSPICIOUS_ACTIVITY,
      threatLevel,
      userId,
      description,
      metadata,
      serviceName: 'auth-service',
    });
  }

  async logBruteForceAttempt(
    tenantId: string,
    ipAddress: string,
    failedAttempts: number,
    isBlocked: boolean,
    blockDuration?: number,
  ): Promise<SecurityAuditLogResponse> {
    return this.log({
      tenantId,
      eventType: SecurityEventType.BRUTE_FORCE_DETECTED,
      threatLevel: isBlocked ? ThreatLevel.CRITICAL : ThreatLevel.HIGH,
      ipAddress,
      failedAttempts,
      isBlocked,
      blockDuration,
      serviceName: 'auth-service',
    });
  }

  async logCrossTenantAttempt(
    tenantId: string,
    userId: string,
    targetTenantId: string,
    resource: string,
    ipAddress: string,
  ): Promise<SecurityAuditLogResponse> {
    return this.log({
      tenantId,
      eventType: SecurityEventType.CROSS_TENANT_ACCESS_ATTEMPT,
      threatLevel: ThreatLevel.CRITICAL,
      userId,
      ipAddress,
      targetResource: resource,
      metadata: { targetTenantId },
      serviceName: 'auth-service',
    });
  }

  async findAll(query: QuerySecurityAuditDto): Promise<{
    data: SecurityAuditLogResponse[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const {
      tenantId,
      eventType,
      threatLevel,
      remediationStatus,
      userId,
      affiliateId,
      ipAddress,
      isBlocked,
      startDate,
      endDate,
      limit = 50,
      offset = 0,
      orderBy = 'createdAt',
      orderDirection = 'desc',
    } = query;

    const qb = this.repository.createQueryBuilder('log');
    qb.where('log.tenantId = :tenantId', { tenantId });

    if (eventType) qb.andWhere('log.eventType = :eventType', { eventType });
    if (threatLevel) qb.andWhere('log.threatLevel = :threatLevel', { threatLevel });
    if (remediationStatus) qb.andWhere('log.remediationStatus = :remediationStatus', { remediationStatus });
    if (userId) qb.andWhere('log.userId = :userId', { userId });
    if (affiliateId) qb.andWhere('log.affiliateId = :affiliateId', { affiliateId });
    if (ipAddress) qb.andWhere('log.ipAddress = :ipAddress', { ipAddress });
    if (isBlocked !== undefined) qb.andWhere('log.isBlocked = :isBlocked', { isBlocked });
    if (startDate && endDate) {
      qb.andWhere('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate });
    } else if (startDate) {
      qb.andWhere('log.createdAt >= :startDate', { startDate });
    } else if (endDate) {
      qb.andWhere('log.createdAt <= :endDate', { endDate });
    }

    qb.orderBy(`log.${orderBy}`, orderDirection.toUpperCase() as 'ASC' | 'DESC');
    qb.skip(offset).take(limit);

    const [entities, total] = await qb.getManyAndCount();

    return {
      data: entities.map((e) => this.toResponse(e)),
      total,
      limit,
      offset,
    };
  }

  async findOne(tenantId: string, id: string): Promise<SecurityAuditLogResponse | null> {
    const entity = await this.repository.findOne({
      where: { id, tenantId },
    });
    return entity ? this.toResponse(entity) : null;
  }

  async updateRemediation(
    tenantId: string,
    id: string,
    data: UpdateRemediationDto,
  ): Promise<SecurityAuditLogResponse> {
    const entity = await this.repository.findOneOrFail({
      where: { id, tenantId },
    });

    entity.remediationStatus = data.remediationStatus;
    if (data.resolvedBy) entity.resolvedBy = data.resolvedBy;
    if (data.resolution) entity.resolution = data.resolution;
    if (data.remediationStatus === RemediationStatus.RESOLVED) {
      entity.resolvedAt = new Date();
    }

    const saved = await this.repository.save(entity);
    return this.toResponse(saved);
  }

  async getStats(
    tenantId: string,
    startDate: Date,
    endDate: Date,
  ): Promise<{
    totalEvents: number;
    byEventType: Record<SecurityEventType, number>;
    byThreatLevel: Record<ThreatLevel, number>;
    byRemediationStatus: Record<RemediationStatus, number>;
    blockedIps: number;
    topAttackers: Array<{ ipAddress: string; count: number }>;
  }> {
    const baseWhere = {
      tenantId,
      createdAt: Between(startDate, endDate),
    };

    const totalEvents = await this.repository.count({ where: baseWhere });

    const eventTypeStats = await this.repository
      .createQueryBuilder('log')
      .select('log.eventType', 'eventType')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .groupBy('log.eventType')
      .getRawMany();

    const threatLevelStats = await this.repository
      .createQueryBuilder('log')
      .select('log.threatLevel', 'threatLevel')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .groupBy('log.threatLevel')
      .getRawMany();

    const remediationStats = await this.repository
      .createQueryBuilder('log')
      .select('log.remediationStatus', 'remediationStatus')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .groupBy('log.remediationStatus')
      .getRawMany();

    const blockedIps = await this.repository.count({
      where: { ...baseWhere, isBlocked: true },
    });

    const topAttackers = await this.repository
      .createQueryBuilder('log')
      .select('log.ipAddress', 'ipAddress')
      .addSelect('COUNT(*)', 'count')
      .where('log.tenantId = :tenantId', { tenantId })
      .andWhere('log.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .andWhere('log.ipAddress IS NOT NULL')
      .groupBy('log.ipAddress')
      .orderBy('count', 'DESC')
      .limit(10)
      .getRawMany();

    const byEventType = {} as Record<SecurityEventType, number>;
    eventTypeStats.forEach((s) => (byEventType[s.eventType as SecurityEventType] = parseInt(s.count)));

    const byThreatLevel = {} as Record<ThreatLevel, number>;
    threatLevelStats.forEach((s) => (byThreatLevel[s.threatLevel as ThreatLevel] = parseInt(s.count)));

    const byRemediationStatus = {} as Record<RemediationStatus, number>;
    remediationStats.forEach((s) => (byRemediationStatus[s.remediationStatus as RemediationStatus] = parseInt(s.count)));

    return {
      totalEvents,
      byEventType,
      byThreatLevel,
      byRemediationStatus,
      blockedIps,
      topAttackers: topAttackers.map((a) => ({
        ipAddress: a.ipAddress,
        count: parseInt(a.count),
      })),
    };
  }

  async getRecentCriticalEvents(
    tenantId: string,
    limit = 10,
  ): Promise<SecurityAuditLogResponse[]> {
    const entities = await this.repository.find({
      where: {
        tenantId,
        threatLevel: ThreatLevel.CRITICAL,
      },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    return entities.map((e) => this.toResponse(e));
  }

  async isIpBlocked(tenantId: string, ipAddress: string): Promise<boolean> {
    const blocked = await this.repository.findOne({
      where: {
        tenantId,
        ipAddress,
        isBlocked: true,
      },
      order: { createdAt: 'DESC' },
    });

    if (!blocked) return false;

    if (blocked.blockDuration) {
      const blockExpiry = new Date(blocked.createdAt.getTime() + blocked.blockDuration * 1000);
      return blockExpiry > new Date();
    }

    return true;
  }

  async getFailedAttemptCount(
    tenantId: string,
    identifier: string,
    eventType: SecurityEventType,
    windowMinutes: number,
  ): Promise<number> {
    const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);

    return this.repository.count({
      where: [
        {
          tenantId,
          eventType,
          ipAddress: identifier,
          createdAt: MoreThanOrEqual(windowStart),
        },
        {
          tenantId,
          eventType,
          userId: identifier,
          createdAt: MoreThanOrEqual(windowStart),
        },
      ],
    });
  }

  private toResponse(entity: SecurityAuditLog): SecurityAuditLogResponse {
    return {
      id: entity.id,
      tenantId: entity.tenantId,
      eventType: entity.eventType,
      threatLevel: entity.threatLevel,
      userId: entity.userId,
      affiliateId: entity.affiliateId,
      actorType: entity.actorType,
      targetResource: entity.targetResource,
      targetEntityType: entity.targetEntityType,
      targetEntityId: entity.targetEntityId,
      ipAddress: entity.ipAddress,
      userAgent: entity.userAgent,
      country: entity.country,
      city: entity.city,
      requestId: entity.requestId,
      sessionId: entity.sessionId,
      attackSignature: entity.attackSignature,
      failedAttempts: entity.failedAttempts,
      isBlocked: entity.isBlocked,
      blockDuration: entity.blockDuration,
      rawPayload: entity.rawPayload,
      headers: entity.headers,
      metadata: entity.metadata,
      remediationStatus: entity.remediationStatus,
      resolvedBy: entity.resolvedBy,
      resolvedAt: entity.resolvedAt,
      resolution: entity.resolution,
      description: entity.description,
      serviceName: entity.serviceName,
      createdAt: entity.createdAt,
      updatedAt: entity.updatedAt,
    };
  }
}
