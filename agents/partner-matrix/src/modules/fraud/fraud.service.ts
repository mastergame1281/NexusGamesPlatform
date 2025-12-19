import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ListFraudAlertsDto,
  UpdateFraudAlertStatusDto,
  CreateFraudAlertDto,
  FraudAlertResponse,
  PaginatedFraudAlertsResponse,
  FraudAlertStats,
  FraudAlertStatus,
  FraudSeverity,
} from './dto/fraud-alert.dto';

@Injectable()
export class FraudService {
  private readonly logger = new Logger(FraudService.name);

  constructor(
    private prisma: PrismaService,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Create a new fraud alert
   */
  async createAlert(data: CreateFraudAlertDto): Promise<FraudAlertResponse> {
    const alert = await this.prisma.fraudLog.create({
      data: {
        type: data.type as string,
        alertType: data.type,
        severity: data.severity as string,
        severityLevel: data.severity,
        affiliateId: data.affiliateId,
        playerId: data.playerId,
        transactionId: data.transactionId,
        ipAddress: data.ipAddress,
        description: data.description,
        data: data.data || {},
        riskScore: data.riskScore,
        status: 'PENDING',
      },
    });

    // Emit event for real-time notifications
    await this.eventEmitter.emitAsync('fraud.alert.created', {
      id: alert.id,
      type: alert.type,
      severity: alert.severity,
    });

    return this.toResponse(alert);
  }

  /**
   * Get fraud alerts with pagination and filters
   */
  async findAllPaginated(filters: ListFraudAlertsDto): Promise<PaginatedFraudAlertsResponse> {
    const page = filters.page || 0;
    const limit = Math.min(filters.limit || 20, 100);

    const where: any = {};

    if (filters.status) {
      where.status = filters.status;
    }
    if (filters.type) {
      where.OR = [
        { type: filters.type },
        { alertType: filters.type },
      ];
    }
    if (filters.severity) {
      where.OR = where.OR || [];
      where.OR.push(
        { severity: filters.severity },
        { severityLevel: filters.severity },
      );
    }
    if (filters.affiliateId) {
      where.affiliateId = filters.affiliateId;
    }
    if (filters.playerId) {
      where.playerId = filters.playerId;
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
    if (filters.search) {
      where.OR = [
        { description: { contains: filters.search, mode: 'insensitive' } },
        { playerId: { contains: filters.search, mode: 'insensitive' } },
        { affiliateId: { contains: filters.search, mode: 'insensitive' } },
        { ipAddress: { contains: filters.search } },
      ];
    }

    const [alerts, total] = await Promise.all([
      this.prisma.fraudLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: page * limit,
        take: limit,
      }),
      this.prisma.fraudLog.count({ where }),
    ]);

    return {
      data: alerts.map((a) => this.toResponse(a)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get a single fraud alert by ID
   */
  async findById(id: string): Promise<FraudAlertResponse> {
    const alert = await this.prisma.fraudLog.findUnique({ where: { id } });
    if (!alert) {
      throw new NotFoundException(`Fraud alert ${id} not found`);
    }
    return this.toResponse(alert);
  }

  /**
   * Update fraud alert status
   */
  async updateStatus(id: string, data: UpdateFraudAlertStatusDto, userId?: string): Promise<FraudAlertResponse> {
    const existing = await this.prisma.fraudLog.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Fraud alert ${id} not found`);
    }

    const updateData: any = {
      status: data.status,
      actionTaken: data.actionTaken,
    };

    // Handle status transitions
    if (data.status === 'INVESTIGATING' && existing.status === 'PENDING') {
      updateData.assignedTo = data.assignedTo || userId;
      updateData.assignedAt = new Date();
    }

    if (data.status === 'RESOLVED' || data.status === 'FALSE_POSITIVE') {
      updateData.resolvedBy = userId;
      updateData.resolvedAt = new Date();
      updateData.resolution = data.resolution;
    }

    const alert = await this.prisma.fraudLog.update({
      where: { id },
      data: updateData,
    });

    // Emit status change event
    await this.eventEmitter.emitAsync('fraud.alert.statusChanged', {
      id: alert.id,
      oldStatus: existing.status,
      newStatus: data.status,
    });

    return this.toResponse(alert);
  }

  /**
   * Verify transaction (approve/block/flag)
   */
  async verifyTransaction(alertId: string, action: 'APPROVE' | 'BLOCK' | 'FLAG', reason?: string, userId?: string) {
    const alert = await this.prisma.fraudLog.findUnique({ where: { id: alertId } });
    if (!alert) {
      throw new NotFoundException(`Fraud alert ${alertId} not found`);
    }

    let newStatus: FraudAlertStatus;
    let actionTaken: string;

    switch (action) {
      case 'APPROVE':
        newStatus = FraudAlertStatus.FALSE_POSITIVE;
        actionTaken = 'TRANSACTION_APPROVED';
        break;
      case 'BLOCK':
        newStatus = FraudAlertStatus.RESOLVED;
        actionTaken = 'TRANSACTION_BLOCKED';
        break;
      case 'FLAG':
        newStatus = FraudAlertStatus.ESCALATED;
        actionTaken = 'FLAGGED_FOR_REVIEW';
        break;
    }

    const updated = await this.prisma.fraudLog.update({
      where: { id: alertId },
      data: {
        status: newStatus,
        actionTaken,
        resolution: reason,
        resolvedBy: userId,
        resolvedAt: action !== 'FLAG' ? new Date() : undefined,
      },
    });

    // Emit verification event
    await this.eventEmitter.emitAsync('fraud.transaction.verified', {
      alertId,
      transactionId: alert.transactionId,
      action,
      reason,
    });

    return {
      success: true,
      alert: this.toResponse(updated),
      action,
      message: `Transaction ${action.toLowerCase()}ed successfully`,
    };
  }

  /**
   * Get fraud alert statistics
   */
  async getStatistics(): Promise<FraudAlertStats> {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [total, byStatusRaw, bySeverityRaw, byTypeRaw, count24h, count7d] = await Promise.all([
      this.prisma.fraudLog.count(),
      this.prisma.fraudLog.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
      this.prisma.fraudLog.groupBy({
        by: ['severity'],
        _count: { id: true },
      }),
      this.prisma.fraudLog.groupBy({
        by: ['type'],
        _count: { id: true },
      }),
      this.prisma.fraudLog.count({
        where: { createdAt: { gte: last24Hours } },
      }),
      this.prisma.fraudLog.count({
        where: { createdAt: { gte: last7Days } },
      }),
    ]);

    const byStatus = {} as Record<FraudAlertStatus, number>;
    for (const s of Object.values(FraudAlertStatus)) {
      byStatus[s] = 0;
    }
    for (const item of byStatusRaw) {
      byStatus[item.status as FraudAlertStatus] = item._count.id;
    }

    const bySeverity = {} as Record<FraudSeverity, number>;
    for (const s of Object.values(FraudSeverity)) {
      bySeverity[s] = 0;
    }
    for (const item of bySeverityRaw) {
      if (item.severity in FraudSeverity) {
        bySeverity[item.severity as FraudSeverity] = item._count.id;
      }
    }

    const byType: Record<string, number> = {};
    for (const item of byTypeRaw) {
      byType[item.type] = item._count.id;
    }

    return {
      total,
      byStatus,
      bySeverity,
      byType,
      last24Hours: count24h,
      last7Days: count7d,
    };
  }

  // Legacy method - kept for backwards compatibility
  async logFraud(data: {
    type: string;
    severity: string;
    affiliateId?: string;
    playerId?: string;
    ipAddress: string;
    description: string;
    data: any;
    actionTaken?: string;
  }) {
    return this.prisma.fraudLog.create({
      data: {
        ...data,
        status: 'PENDING',
      },
    });
  }

  // Legacy method - kept for backwards compatibility
  async getFraudLogs(filters?: {
    affiliateId?: string;
    type?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    return this.prisma.fraudLog.findMany({
      where: {
        affiliateId: filters?.affiliateId,
        type: filters?.type,
        createdAt: {
          gte: filters?.startDate,
          lte: filters?.endDate,
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  private toResponse(alert: any): FraudAlertResponse {
    return {
      id: alert.id,
      type: alert.type,
      alertType: alert.alertType,
      severity: alert.severity,
      severityLevel: alert.severityLevel,
      status: alert.status || 'PENDING',
      affiliateId: alert.affiliateId,
      playerId: alert.playerId,
      transactionId: alert.transactionId,
      ipAddress: alert.ipAddress,
      description: alert.description,
      data: alert.data,
      actionTaken: alert.actionTaken,
      assignedTo: alert.assignedTo,
      assignedAt: alert.assignedAt?.toISOString() || null,
      resolvedBy: alert.resolvedBy,
      resolvedAt: alert.resolvedAt?.toISOString() || null,
      resolution: alert.resolution,
      riskScore: alert.riskScore,
      createdAt: alert.createdAt.toISOString(),
      updatedAt: alert.updatedAt?.toISOString() || alert.createdAt.toISOString(),
    };
  }

  /**
   * Check bet patterns for potential fraud
   */
  async checkBetPattern(
    playerId: string,
    betData: { betAmount: number; gameId: string; timestamp: Date },
  ): Promise<void> {
    // Get player attribution to find affiliate
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
    });

    if (!attribution) {
      return;
    }

    // Check for unusual betting patterns
    const patterns = await this.detectBetPatterns(playerId, betData);

    if (patterns.suspicious) {
      await this.logFraud({
        type: patterns.type || 'UNUSUAL_PATTERN',
        severity: patterns.severity || 'MEDIUM',
        affiliateId: attribution.affiliateId,
        playerId,
        ipAddress: '',
        description: patterns.description || 'Suspicious betting pattern detected',
        data: {
          betAmount: betData.betAmount,
          gameId: betData.gameId,
          timestamp: betData.timestamp,
          patterns: patterns.details,
        },
      });

      await this.eventEmitter.emitAsync('fraud.detected', {
        affiliateId: attribution.affiliateId,
        playerId,
        type: patterns.type,
        severity: patterns.severity,
      });
    }
  }

  private async detectBetPatterns(
    playerId: string,
    betData: { betAmount: number; gameId: string; timestamp: Date },
  ): Promise<{
    suspicious: boolean;
    type?: string;
    severity?: string;
    description?: string;
    details?: any;
  }> {
    // Get recent betting activity
    const recentActivity = await this.prisma.playerActivity.findMany({
      where: { playerId },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });

    // Pattern detection logic
    // 1. Check for extremely high bet amounts
    if (betData.betAmount > 10000) {
      return {
        suspicious: true,
        type: 'HIGH_STAKE',
        severity: 'HIGH',
        description: `Unusually high bet amount: ${betData.betAmount}`,
        details: { betAmount: betData.betAmount },
      };
    }

    // 2. Check for rapid-fire betting (would need more context)
    const recentBets = recentActivity.filter(
      (a) => new Date(a.createdAt).getTime() > Date.now() - 5 * 60 * 1000,
    );

    if (recentBets.length > 100) {
      return {
        suspicious: true,
        type: 'RAPID_BETTING',
        severity: 'MEDIUM',
        description: 'Unusually high betting frequency detected',
        details: { betCount: recentBets.length, timeWindow: '5 minutes' },
      };
    }

    return { suspicious: false };
  }
}
