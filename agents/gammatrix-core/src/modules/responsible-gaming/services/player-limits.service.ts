import { Injectable, Logger, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, Between, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  PlayerLimit,
  LimitType,
  LimitPeriod,
  LimitStatus,
} from '../entities/player-limit.entity';
import {
  LimitChangeRequest,
  RequestStatus,
  RequestType,
} from '../entities/limit-change-request.entity';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { Session, SessionStatus } from '../../session/entities/session.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { KafkaService } from '../../../shared/kafka/kafka.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';
import {
  SetLimitDto,
  CheckLimitDto,
  CheckLimitResponseDto,
  PlayerLimitResponseDto,
  LimitChangeRequestResponseDto,
  GetPlayerLimitsResponseDto,
  AdminSetLimitDto,
} from '../dto/player-limits.dto';

/**
 * GLI-19 §2.5 Player Limits Service
 *
 * Enforces responsible gaming limits in real-time:
 * - Deposit limits: daily, weekly, monthly
 * - Loss limits: daily, weekly, monthly
 * - Wager limits: per-bet maximum
 * - Session limits: duration-based
 *
 * Key Features:
 * - Real-time enforcement before transactions
 * - Immediate effect for limit decreases
 * - Cooling off period for limit increases (24-72 hours, tenant-configurable)
 * - Kafka events for integration with money-matrix
 * - Full audit logging
 */
@Injectable()
export class PlayerLimitsService {
  private readonly logger = new Logger(PlayerLimitsService.name);

  // Map limit types to their periods
  private readonly limitPeriodMap: Record<LimitType, LimitPeriod> = {
    [LimitType.DEPOSIT_DAILY]: LimitPeriod.DAILY,
    [LimitType.DEPOSIT_WEEKLY]: LimitPeriod.WEEKLY,
    [LimitType.DEPOSIT_MONTHLY]: LimitPeriod.MONTHLY,
    [LimitType.LOSS_DAILY]: LimitPeriod.DAILY,
    [LimitType.LOSS_WEEKLY]: LimitPeriod.WEEKLY,
    [LimitType.LOSS_MONTHLY]: LimitPeriod.MONTHLY,
    [LimitType.WAGER_PER_BET]: LimitPeriod.PER_BET,
    [LimitType.SESSION_DURATION]: LimitPeriod.SESSION,
  };

  constructor(
    @InjectRepository(PlayerLimit)
    private readonly playerLimitRepo: Repository<PlayerLimit>,
    @InjectRepository(LimitChangeRequest)
    private readonly changeRequestRepo: Repository<LimitChangeRequest>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(Session)
    private readonly sessionRepo: Repository<Session>,
    @InjectRepository(Wallet)
    private readonly walletRepo: Repository<Wallet>,
    private readonly kafkaService: KafkaService,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Set or update a player limit
   * - Decreases: Immediate effect
   * - Increases: Requires cooling off period (creates LimitChangeRequest)
   */
  async setLimit(
    playerId: string,
    tenantId: string,
    dto: SetLimitDto,
    context?: {
      adminId?: string;
      ipAddress?: string;
      userAgent?: string;
    },
  ): Promise<PlayerLimitResponseDto | LimitChangeRequestResponseDto> {
    const { limitType, amount, metadata } = dto;
    const period = this.limitPeriodMap[limitType];

    // Check if limit already exists
    const existingLimit = await this.playerLimitRepo.findOne({
      where: {
        playerId,
        tenantId,
        limitType,
        deletedAt: null as any,
      },
    });

    // New limit - create immediately
    if (!existingLimit) {
      const newLimit = this.playerLimitRepo.create({
        playerId,
        tenantId,
        limitType,
        period,
        amount,
        status: LimitStatus.ACTIVE,
        effectiveAt: new Date(),
        setByPlayer: !context?.adminId,
        setByAdminId: context?.adminId || null,
        metadata,
        ipAddress: context?.ipAddress || null,
        userAgent: context?.userAgent || null,
      });

      const saved = await this.playerLimitRepo.save(newLimit);

      // Audit log
      await this.auditService.log({
        tenantId,
        action: AuditAction.SYSTEM_ACTION,
        entityType: 'PlayerLimit',
        entityId: saved.id,
        playerId,
        adminId: context?.adminId,
        newValues: { limitType, amount, period },
        metadata: { operation: 'CREATE_LIMIT', ...metadata },
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
      });

      // Kafka event
      await this.kafkaService.publish('gammatrix.player.limit_set', {
        playerId,
        tenantId,
        limitType,
        amount,
        period,
        effectiveAt: saved.effectiveAt,
        setByAdmin: !!context?.adminId,
      });

      return this.mapLimitToDto(saved);
    }

    // Updating existing limit
    const isIncrease = amount > Number(existingLimit.amount);
    const isDecrease = amount < Number(existingLimit.amount);

    // Limit decrease - immediate effect
    if (isDecrease) {
      const previousAmount = existingLimit.amount;
      existingLimit.amount = amount;
      existingLimit.previousAmount = previousAmount;
      existingLimit.effectiveAt = new Date();
      existingLimit.setByPlayer = !context?.adminId;
      existingLimit.setByAdminId = context?.adminId || null;
      existingLimit.metadata = metadata || existingLimit.metadata;

      const updated = await this.playerLimitRepo.save(existingLimit);

      // Audit log
      await this.auditService.log({
        tenantId,
        action: AuditAction.SYSTEM_ACTION,
        entityType: 'PlayerLimit',
        entityId: updated.id,
        playerId,
        adminId: context?.adminId,
        oldValues: { amount: previousAmount },
        newValues: { amount },
        metadata: { operation: 'DECREASE_LIMIT', ...metadata },
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
      });

      // Kafka event
      await this.kafkaService.publish('gammatrix.player.limit_decreased', {
        playerId,
        tenantId,
        limitType,
        previousAmount,
        newAmount: amount,
        effectiveAt: updated.effectiveAt,
      });

      return this.mapLimitToDto(updated);
    }

    // Limit increase - requires cooling off period
    if (isIncrease) {
      const coolingOffHours = this.getCoolingOffPeriod(tenantId);
      const requestedAt = new Date();
      const effectiveAt = new Date(requestedAt.getTime() + coolingOffHours * 60 * 60 * 1000);

      const changeRequest = this.changeRequestRepo.create({
        playerId,
        tenantId,
        limitType,
        requestType: RequestType.INCREASE,
        currentAmount: existingLimit.amount,
        requestedAmount: amount,
        status: RequestStatus.PENDING,
        requestedAt,
        effectiveAt,
        coolingOffHours,
        playerLimitId: existingLimit.id,
        metadata,
        ipAddress: context?.ipAddress || null,
        userAgent: context?.userAgent || null,
      });

      const saved = await this.changeRequestRepo.save(changeRequest);

      // Update existing limit status
      existingLimit.status = LimitStatus.PENDING_INCREASE;
      await this.playerLimitRepo.save(existingLimit);

      // Audit log
      await this.auditService.log({
        tenantId,
        action: AuditAction.SYSTEM_ACTION,
        entityType: 'LimitChangeRequest',
        entityId: saved.id,
        playerId,
        adminId: context?.adminId,
        newValues: {
          limitType,
          currentAmount: existingLimit.amount,
          requestedAmount: amount,
          effectiveAt,
          coolingOffHours,
        },
        metadata: { operation: 'REQUEST_LIMIT_INCREASE', ...metadata },
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
      });

      // Kafka event
      await this.kafkaService.publish('gammatrix.player.limit_increase_requested', {
        playerId,
        tenantId,
        limitType,
        currentAmount: existingLimit.amount,
        requestedAmount: amount,
        effectiveAt,
        coolingOffHours,
      });

      return this.mapChangeRequestToDto(saved);
    }

    // No change in amount
    return this.mapLimitToDto(existingLimit);
  }

  /**
   * Admin override to set limit without cooling off period
   */
  async adminSetLimit(
    dto: AdminSetLimitDto,
    adminId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<PlayerLimitResponseDto> {
    const { playerId, tenantId, limitType, amount, metadata, skipCoolingOff } = dto;
    const period = this.limitPeriodMap[limitType];

    const existingLimit = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId, limitType, deletedAt: null as any },
    });

    if (!existingLimit || skipCoolingOff) {
      // Create or force update immediately
      const limit = existingLimit || this.playerLimitRepo.create({ playerId, tenantId, limitType, period });

      limit.amount = amount;
      limit.status = LimitStatus.ACTIVE;
      limit.effectiveAt = new Date();
      limit.setByPlayer = false;
      limit.setByAdminId = adminId;
      limit.metadata = metadata || limit.metadata;

      const saved = await this.playerLimitRepo.save(limit);

      await this.auditService.log({
        tenantId,
        action: AuditAction.ADMIN_ACTION,
        entityType: 'PlayerLimit',
        entityId: saved.id,
        playerId,
        adminId,
        newValues: { limitType, amount, skipCoolingOff },
        metadata: { operation: 'ADMIN_SET_LIMIT', ...metadata },
        ipAddress: context?.ipAddress,
        userAgent: context?.userAgent,
      });

      await this.kafkaService.publish('gammatrix.player.limit_set_by_admin', {
        playerId,
        tenantId,
        limitType,
        amount,
        adminId,
        skipCoolingOff,
      });

      return this.mapLimitToDto(saved);
    }

    // Use normal flow
    const result = await this.setLimit(playerId, tenantId, dto, {
      adminId,
      ...context,
    });

    return result as PlayerLimitResponseDto;
  }

  /**
   * Get all limits for a player
   */
  async getLimits(playerId: string, tenantId: string): Promise<GetPlayerLimitsResponseDto> {
    const limits = await this.playerLimitRepo.find({
      where: { playerId, tenantId, deletedAt: null as any },
      order: { createdAt: 'DESC' },
    });

    const pendingRequests = await this.changeRequestRepo.find({
      where: {
        playerId,
        tenantId,
        status: RequestStatus.PENDING,
      },
      order: { requestedAt: 'DESC' },
    });

    const currentUsage = await this.calculateCurrentUsage(playerId, tenantId);

    return {
      limits: limits.map(l => this.mapLimitToDto(l)),
      pendingRequests: pendingRequests.map(r => this.mapChangeRequestToDto(r)),
      currentUsage,
    };
  }

  /**
   * Check if a transaction is within limits
   * CRITICAL: Must be called before processing any deposit/wager/loss
   */
  async checkLimit(dto: CheckLimitDto): Promise<CheckLimitResponseDto> {
    const { playerId, tenantId, limitType, amount } = dto;

    // Get active limit
    const limit = await this.playerLimitRepo.findOne({
      where: {
        playerId,
        tenantId,
        limitType,
        status: LimitStatus.ACTIVE,
        deletedAt: null as any,
      },
    });

    // No limit set - allow
    if (!limit) {
      return {
        allowed: true,
        remaining: Number.MAX_SAFE_INTEGER,
        limitAmount: 0,
        usedAmount: 0,
        limitType,
      };
    }

    // Calculate used amount based on limit type
    const usedAmount = await this.calculateUsedAmount(playerId, tenantId, limitType);
    const limitAmount = Number(limit.amount);
    const remaining = Math.max(0, limitAmount - usedAmount);
    const allowed = usedAmount + amount <= limitAmount;

    // Publish Kafka event for limit check
    await this.kafkaService.publish('gammatrix.player.limit_checked', {
      playerId,
      tenantId,
      limitType,
      amount,
      allowed,
      remaining,
      limitAmount,
      usedAmount,
    });

    return {
      allowed,
      remaining,
      limitAmount,
      usedAmount,
      limitType,
      reason: allowed ? undefined : `${limitType} limit exceeded`,
    };
  }

  /**
   * Process a limit increase after cooling off period expires
   * This should be called by a scheduled job or manually by admin
   */
  async processLimitIncrease(requestId: string): Promise<PlayerLimitResponseDto> {
    const request = await this.changeRequestRepo.findOne({
      where: { id: requestId },
    });

    if (!request) {
      throw new NotFoundException('Limit change request not found');
    }

    if (request.status !== RequestStatus.PENDING) {
      throw new BadRequestException('Request is not pending');
    }

    // Check if cooling off period has elapsed
    const now = new Date();
    if (now < request.effectiveAt) {
      throw new BadRequestException(
        `Cooling off period not yet elapsed. Effective at: ${request.effectiveAt.toISOString()}`,
      );
    }

    // Ensure playerLimitId exists
    if (!request.playerLimitId) {
      throw new NotFoundException('Player limit ID not found in change request');
    }

    // Update the player limit
    const limit = await this.playerLimitRepo.findOne({
      where: { id: request.playerLimitId },
    });

    if (!limit) {
      throw new NotFoundException('Player limit not found');
    }

    limit.previousAmount = limit.amount;
    limit.amount = request.requestedAmount;
    limit.status = LimitStatus.ACTIVE;
    limit.effectiveAt = now;

    const updated = await this.playerLimitRepo.save(limit);

    // Update request status
    request.status = RequestStatus.APPROVED;
    request.processedAt = now;
    await this.changeRequestRepo.save(request);

    // Audit log
    await this.auditService.log({
      tenantId: request.tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'PlayerLimit',
      entityId: limit.id,
      playerId: request.playerId,
      oldValues: { amount: limit.previousAmount },
      newValues: { amount: limit.amount },
      metadata: { operation: 'PROCESS_LIMIT_INCREASE', requestId },
    });

    // Kafka event
    await this.kafkaService.publish('gammatrix.player.limit_increased', {
      playerId: request.playerId,
      tenantId: request.tenantId,
      limitType: request.limitType,
      previousAmount: limit.previousAmount,
      newAmount: limit.amount,
      requestId,
    });

    return this.mapLimitToDto(updated);
  }

  /**
   * Cancel a pending limit increase request
   */
  async cancelLimitRequest(
    requestId: string,
    playerId: string,
    tenantId: string,
    reason?: string,
  ): Promise<void> {
    const request = await this.changeRequestRepo.findOne({
      where: {
        id: requestId,
        playerId,
        tenantId,
        status: RequestStatus.PENDING,
      },
    });

    if (!request) {
      throw new NotFoundException('Pending limit change request not found');
    }

    request.status = RequestStatus.CANCELLED;
    request.cancellationReason = reason || 'Cancelled by player';
    request.processedAt = new Date();

    await this.changeRequestRepo.save(request);

    // Restore limit status
    if (request.playerLimitId) {
      const limit = await this.playerLimitRepo.findOne({
        where: { id: request.playerLimitId },
      });
      if (limit) {
        limit.status = LimitStatus.ACTIVE;
        await this.playerLimitRepo.save(limit);
      }
    }

    // Audit log
    await this.auditService.log({
      tenantId,
      action: AuditAction.SYSTEM_ACTION,
      entityType: 'LimitChangeRequest',
      entityId: requestId,
      playerId,
      newValues: { status: RequestStatus.CANCELLED, reason },
      metadata: { operation: 'CANCEL_LIMIT_REQUEST' },
    });

    // Kafka event
    await this.kafkaService.publish('gammatrix.player.limit_request_cancelled', {
      playerId,
      tenantId,
      requestId,
      limitType: request.limitType,
      reason,
    });
  }

  /**
   * Calculate used amount for a specific limit type
   */
  private async calculateUsedAmount(
    playerId: string,
    tenantId: string,
    limitType: LimitType,
  ): Promise<number> {
    const wallet = await this.walletRepo.findOne({
      where: { playerId },
    });

    if (!wallet) {
      return 0;
    }

    const { startDate, endDate } = this.getDateRange(limitType);

    switch (limitType) {
      case LimitType.DEPOSIT_DAILY:
      case LimitType.DEPOSIT_WEEKLY:
      case LimitType.DEPOSIT_MONTHLY:
        return this.calculateDeposits(wallet.id, startDate, endDate);

      case LimitType.LOSS_DAILY:
      case LimitType.LOSS_WEEKLY:
      case LimitType.LOSS_MONTHLY:
        return this.calculateLosses(wallet.id, startDate, endDate);

      case LimitType.SESSION_DURATION:
        return this.calculateCurrentSessionDuration(playerId, tenantId);

      case LimitType.WAGER_PER_BET:
        // Per-bet limit is checked against individual transaction amount
        return 0;

      default:
        return 0;
    }
  }

  /**
   * Calculate current usage statistics
   */
  private async calculateCurrentUsage(playerId: string, tenantId: string) {
    const wallet = await this.walletRepo.findOne({
      where: { playerId },
    });

    if (!wallet) {
      return {
        dailyDeposits: 0,
        weeklyDeposits: 0,
        monthlyDeposits: 0,
        dailyLosses: 0,
        weeklyLosses: 0,
        monthlyLosses: 0,
        currentSessionDuration: 0,
      };
    }

    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - now.getDay());
    startOfWeek.setHours(0, 0, 0, 0);
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
      dailyDeposits,
      weeklyDeposits,
      monthlyDeposits,
      dailyLosses,
      weeklyLosses,
      monthlyLosses,
      currentSessionDuration,
    ] = await Promise.all([
      this.calculateDeposits(wallet.id, startOfDay, now),
      this.calculateDeposits(wallet.id, startOfWeek, now),
      this.calculateDeposits(wallet.id, startOfMonth, now),
      this.calculateLosses(wallet.id, startOfDay, now),
      this.calculateLosses(wallet.id, startOfWeek, now),
      this.calculateLosses(wallet.id, startOfMonth, now),
      this.calculateCurrentSessionDuration(playerId, tenantId),
    ]);

    return {
      dailyDeposits,
      weeklyDeposits,
      monthlyDeposits,
      dailyLosses,
      weeklyLosses,
      monthlyLosses,
      currentSessionDuration,
    };
  }

  private async calculateDeposits(walletId: string, startDate: Date, endDate: Date): Promise<number> {
    const result = await this.transactionRepo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'total')
      .where('t.walletId = :walletId', { walletId })
      .andWhere('t.type = :type', { type: TransactionType.DEPOSIT })
      .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
      .andWhere('t.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
      .getRawOne();

    return Number(result?.total || 0);
  }

  private async calculateLosses(walletId: string, startDate: Date, endDate: Date): Promise<number> {
    // Losses = Bets - Wins
    const [bets, wins] = await Promise.all([
      this.transactionRepo
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.walletId = :walletId', { walletId })
        .andWhere('t.type = :type', { type: TransactionType.BET })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('t.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
        .getRawOne(),
      this.transactionRepo
        .createQueryBuilder('t')
        .select('COALESCE(SUM(t.amount), 0)', 'total')
        .where('t.walletId = :walletId', { walletId })
        .andWhere('t.type = :type', { type: TransactionType.WIN })
        .andWhere('t.status = :status', { status: TransactionStatus.COMPLETED })
        .andWhere('t.createdAt BETWEEN :startDate AND :endDate', { startDate, endDate })
        .getRawOne(),
    ]);

    const totalBets = Number(bets?.total || 0);
    const totalWins = Number(wins?.total || 0);
    return Math.max(0, totalBets - totalWins);
  }

  private async calculateCurrentSessionDuration(playerId: string, tenantId: string): Promise<number> {
    const activeSession = await this.sessionRepo.findOne({
      where: {
        playerId,
        status: SessionStatus.ACTIVE,
      },
      order: { createdAt: 'DESC' },
    });

    if (!activeSession) {
      return 0;
    }

    const now = new Date();
    const durationMs = now.getTime() - activeSession.createdAt.getTime();
    return Math.floor(durationMs / 60000); // Convert to minutes
  }

  private getDateRange(limitType: LimitType): { startDate: Date; endDate: Date } {
    const now = new Date();
    const endDate = now;
    let startDate: Date;

    if (limitType.includes('DAILY')) {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (limitType.includes('WEEKLY')) {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - now.getDay());
      startDate.setHours(0, 0, 0, 0);
    } else if (limitType.includes('MONTHLY')) {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else {
      startDate = new Date(0);
    }

    return { startDate, endDate };
  }

  private getCoolingOffPeriod(tenantId: string): number {
    // Default to 24 hours, configurable per tenant via environment variable
    const defaultHours = 24;
    const configKey = `TENANT_${tenantId}_LIMIT_COOLING_OFF_HOURS`;
    return this.configService.get<number>(configKey, defaultHours);
  }

  private mapLimitToDto(limit: PlayerLimit): PlayerLimitResponseDto {
    return {
      id: limit.id,
      playerId: limit.playerId,
      limitType: limit.limitType,
      period: limit.period,
      amount: Number(limit.amount),
      status: limit.status,
      effectiveAt: limit.effectiveAt ?? undefined,
      previousAmount: limit.previousAmount ? Number(limit.previousAmount) : undefined,
      setByPlayer: limit.setByPlayer,
      createdAt: limit.createdAt,
      updatedAt: limit.updatedAt,
    };
  }

  private mapChangeRequestToDto(request: LimitChangeRequest): LimitChangeRequestResponseDto {
    return {
      id: request.id,
      playerId: request.playerId,
      limitType: request.limitType,
      requestType: request.requestType,
      currentAmount: Number(request.currentAmount),
      requestedAmount: Number(request.requestedAmount),
      status: request.status,
      requestedAt: request.requestedAt,
      effectiveAt: request.effectiveAt,
      coolingOffHours: request.coolingOffHours,
      processedAt: request.processedAt ?? undefined,
    };
  }
}
