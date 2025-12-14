import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThanOrEqual } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import {
  SelfExclusion,
  SelfExclusionDuration,
  SelfExclusionStatus,
  SelfExclusionScope,
} from '../entities/self-exclusion.entity';
import {
  ExclusionReversalRequest,
  ReversalRequestStatus,
} from '../entities/exclusion-reversal-request.entity';
import { Player, PlayerStatus } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditLevel } from '../../audit/entities/audit-log.entity';
import { KafkaService, KafkaTopics } from '../../../shared/kafka/kafka.service';
import { GamstopService } from './gamstop.service';
import { GamstopCheckReason } from '../types/gamstop.types';

/**
 * Self-Exclusion Service
 * GLI-19 §2.6 Self-Exclusion Implementation
 *
 * Features:
 * - Player self-exclusion with predefined periods (24h, 7d, 30d, 6m, 1y, permanent)
 * - Immediate blocking of all gambling activities
 * - Cross-tenant exclusion support
 * - Reversal requests with cooling-off period
 * - GAMSTOP integration
 * - Complete audit trail
 * - Kafka event publishing for service integration
 */
@Injectable()
export class SelfExclusionService {
  private readonly logger = new Logger(SelfExclusionService.name);

  constructor(
    @InjectRepository(SelfExclusion)
    private readonly selfExclusionRepo: Repository<SelfExclusion>,
    @InjectRepository(ExclusionReversalRequest)
    private readonly reversalRequestRepo: Repository<ExclusionReversalRequest>,
    @InjectRepository(Player)
    private readonly playerRepo: Repository<Player>,
    private readonly auditService: AuditService,
    private readonly kafkaService: KafkaService,
    private readonly gamstopService: GamstopService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Exclude player (self-exclusion)
   * GLI-19 §2.6 - Immediate exclusion upon request
   */
  async excludePlayer(
    playerId: string,
    tenantId: string,
    duration: SelfExclusionDuration,
    reason?: string,
    notes?: string,
    scope: SelfExclusionScope = SelfExclusionScope.MULTI_TENANT,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<SelfExclusion> {
    this.logger.log(
      `Initiating self-exclusion for player ${playerId} (duration: ${duration}, scope: ${scope})`,
    );

    // Check if player exists
    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    // Check for existing active exclusion
    const existingExclusion = await this.getActiveExclusion(playerId, tenantId);
    if (existingExclusion) {
      throw new ConflictException(
        `Player ${playerId} already has an active self-exclusion until ${existingExclusion.expiresAt}`,
      );
    }

    // Calculate expiry date based on duration
    const startedAt = new Date();
    const expiresAt = this.calculateExpiryDate(startedAt, duration);

    // Create self-exclusion record
    const exclusion = this.selfExclusionRepo.create({
      playerId,
      tenantId,
      duration,
      status: SelfExclusionStatus.ACTIVE,
      scope,
      startedAt,
      expiresAt,
      reason: reason || null,
      notes: notes || null,
      requestIp: ipAddress || null,
      requestUserAgent: userAgent || null,
    });

    const savedExclusion = await this.selfExclusionRepo.save(exclusion);

    // Update player status to SELF_EXCLUDED
    await this.playerRepo.update(
      { id: playerId, tenantId },
      { status: PlayerStatus.SELF_EXCLUDED },
    );

    // Log to audit trail
    await this.auditService.log({
      tenantId,
      action: AuditAction.PLAYER_SELF_EXCLUDED,
      level: AuditLevel.WARNING,
      entityType: 'SelfExclusion',
      entityId: savedExclusion.id,
      playerId,
      metadata: {
        duration,
        scope,
        startedAt,
        expiresAt,
        reason,
      },
      ipAddress,
      userAgent,
    });

    // Publish Kafka event for other services to block player
    await this.kafkaService.publish(
      KafkaTopics.PLAYER_SELF_EXCLUDED,
      {
        playerId,
        tenantId,
        exclusionId: savedExclusion.id,
        duration,
        scope,
        startedAt,
        expiresAt,
      },
      playerId,
    );

    this.logger.warn(
      `Player ${playerId} self-excluded until ${expiresAt} (scope: ${scope})`,
    );

    return savedExclusion;
  }

  /**
   * Check if player is excluded
   * CRITICAL: Fail-closed - if check fails, block player
   * Used by all services before allowing gambling activities
   */
  async isExcluded(
    playerId: string,
    tenantId: string,
  ): Promise<{ isExcluded: boolean; exclusion?: SelfExclusion }> {
    try {
      // Check for active self-exclusion
      const activeExclusion = await this.selfExclusionRepo.findOne({
        where: [
          // Single-tenant exclusion for this tenant
          {
            playerId,
            tenantId,
            status: SelfExclusionStatus.ACTIVE,
          },
          // Multi-tenant exclusion (applies to all tenants)
          {
            playerId,
            status: SelfExclusionStatus.ACTIVE,
            scope: SelfExclusionScope.MULTI_TENANT,
          },
        ],
      });

      if (activeExclusion) {
        // Check if exclusion has expired
        if (
          activeExclusion.expiresAt &&
          activeExclusion.expiresAt < new Date()
        ) {
          // Auto-expire the exclusion
          await this.expireExclusion(activeExclusion.id);
          return { isExcluded: false };
        }

        return { isExcluded: true, exclusion: activeExclusion };
      }

      // Check GAMSTOP (for UK players)
      const gamstopEnabled = await this.gamstopService.isEnabledForTenant(
        tenantId,
      );
      if (gamstopEnabled) {
        const gamstopCheck = await this.gamstopService.checkPlayer(
          playerId,
          tenantId,
          GamstopCheckReason.PERIODIC_VERIFICATION,
        );

        if (gamstopCheck.isExcluded) {
          this.logger.warn(
            `Player ${playerId} is GAMSTOP excluded - blocking access`,
          );
          return { isExcluded: true };
        }
      }

      return { isExcluded: false };
    } catch (error) {
      // CRITICAL: Fail-closed for safety
      this.logger.error(
        `Self-exclusion check failed for player ${playerId} - failing closed (blocking player)`,
        error.stack,
      );

      // Log critical error to audit trail
      await this.auditService.log({
        tenantId,
        action: AuditAction.SYSTEM_ACTION,
        level: AuditLevel.CRITICAL,
        entityType: 'SelfExclusion',
        entityId: playerId,
        playerId,
        metadata: {
          error: error.message,
          failClosed: true,
        },
      });

      // Return excluded to block player (fail-closed)
      return { isExcluded: true };
    }
  }

  /**
   * Request reversal of self-exclusion
   * GLI-19 §2.6 - Reversal requires cooling-off period and re-verification
   */
  async requestReversal(
    playerId: string,
    tenantId: string,
    exclusionId: string,
    reason?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<ExclusionReversalRequest> {
    this.logger.log(
      `Processing reversal request for exclusion ${exclusionId} by player ${playerId}`,
    );

    // Get exclusion
    const exclusion = await this.selfExclusionRepo.findOne({
      where: { id: exclusionId, playerId, tenantId },
    });

    if (!exclusion) {
      throw new NotFoundException(`Self-exclusion ${exclusionId} not found`);
    }

    if (exclusion.status !== SelfExclusionStatus.ACTIVE) {
      throw new BadRequestException(
        `Self-exclusion ${exclusionId} is not active (status: ${exclusion.status})`,
      );
    }

    // Permanent exclusions cannot be reversed
    if (exclusion.duration === SelfExclusionDuration.PERMANENT) {
      throw new BadRequestException(
        'Permanent self-exclusions cannot be reversed',
      );
    }

    // Check for existing pending reversal request
    const existingRequest = await this.reversalRequestRepo.findOne({
      where: {
        exclusionId,
        status: ReversalRequestStatus.PENDING,
      },
    });

    if (existingRequest) {
      throw new ConflictException(
        `Reversal request already exists for exclusion ${exclusionId}`,
      );
    }

    // Calculate cooling-off period (7 days minimum)
    const coolingOffDays = this.configService.get<number>(
      'SELF_EXCLUSION_COOLING_OFF_DAYS',
      7,
    );
    const coolingOffEndsAt = new Date();
    coolingOffEndsAt.setDate(coolingOffEndsAt.getDate() + coolingOffDays);

    // Create reversal request
    const reversalRequest = this.reversalRequestRepo.create({
      exclusionId,
      playerId,
      tenantId,
      status: ReversalRequestStatus.COOLING_OFF,
      reason: reason || null,
      coolingOffEndsAt,
      kycReverified: false,
      requestIp: ipAddress || null,
      requestUserAgent: userAgent || null,
    });

    const savedRequest = await this.reversalRequestRepo.save(reversalRequest);

    // Log to audit trail
    await this.auditService.log({
      tenantId,
      action: AuditAction.SELF_EXCLUSION_REVERSAL_REQUESTED,
      level: AuditLevel.WARNING,
      entityType: 'ExclusionReversalRequest',
      entityId: savedRequest.id,
      playerId,
      metadata: {
        exclusionId,
        coolingOffEndsAt,
        coolingOffDays,
        reason,
      },
      ipAddress,
      userAgent,
    });

    this.logger.log(
      `Reversal request ${savedRequest.id} created - cooling-off period ends ${coolingOffEndsAt}`,
    );

    return savedRequest;
  }

  /**
   * Process reversal request (admin or automated)
   * GLI-19 §2.6 - Must verify cooling-off period and KYC
   */
  async processReversal(
    requestId: string,
    tenantId: string,
    approve: boolean,
    adminId?: string,
    notes?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<ExclusionReversalRequest> {
    this.logger.log(`Processing reversal request ${requestId}`);

    const reversalRequest = await this.reversalRequestRepo.findOne({
      where: { id: requestId, tenantId },
    });

    if (!reversalRequest) {
      throw new NotFoundException(`Reversal request ${requestId} not found`);
    }

    if (reversalRequest.status !== ReversalRequestStatus.COOLING_OFF) {
      throw new BadRequestException(
        `Reversal request ${requestId} cannot be processed (status: ${reversalRequest.status})`,
      );
    }

    // Check cooling-off period
    if (
      reversalRequest.coolingOffEndsAt &&
      reversalRequest.coolingOffEndsAt > new Date()
    ) {
      throw new BadRequestException(
        `Cooling-off period has not ended yet (ends: ${reversalRequest.coolingOffEndsAt})`,
      );
    }

    // Check KYC re-verification
    if (!reversalRequest.kycReverified) {
      throw new BadRequestException(
        'KYC re-verification required before reversal can be processed',
      );
    }

    const now = new Date();

    if (approve) {
      // Approve reversal
      reversalRequest.status = ReversalRequestStatus.APPROVED;
      reversalRequest.approvedAt = now;
      reversalRequest.approvedBy = adminId || 'SYSTEM';
      reversalRequest.approvalNotes = notes || null;

      // Update exclusion status
      await this.selfExclusionRepo.update(
        { id: reversalRequest.exclusionId },
        {
          status: SelfExclusionStatus.REVERSED,
          reversedAt: now,
          reversedBy: adminId || 'SYSTEM',
          reversalReason: notes || 'Reversal approved',
        },
      );

      // Reactivate player
      await this.playerRepo.update(
        { id: reversalRequest.playerId, tenantId },
        { status: PlayerStatus.ACTIVE },
      );

      // Publish Kafka event
      await this.kafkaService.publish(
        'gammatrix.player.exclusion_ended',
        {
          playerId: reversalRequest.playerId,
          tenantId,
          exclusionId: reversalRequest.exclusionId,
          reversalRequestId: requestId,
        },
        reversalRequest.playerId,
      );

      this.logger.log(
        `Reversal request ${requestId} APPROVED - player ${reversalRequest.playerId} reactivated`,
      );
    } else {
      // Reject reversal
      reversalRequest.status = ReversalRequestStatus.REJECTED;
      reversalRequest.rejectedAt = now;
      reversalRequest.rejectedBy = adminId || 'SYSTEM';
      reversalRequest.rejectionReason = notes || null;

      this.logger.log(`Reversal request ${requestId} REJECTED`);
    }

    const savedRequest = await this.reversalRequestRepo.save(reversalRequest);

    // Log to audit trail
    await this.auditService.log({
      tenantId,
      action: approve
        ? AuditAction.SELF_EXCLUSION_REVERSAL_APPROVED
        : AuditAction.SELF_EXCLUSION_REVERSAL_REJECTED,
      level: AuditLevel.WARNING,
      entityType: 'ExclusionReversalRequest',
      entityId: requestId,
      playerId: reversalRequest.playerId,
      adminId,
      metadata: {
        exclusionId: reversalRequest.exclusionId,
        approve,
        notes,
      },
      ipAddress,
      userAgent,
    });

    return savedRequest;
  }

  /**
   * Get exclusion history for player
   */
  async getExclusionHistory(
    playerId: string,
    tenantId: string,
  ): Promise<SelfExclusion[]> {
    return this.selfExclusionRepo.find({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get active exclusion for player
   */
  async getActiveExclusion(
    playerId: string,
    tenantId: string,
  ): Promise<SelfExclusion | null> {
    const exclusion = await this.selfExclusionRepo.findOne({
      where: [
        {
          playerId,
          tenantId,
          status: SelfExclusionStatus.ACTIVE,
        },
        {
          playerId,
          status: SelfExclusionStatus.ACTIVE,
          scope: SelfExclusionScope.MULTI_TENANT,
        },
      ],
      order: { createdAt: 'DESC' },
    });

    // Auto-expire if needed
    if (exclusion && exclusion.expiresAt && exclusion.expiresAt < new Date()) {
      await this.expireExclusion(exclusion.id);
      return null;
    }

    return exclusion;
  }

  /**
   * Get reversal request
   */
  async getReversalRequest(
    requestId: string,
    tenantId: string,
  ): Promise<ExclusionReversalRequest> {
    const request = await this.reversalRequestRepo.findOne({
      where: { id: requestId, tenantId },
    });

    if (!request) {
      throw new NotFoundException(`Reversal request ${requestId} not found`);
    }

    return request;
  }

  /**
   * Mark KYC as re-verified for reversal request
   */
  async markKycReverified(
    requestId: string,
    tenantId: string,
  ): Promise<ExclusionReversalRequest> {
    const request = await this.getReversalRequest(requestId, tenantId);

    request.kycReverified = true;
    request.kycReverifiedAt = new Date();

    return this.reversalRequestRepo.save(request);
  }

  /**
   * Calculate expiry date based on duration
   */
  private calculateExpiryDate(
    startDate: Date,
    duration: SelfExclusionDuration,
  ): Date | null {
    const expiryDate = new Date(startDate);

    switch (duration) {
      case SelfExclusionDuration.HOURS_24:
        expiryDate.setHours(expiryDate.getHours() + 24);
        break;
      case SelfExclusionDuration.DAYS_7:
        expiryDate.setDate(expiryDate.getDate() + 7);
        break;
      case SelfExclusionDuration.DAYS_30:
        expiryDate.setDate(expiryDate.getDate() + 30);
        break;
      case SelfExclusionDuration.MONTHS_6:
        expiryDate.setMonth(expiryDate.getMonth() + 6);
        break;
      case SelfExclusionDuration.YEAR_1:
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);
        break;
      case SelfExclusionDuration.PERMANENT:
        return null; // Permanent = no expiry
      default:
        throw new BadRequestException(`Invalid duration: ${duration}`);
    }

    return expiryDate;
  }

  /**
   * Expire a self-exclusion
   */
  private async expireExclusion(exclusionId: string): Promise<void> {
    const exclusion = await this.selfExclusionRepo.findOne({
      where: { id: exclusionId },
    });

    if (!exclusion) {
      return;
    }

    exclusion.status = SelfExclusionStatus.EXPIRED;
    await this.selfExclusionRepo.save(exclusion);

    // Reactivate player
    await this.playerRepo.update(
      { id: exclusion.playerId, tenantId: exclusion.tenantId },
      { status: PlayerStatus.ACTIVE },
    );

    // Publish Kafka event
    await this.kafkaService.publish(
      'gammatrix.player.exclusion_ended',
      {
        playerId: exclusion.playerId,
        tenantId: exclusion.tenantId,
        exclusionId,
        reason: 'EXPIRED',
      },
      exclusion.playerId,
    );

    // Log to audit
    await this.auditService.log({
      tenantId: exclusion.tenantId,
      action: AuditAction.SELF_EXCLUSION_EXPIRED,
      level: AuditLevel.INFO,
      entityType: 'SelfExclusion',
      entityId: exclusionId,
      playerId: exclusion.playerId,
      metadata: {
        expiresAt: exclusion.expiresAt,
      },
    });

    this.logger.log(
      `Self-exclusion ${exclusionId} expired - player ${exclusion.playerId} reactivated`,
    );
  }
}
