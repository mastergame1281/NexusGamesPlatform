import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PlayerLimit,
  LimitType,
  LimitStatus,
} from '../entities/player-limit.entity';
import { AuditService } from '../../audit/audit.service';
import { ComplianceAuditAction } from '../../audit/entities/audit-log.entity';
import { getJurisdictionConfig } from '../../config/jurisdictions';

export interface SetLimitDto {
  playerId: string;
  limitType: LimitType;
  value: number;
  currency?: string;
  setBy?: string;
}

export interface PlayerLimits {
  dailyDeposit?: PlayerLimit;
  weeklyDeposit?: PlayerLimit;
  monthlyDeposit?: PlayerLimit;
  dailyLoss?: PlayerLimit;
  weeklyLoss?: PlayerLimit;
  monthlyLoss?: PlayerLimit;
  sessionTime?: PlayerLimit;
}

/**
 * Player Limits Service
 * Responsible Gaming deposit, loss, and session limits
 */
@Injectable()
export class LimitsService {
  private readonly logger = new Logger(LimitsService.name);

  // Cooling off periods for limit increases (in hours)
  private readonly increaseCoolingOff: Record<LimitType, number> = {
    [LimitType.DAILY_DEPOSIT]: 24,
    [LimitType.WEEKLY_DEPOSIT]: 24,
    [LimitType.MONTHLY_DEPOSIT]: 24,
    [LimitType.DAILY_LOSS]: 24,
    [LimitType.WEEKLY_LOSS]: 24,
    [LimitType.MONTHLY_LOSS]: 24,
    [LimitType.DAILY_WAGER]: 24,
    [LimitType.WEEKLY_WAGER]: 24,
    [LimitType.MONTHLY_WAGER]: 24,
    [LimitType.SESSION_TIME]: 0, // Immediate
    [LimitType.SESSION_LOSS]: 0, // Immediate
  };

  constructor(
    @InjectRepository(PlayerLimit)
    private readonly limitRepo: Repository<PlayerLimit>,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Set a player limit
   * Decreases are immediate, increases have cooling off period
   */
  async setLimit(
    tenantId: string,
    dto: SetLimitDto,
  ): Promise<PlayerLimit> {
    const { playerId, limitType, value, currency = 'EUR', setBy = 'player' } = dto;

    // Get existing limit
    const existing = await this.getLimit(tenantId, playerId, limitType);

    if (existing) {
      return this.updateLimit(tenantId, playerId, existing, value, setBy);
    }

    // Create new limit
    const periodDates = this.calculatePeriodDates(limitType);

    const limit = this.limitRepo.create({
      tenantId,
      playerId,
      limitType,
      limitValue: value,
      currency,
      status: LimitStatus.ACTIVE,
      currentUsage: 0,
      periodStartAt: periodDates.start,
      periodEndsAt: periodDates.end,
      setBy,
      auditTrail: [
        {
          action: 'LIMIT_CREATED',
          performedBy: setBy,
          timestamp: new Date(),
          newValue: value,
          notes: `Initial limit set to ${value} ${currency}`,
        },
      ],
    });

    const saved = await this.limitRepo.save(limit);

    // Audit log
    const auditAction = this.getAuditAction(limitType);
    await this.auditService.logRgEvent(
      tenantId,
      auditAction,
      {
        playerId,
        targetId: saved.id,
        targetType: 'player_limit',
        description: `${limitType} limit set to ${value}`,
        newState: { limitType, value, currency },
      },
    );

    return saved;
  }

  /**
   * Update existing limit
   */
  private async updateLimit(
    tenantId: string,
    playerId: string,
    existing: PlayerLimit,
    newValue: number,
    setBy: string,
  ): Promise<PlayerLimit> {
    const currentValue = Number(existing.limitValue);
    const isIncrease = newValue > currentValue;

    if (isIncrease) {
      // Increases require cooling off period
      const coolingOffHours = this.increaseCoolingOff[existing.limitType];

      if (coolingOffHours > 0) {
        const effectiveAt = new Date();
        effectiveAt.setHours(effectiveAt.getHours() + coolingOffHours);

        existing.pendingValue = newValue;
        existing.pendingEffectiveAt = effectiveAt;
        existing.status = LimitStatus.PENDING_INCREASE;
        existing.pendingReason = `Increase requires ${coolingOffHours}h cooling off period`;

        existing.auditTrail = [
          ...(existing.auditTrail || []),
          {
            action: 'LIMIT_INCREASE_REQUESTED',
            performedBy: setBy,
            timestamp: new Date(),
            previousValue: currentValue,
            newValue,
            notes: `Effective at ${effectiveAt.toISOString()}`,
          },
        ];

        const saved = await this.limitRepo.save(existing);

        await this.auditService.logRgEvent(
          tenantId,
          this.getAuditAction(existing.limitType),
          {
            playerId,
            targetId: saved.id,
            description: `${existing.limitType} increase requested (pending)`,
            previousState: { value: currentValue },
            newState: { value: newValue, pendingUntil: effectiveAt },
          },
        );

        return saved;
      }
    }

    // Decreases are immediate
    existing.limitValue = newValue;
    existing.status = LimitStatus.ACTIVE;
    existing.pendingValue = null;
    existing.pendingEffectiveAt = null;

    existing.auditTrail = [
      ...(existing.auditTrail || []),
      {
        action: isIncrease ? 'LIMIT_INCREASED' : 'LIMIT_DECREASED',
        performedBy: setBy,
        timestamp: new Date(),
        previousValue: currentValue,
        newValue,
      },
    ];

    const saved = await this.limitRepo.save(existing);

    await this.auditService.logRgEvent(
      tenantId,
      this.getAuditAction(existing.limitType),
      {
        playerId,
        targetId: saved.id,
        description: `${existing.limitType} ${isIncrease ? 'increased' : 'decreased'} to ${newValue}`,
        previousState: { value: currentValue },
        newState: { value: newValue },
      },
    );

    return saved;
  }

  /**
   * Process pending limit increases (called by scheduler)
   */
  async processPendingLimits(): Promise<number> {
    const pendingLimits = await this.limitRepo.find({
      where: { status: LimitStatus.PENDING_INCREASE },
    });

    let processed = 0;
    const now = new Date();

    for (const limit of pendingLimits) {
      if (limit.pendingEffectiveAt && now >= limit.pendingEffectiveAt) {
        const previousValue = Number(limit.limitValue);
        limit.limitValue = limit.pendingValue!;
        limit.status = LimitStatus.ACTIVE;
        limit.pendingValue = null;
        limit.pendingEffectiveAt = null;
        limit.pendingReason = null;

        limit.auditTrail = [
          ...(limit.auditTrail || []),
          {
            action: 'PENDING_LIMIT_APPLIED',
            performedBy: 'system',
            timestamp: now,
            previousValue,
            newValue: Number(limit.limitValue),
          },
        ];

        await this.limitRepo.save(limit);
        processed++;

        this.logger.log(`Applied pending limit for player ${limit.playerId}: ${limit.limitType}`);
      }
    }

    return processed;
  }

  /**
   * Get a specific limit
   */
  async getLimit(
    tenantId: string,
    playerId: string,
    limitType: LimitType,
  ): Promise<PlayerLimit | null> {
    return this.limitRepo.findOne({
      where: { tenantId, playerId, limitType },
    });
  }

  /**
   * Get all limits for a player
   */
  async getPlayerLimits(
    tenantId: string,
    playerId: string,
  ): Promise<PlayerLimits> {
    const limits = await this.limitRepo.find({
      where: { tenantId, playerId },
    });

    const result: PlayerLimits = {};

    for (const limit of limits) {
      switch (limit.limitType) {
        case LimitType.DAILY_DEPOSIT:
          result.dailyDeposit = limit;
          break;
        case LimitType.WEEKLY_DEPOSIT:
          result.weeklyDeposit = limit;
          break;
        case LimitType.MONTHLY_DEPOSIT:
          result.monthlyDeposit = limit;
          break;
        case LimitType.DAILY_LOSS:
          result.dailyLoss = limit;
          break;
        case LimitType.WEEKLY_LOSS:
          result.weeklyLoss = limit;
          break;
        case LimitType.MONTHLY_LOSS:
          result.monthlyLoss = limit;
          break;
        case LimitType.SESSION_TIME:
          result.sessionTime = limit;
          break;
      }
    }

    return result;
  }

  /**
   * Check if a deposit is within limits
   */
  async checkDepositAllowed(
    tenantId: string,
    playerId: string,
    amount: number,
    currency: string,
  ): Promise<{
    allowed: boolean;
    limitType?: LimitType;
    remaining?: number;
    reason?: string;
  }> {
    const depositLimits = [
      LimitType.DAILY_DEPOSIT,
      LimitType.WEEKLY_DEPOSIT,
      LimitType.MONTHLY_DEPOSIT,
    ];

    for (const limitType of depositLimits) {
      const limit = await this.getLimit(tenantId, playerId, limitType);

      if (limit && limit.status === LimitStatus.ACTIVE) {
        // Reset period if needed
        await this.checkAndResetPeriod(limit);

        const currentUsage = Number(limit.currentUsage);
        const limitValue = Number(limit.limitValue);
        const remaining = limitValue - currentUsage;

        if (amount > remaining) {
          return {
            allowed: false,
            limitType,
            remaining,
            reason: `${limitType} limit would be exceeded. Remaining: ${remaining} ${limit.currency}`,
          };
        }
      }
    }

    return { allowed: true };
  }

  /**
   * Record deposit usage against limits
   */
  async recordDepositUsage(
    tenantId: string,
    playerId: string,
    amount: number,
  ): Promise<void> {
    const depositLimits = [
      LimitType.DAILY_DEPOSIT,
      LimitType.WEEKLY_DEPOSIT,
      LimitType.MONTHLY_DEPOSIT,
    ];

    for (const limitType of depositLimits) {
      const limit = await this.getLimit(tenantId, playerId, limitType);

      if (limit && limit.status === LimitStatus.ACTIVE) {
        await this.checkAndResetPeriod(limit);
        limit.currentUsage = Number(limit.currentUsage) + amount;
        await this.limitRepo.save(limit);
      }
    }
  }

  /**
   * Check and reset period if needed
   */
  private async checkAndResetPeriod(limit: PlayerLimit): Promise<void> {
    if (!limit.periodEndsAt || new Date() > limit.periodEndsAt) {
      const periodDates = this.calculatePeriodDates(limit.limitType);
      limit.currentUsage = 0;
      limit.periodStartAt = periodDates.start;
      limit.periodEndsAt = periodDates.end;
      await this.limitRepo.save(limit);
    }
  }

  /**
   * Remove a limit
   */
  async removeLimit(
    tenantId: string,
    playerId: string,
    limitType: LimitType,
    removedBy: string,
  ): Promise<void> {
    const limit = await this.getLimit(tenantId, playerId, limitType);

    if (!limit) {
      return;
    }

    limit.status = LimitStatus.INACTIVE;
    limit.auditTrail = [
      ...(limit.auditTrail || []),
      {
        action: 'LIMIT_REMOVED',
        performedBy: removedBy,
        timestamp: new Date(),
        previousValue: Number(limit.limitValue),
      },
    ];

    await this.limitRepo.save(limit);

    await this.auditService.logRgEvent(
      tenantId,
      this.getAuditAction(limitType),
      {
        playerId,
        targetId: limit.id,
        description: `${limitType} limit removed`,
        previousState: { value: Number(limit.limitValue) },
        newState: { status: 'INACTIVE' },
      },
    );
  }

  /**
   * Calculate period start and end dates
   */
  private calculatePeriodDates(limitType: LimitType): { start: Date; end: Date } {
    const now = new Date();
    const start = new Date(now);
    const end = new Date(now);

    start.setHours(0, 0, 0, 0);

    if (limitType.includes('DAILY')) {
      end.setDate(end.getDate() + 1);
    } else if (limitType.includes('WEEKLY')) {
      end.setDate(end.getDate() + 7);
    } else if (limitType.includes('MONTHLY')) {
      end.setMonth(end.getMonth() + 1);
    }

    end.setHours(0, 0, 0, 0);

    return { start, end };
  }

  /**
   * Get audit action for limit type
   */
  private getAuditAction(limitType: LimitType): ComplianceAuditAction {
    if (limitType.includes('DEPOSIT')) {
      return ComplianceAuditAction.DEPOSIT_LIMIT_SET;
    } else if (limitType.includes('LOSS')) {
      return ComplianceAuditAction.LOSS_LIMIT_SET;
    } else if (limitType.includes('SESSION')) {
      return ComplianceAuditAction.SESSION_LIMIT_SET;
    }
    return ComplianceAuditAction.DEPOSIT_LIMIT_SET;
  }
}
