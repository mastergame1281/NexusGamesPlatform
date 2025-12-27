import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  Prisma,
  SecurityEventType as PrismaSecurityEventType,
  ThreatLevel as PrismaThreatLevel,
  RemediationStatus as PrismaRemediationStatus,
} from '@prisma/client';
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

@Injectable()
export class SecurityAuditService implements ISecurityAuditService {
  private readonly logger = new Logger(SecurityAuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(data: CreateSecurityAuditDto): Promise<SecurityAuditLogResponse> {
    try {
      const log = await this.prisma.securityAuditLog.create({
        data: {
          tenantId: data.tenantId,
          eventType: data.eventType as PrismaSecurityEventType,
          threatLevel: (data.threatLevel || ThreatLevel.LOW) as PrismaThreatLevel,
          userId: data.userId,
          affiliateId: data.affiliateId,
          actorType: data.actorType,
          targetResource: data.targetResource,
          targetEntityType: data.targetEntityType,
          targetEntityId: data.targetEntityId,
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          country: data.country,
          city: data.city,
          requestId: data.requestId,
          sessionId: data.sessionId,
          attackSignature: data.attackSignature,
          failedAttempts: data.failedAttempts || 1,
          isBlocked: data.isBlocked || false,
          blockDuration: data.blockDuration,
          rawPayload: data.rawPayload,
          headers: data.headers as Prisma.InputJsonValue,
          metadata: data.metadata as Prisma.InputJsonValue,
          description: data.description,
          serviceName: data.serviceName || 'partner-matrix',
        },
      });

      this.logger.log(
        `[SECURITY] ${data.eventType} - Threat: ${data.threatLevel || 'LOW'} - IP: ${data.ipAddress || 'N/A'}`,
      );

      return this.mapToResponse(log);
    } catch (error) {
      this.logger.error(`Failed to write security audit log: ${error.message}`, error.stack);
      throw error;
    }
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
      targetResource: resource,
      ipAddress,
      description: `Unauthorized access attempt to ${resource}`,
      metadata,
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
      description: isBlocked
        ? `IP blocked for ${blockDuration} seconds after ${failedAttempts} failed attempts`
        : `Brute force detected: ${failedAttempts} failed attempts`,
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
      targetResource: resource,
      ipAddress,
      description: `Cross-tenant access attempt from tenant ${tenantId} to ${targetTenantId}`,
      metadata: { targetTenantId },
    });
  }

  async findAll(query: QuerySecurityAuditDto): Promise<{
    data: SecurityAuditLogResponse[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const { limit = 20, offset = 0 } = query;

    const where: Prisma.SecurityAuditLogWhereInput = {
      tenantId: query.tenantId,
    };

    if (query.eventType) where.eventType = query.eventType as PrismaSecurityEventType;
    if (query.threatLevel) where.threatLevel = query.threatLevel as PrismaThreatLevel;
    if (query.remediationStatus) where.remediationStatus = query.remediationStatus as PrismaRemediationStatus;
    if (query.userId) where.userId = query.userId;
    if (query.affiliateId) where.affiliateId = query.affiliateId;
    if (query.ipAddress) where.ipAddress = query.ipAddress;
    if (query.isBlocked !== undefined) where.isBlocked = query.isBlocked;

    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = query.startDate;
      if (query.endDate) where.createdAt.lte = query.endDate;
    }

    const orderBy: Prisma.SecurityAuditLogOrderByWithRelationInput = {
      [query.orderBy || 'createdAt']: query.orderDirection || 'desc',
    };

    const [data, total] = await Promise.all([
      this.prisma.securityAuditLog.findMany({
        where,
        orderBy,
        skip: offset,
        take: limit,
      }),
      this.prisma.securityAuditLog.count({ where }),
    ]);

    return {
      data: data.map((log) => this.mapToResponse(log)),
      total,
      limit,
      offset,
    };
  }

  async findOne(tenantId: string, id: string): Promise<SecurityAuditLogResponse | null> {
    const log = await this.prisma.securityAuditLog.findFirst({
      where: { id, tenantId },
    });

    return log ? this.mapToResponse(log) : null;
  }

  async updateRemediation(
    tenantId: string,
    id: string,
    data: UpdateRemediationDto,
  ): Promise<SecurityAuditLogResponse> {
    const existing = await this.prisma.securityAuditLog.findFirst({
      where: { id, tenantId },
    });

    if (!existing) {
      throw new NotFoundException(`Security audit log ${id} not found`);
    }

    const updated = await this.prisma.securityAuditLog.update({
      where: { id },
      data: {
        remediationStatus: data.remediationStatus,
        resolvedBy: data.resolvedBy,
        resolution: data.resolution,
        resolvedAt: data.remediationStatus === RemediationStatus.RESOLVED ? new Date() : undefined,
      },
    });

    return this.mapToResponse(updated);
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
    const where: Prisma.SecurityAuditLogWhereInput = {
      tenantId,
      createdAt: { gte: startDate, lte: endDate },
    };

    const [totalEvents, blockedIps, eventTypeGroups, threatLevelGroups, remediationGroups, topAttackers] =
      await Promise.all([
        this.prisma.securityAuditLog.count({ where }),
        this.prisma.securityAuditLog.count({ where: { ...where, isBlocked: true } }),
        this.prisma.securityAuditLog.groupBy({
          by: ['eventType'],
          where,
          _count: { eventType: true },
        }),
        this.prisma.securityAuditLog.groupBy({
          by: ['threatLevel'],
          where,
          _count: { threatLevel: true },
        }),
        this.prisma.securityAuditLog.groupBy({
          by: ['remediationStatus'],
          where,
          _count: { remediationStatus: true },
        }),
        this.prisma.securityAuditLog.groupBy({
          by: ['ipAddress'],
          where: { ...where, ipAddress: { not: null } },
          _count: { ipAddress: true },
          orderBy: { _count: { ipAddress: 'desc' } },
          take: 10,
        }),
      ]);

    const byEventType = {} as Record<SecurityEventType, number>;
    eventTypeGroups.forEach((g) => {
      byEventType[g.eventType as SecurityEventType] = g._count.eventType;
    });

    const byThreatLevel = {} as Record<ThreatLevel, number>;
    threatLevelGroups.forEach((g) => {
      byThreatLevel[g.threatLevel as ThreatLevel] = g._count.threatLevel;
    });

    const byRemediationStatus = {} as Record<RemediationStatus, number>;
    remediationGroups.forEach((g) => {
      byRemediationStatus[g.remediationStatus as RemediationStatus] = g._count.remediationStatus;
    });

    return {
      totalEvents,
      byEventType,
      byThreatLevel,
      byRemediationStatus,
      blockedIps,
      topAttackers: topAttackers.map((a) => ({
        ipAddress: a.ipAddress!,
        count: a._count.ipAddress,
      })),
    };
  }

  async getRecentCriticalEvents(tenantId: string, limit = 10): Promise<SecurityAuditLogResponse[]> {
    const logs = await this.prisma.securityAuditLog.findMany({
      where: {
        tenantId,
        threatLevel: { in: [PrismaThreatLevel.HIGH, PrismaThreatLevel.CRITICAL] },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return logs.map((log) => this.mapToResponse(log));
  }

  async isIpBlocked(tenantId: string, ipAddress: string): Promise<boolean> {
    const recentBlock = await this.prisma.securityAuditLog.findFirst({
      where: {
        tenantId,
        ipAddress,
        isBlocked: true,
        blockDuration: { not: null },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!recentBlock || !recentBlock.blockDuration) {
      return false;
    }

    const blockExpiresAt = new Date(
      recentBlock.createdAt.getTime() + recentBlock.blockDuration * 1000,
    );
    return new Date() < blockExpiresAt;
  }

  async getFailedAttemptCount(
    tenantId: string,
    identifier: string,
    eventType: SecurityEventType,
    windowMinutes: number,
  ): Promise<number> {
    const windowStart = new Date(Date.now() - windowMinutes * 60 * 1000);

    return this.prisma.securityAuditLog.count({
      where: {
        tenantId,
        eventType: eventType as PrismaSecurityEventType,
        createdAt: { gte: windowStart },
        OR: [{ ipAddress: identifier }, { userId: identifier }],
      },
    });
  }

  private mapToResponse(log: any): SecurityAuditLogResponse {
    return {
      id: log.id,
      tenantId: log.tenantId,
      eventType: log.eventType as SecurityEventType,
      threatLevel: log.threatLevel as ThreatLevel,
      userId: log.userId,
      affiliateId: log.affiliateId,
      actorType: log.actorType,
      targetResource: log.targetResource,
      targetEntityType: log.targetEntityType,
      targetEntityId: log.targetEntityId,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      country: log.country,
      city: log.city,
      requestId: log.requestId,
      sessionId: log.sessionId,
      attackSignature: log.attackSignature,
      failedAttempts: log.failedAttempts,
      isBlocked: log.isBlocked,
      blockDuration: log.blockDuration,
      rawPayload: log.rawPayload,
      headers: log.headers as Record<string, any>,
      metadata: log.metadata as Record<string, any>,
      remediationStatus: log.remediationStatus as RemediationStatus,
      resolvedBy: log.resolvedBy,
      resolvedAt: log.resolvedAt,
      resolution: log.resolution,
      description: log.description,
      serviceName: log.serviceName,
      createdAt: log.createdAt,
      updatedAt: log.updatedAt,
    };
  }
}
