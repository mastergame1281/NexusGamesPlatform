import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BonusAuditLog, BonusAuditAction, AuditLevel } from './entities/audit-log.entity';

export interface CreateBonusAuditDto {
  tenantId: string;
  action: BonusAuditAction;
  level?: AuditLevel;
  playerId?: string;
  bonusId?: string;
  templateId?: string;
  adminId?: string;
  requestId?: string;
  ipAddress?: string;
  userAgent?: string;
  previousState?: Record<string, any>;
  newState?: Record<string, any>;
  metadata?: Record<string, any>;
  description?: string;
  amount?: number;
  currency?: string;
}

/**
 * GLI-19 §2.10 Compliant Audit Service for Bonus Engine
 */
@Injectable()
export class BonusAuditService {
  private readonly logger = new Logger(BonusAuditService.name);

  constructor(
    @InjectRepository(BonusAuditLog)
    private auditRepo: Repository<BonusAuditLog>,
  ) {}

  /**
   * Log audit event with database persistence
   */
  async log(data: CreateBonusAuditDto): Promise<BonusAuditLog> {
    try {
      const log = this.auditRepo.create({
        ...data,
        level: data.level || AuditLevel.INFO,
      });

      const saved = await this.auditRepo.save(log);

      this.logger.log(
        `[AUDIT] ${data.action} - Player: ${data.playerId || 'N/A'} - Bonus: ${data.bonusId || 'N/A'}`,
      );

      return saved;
    } catch (error) {
      this.logger.error(`Failed to write audit log: ${error.message}`, error.stack);
      console.error('[AUDIT_LOG_FAILURE]', data);
      throw error;
    }
  }

  /**
   * Log bonus lifecycle event
   */
  async logBonusEvent(
    tenantId: string,
    action: BonusAuditAction,
    playerId: string,
    bonusId: string,
    options?: {
      templateId?: string;
      adminId?: string;
      previousState?: Record<string, any>;
      newState?: Record<string, any>;
      amount?: number;
      currency?: string;
      description?: string;
    },
  ): Promise<BonusAuditLog> {
    return this.log({
      tenantId,
      action,
      playerId,
      bonusId,
      ...options,
    });
  }

  /**
   * Log wagering event
   */
  async logWageringEvent(
    tenantId: string,
    action: BonusAuditAction,
    playerId: string,
    bonusId: string,
    wageringData: {
      wageredAmount?: number;
      contributionAmount?: number;
      progress?: number;
      gameId?: string;
      transactionId?: string;
    },
  ): Promise<BonusAuditLog> {
    return this.log({
      tenantId,
      action,
      playerId,
      bonusId,
      metadata: wageringData,
      amount: wageringData.wageredAmount,
      description: `Wagering ${action.toLowerCase().replace('wagering_', '')}`,
    });
  }

  /**
   * Log abuse event
   */
  async logAbuseEvent(
    tenantId: string,
    action: BonusAuditAction,
    playerId: string,
    reason: string,
    evidence: Record<string, any>,
  ): Promise<BonusAuditLog> {
    return this.log({
      tenantId,
      action,
      playerId,
      level: AuditLevel.WARNING,
      metadata: { reason, evidence },
      description: reason,
    });
  }

  /**
   * Find audit logs by player
   */
  async findByPlayer(playerId: string, tenantId?: string): Promise<BonusAuditLog[]> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;

    return this.auditRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  /**
   * Find audit logs by bonus
   */
  async findByBonus(bonusId: string): Promise<BonusAuditLog[]> {
    return this.auditRepo.find({
      where: { bonusId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get audit statistics
   */
  async getStatistics(tenantId?: string): Promise<{
    total: number;
    byAction: Record<string, number>;
    abuseFlags24h: number;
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

    const total = await qb.clone().getCount();

    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const abuseFlags24h = await qb
      .clone()
      .andWhere('log.createdAt >= :since', { since: since24h })
      .andWhere('log.action IN (:...actions)', {
        actions: [BonusAuditAction.ABUSE_FLAG_RAISED, BonusAuditAction.ABUSE_PATTERN_DETECTED],
      })
      .getCount();

    const byAction: Record<string, number> = {};
    actionCounts.forEach((row) => {
      byAction[row.action] = parseInt(row.count, 10);
    });

    return { total, byAction, abuseFlags24h };
  }
}
