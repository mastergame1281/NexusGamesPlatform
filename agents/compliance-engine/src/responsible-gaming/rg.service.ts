import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SelfExclusion,
  ExclusionType,
  ExclusionStatus,
} from './entities/self-exclusion.entity';
import { LimitsService, PlayerLimits } from './limits/limits.service';
import { GamstopService, GamstopPlayerData } from './gamstop/gamstop.service';
import { AuditService } from '../audit/audit.service';
import { ComplianceAuditAction } from '../audit/entities/audit-log.entity';
import { getJurisdictionConfig } from '../config/jurisdictions';

export interface RgStatus {
  playerId: string;
  isExcluded: boolean;
  isCoolingOff: boolean;
  isGamstopExcluded: boolean;
  exclusionEndDate?: Date;
  coolingOffEndDate?: Date;
  limits: PlayerLimits;
  canPlay: boolean;
  blockReason?: string;
}

/**
 * Responsible Gaming Service
 * Coordinates limits, exclusions, and Gamstop
 */
@Injectable()
export class RgService {
  private readonly logger = new Logger(RgService.name);

  constructor(
    @InjectRepository(SelfExclusion)
    private readonly exclusionRepo: Repository<SelfExclusion>,
    private readonly limitsService: LimitsService,
    private readonly gamstopService: GamstopService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Get complete RG status for a player
   */
  async getPlayerStatus(
    tenantId: string,
    playerId: string,
  ): Promise<RgStatus> {
    // Get all active exclusions
    const exclusions = await this.getActiveExclusions(tenantId, playerId);

    const selfExclusion = exclusions.find(
      (e) => e.type === ExclusionType.SELF_EXCLUSION,
    );
    const coolingOff = exclusions.find(
      (e) => e.type === ExclusionType.COOLING_OFF,
    );
    const gamstop = exclusions.find(
      (e) => e.type === ExclusionType.GAMSTOP,
    );
    const permanent = exclusions.find(
      (e) => e.type === ExclusionType.PERMANENT,
    );

    // Get limits
    const limits = await this.limitsService.getPlayerLimits(tenantId, playerId);

    // Determine if player can play
    let canPlay = true;
    let blockReason: string | undefined;

    if (permanent) {
      canPlay = false;
      blockReason = 'Permanent self-exclusion active';
    } else if (selfExclusion) {
      canPlay = false;
      blockReason = `Self-exclusion active until ${selfExclusion.expiresAt?.toISOString() || 'indefinite'}`;
    } else if (coolingOff) {
      canPlay = false;
      blockReason = `Cooling-off period until ${coolingOff.expiresAt?.toISOString()}`;
    } else if (gamstop) {
      canPlay = false;
      blockReason = 'Gamstop exclusion active';
    }

    return {
      playerId,
      isExcluded: !!selfExclusion || !!permanent,
      isCoolingOff: !!coolingOff,
      isGamstopExcluded: !!gamstop,
      exclusionEndDate: selfExclusion?.expiresAt || permanent?.expiresAt,
      coolingOffEndDate: coolingOff?.expiresAt,
      limits,
      canPlay,
      blockReason,
    };
  }

  /**
   * Activate cooling-off period
   */
  async activateCoolingOff(
    tenantId: string,
    playerId: string,
    durationHours: number,
    reason?: string,
    jurisdiction?: string,
  ): Promise<SelfExclusion> {
    // Validate minimum cooling off period
    const config = getJurisdictionConfig(jurisdiction || 'DEFAULT');
    if (durationHours < config.responsibleGaming.coolingOffMinHours) {
      throw new BadRequestException(
        `Minimum cooling-off period is ${config.responsibleGaming.coolingOffMinHours} hours`,
      );
    }

    const startsAt = new Date();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + durationHours);

    // Check for existing active cooling off
    const existing = await this.exclusionRepo.findOne({
      where: {
        tenantId,
        playerId,
        type: ExclusionType.COOLING_OFF,
        status: ExclusionStatus.ACTIVE,
      },
    });

    if (existing && existing.expiresAt && existing.expiresAt > expiresAt) {
      throw new BadRequestException('Existing cooling-off period extends beyond requested period');
    }

    // Deactivate existing if present
    if (existing) {
      existing.status = ExclusionStatus.REVOKED;
      existing.endedAt = new Date();
      await this.exclusionRepo.save(existing);
    }

    const coolingOff = this.exclusionRepo.create({
      tenantId,
      playerId,
      type: ExclusionType.COOLING_OFF,
      status: ExclusionStatus.ACTIVE,
      reason: reason || 'Cooling-off requested by player',
      startsAt,
      expiresAt,
      durationDays: Math.ceil(durationHours / 24),
      initiatedBy: playerId,
      jurisdiction,
      excludedProducts: ['all'],
      auditTrail: [
        {
          action: 'COOLING_OFF_ACTIVATED',
          performedBy: playerId,
          timestamp: startsAt,
          notes: `Duration: ${durationHours} hours`,
        },
      ],
    });

    const saved = await this.exclusionRepo.save(coolingOff);

    await this.auditService.logRgEvent(
      tenantId,
      ComplianceAuditAction.COOLING_OFF_ACTIVATED,
      {
        playerId,
        targetId: saved.id,
        targetType: 'self_exclusion',
        description: `Cooling-off activated for ${durationHours} hours`,
        newState: { durationHours, expiresAt },
        metadata: { reason },
      },
    );

    return saved;
  }

  /**
   * Activate self-exclusion
   */
  async activateSelfExclusion(
    tenantId: string,
    playerId: string,
    durationDays: number,
    options?: {
      reason?: string;
      excludedProducts?: string[];
      jurisdiction?: string;
    },
  ): Promise<SelfExclusion> {
    const jurisdiction = options?.jurisdiction || 'DEFAULT';
    const config = getJurisdictionConfig(jurisdiction);

    // Validate minimum exclusion period
    if (durationDays < config.responsibleGaming.selfExclusionMinDays) {
      throw new BadRequestException(
        `Minimum self-exclusion period is ${config.responsibleGaming.selfExclusionMinDays} days`,
      );
    }

    // Check for existing self-exclusion
    const existing = await this.exclusionRepo.findOne({
      where: {
        tenantId,
        playerId,
        type: ExclusionType.SELF_EXCLUSION,
        status: ExclusionStatus.ACTIVE,
      },
    });

    if (existing) {
      throw new BadRequestException('Player already has an active self-exclusion');
    }

    const startsAt = new Date();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + durationDays);

    const exclusion = this.exclusionRepo.create({
      tenantId,
      playerId,
      type: ExclusionType.SELF_EXCLUSION,
      status: ExclusionStatus.ACTIVE,
      reason: options?.reason || 'Self-exclusion requested by player',
      startsAt,
      expiresAt,
      durationDays,
      initiatedBy: playerId,
      jurisdiction,
      excludedProducts: options?.excludedProducts || ['all'],
      auditTrail: [
        {
          action: 'SELF_EXCLUSION_ACTIVATED',
          performedBy: playerId,
          timestamp: startsAt,
          notes: `Duration: ${durationDays} days`,
        },
      ],
    });

    const saved = await this.exclusionRepo.save(exclusion);

    await this.auditService.logRgEvent(
      tenantId,
      ComplianceAuditAction.SELF_EXCLUSION_ACTIVATED,
      {
        playerId,
        targetId: saved.id,
        targetType: 'self_exclusion',
        description: `Self-exclusion activated for ${durationDays} days`,
        newState: { durationDays, expiresAt, excludedProducts: options?.excludedProducts },
        metadata: { reason: options?.reason },
      },
    );

    return saved;
  }

  /**
   * Record player acknowledgment of exclusion
   */
  async acknowledgeExclusion(
    exclusionId: string,
    playerId: string,
    ipAddress: string,
    userAgent: string,
  ): Promise<SelfExclusion> {
    const exclusion = await this.exclusionRepo.findOneOrFail({
      where: { id: exclusionId, playerId },
    });

    exclusion.playerAcknowledgment = {
      acknowledgedAt: new Date(),
      ipAddress,
      userAgent,
    };

    exclusion.auditTrail = [
      ...(exclusion.auditTrail || []),
      {
        action: 'EXCLUSION_ACKNOWLEDGED',
        performedBy: playerId,
        timestamp: new Date(),
        notes: `IP: ${ipAddress}`,
      },
    ];

    return this.exclusionRepo.save(exclusion);
  }

  /**
   * Check Gamstop status
   */
  async checkGamstop(
    tenantId: string,
    playerId: string,
    playerData: GamstopPlayerData,
  ) {
    return this.gamstopService.checkExclusion(tenantId, playerId, playerData);
  }

  /**
   * Check if player can play (not excluded)
   */
  async canPlay(
    tenantId: string,
    playerId: string,
  ): Promise<{ allowed: boolean; reason?: string }> {
    const status = await this.getPlayerStatus(tenantId, playerId);
    return {
      allowed: status.canPlay,
      reason: status.blockReason,
    };
  }

  /**
   * Get active exclusions for player
   */
  async getActiveExclusions(
    tenantId: string,
    playerId: string,
  ): Promise<SelfExclusion[]> {
    const exclusions = await this.exclusionRepo.find({
      where: {
        tenantId,
        playerId,
        status: ExclusionStatus.ACTIVE,
      },
    });

    // Filter out expired exclusions
    const now = new Date();
    const active = exclusions.filter((e) => {
      if (!e.expiresAt) return true; // No expiry = permanent
      return e.expiresAt > now;
    });

    // Update expired exclusions
    const expired = exclusions.filter((e) => e.expiresAt && e.expiresAt <= now);
    for (const exclusion of expired) {
      exclusion.status = ExclusionStatus.EXPIRED;
      exclusion.endedAt = exclusion.expiresAt;
      await this.exclusionRepo.save(exclusion);

      if (exclusion.type === ExclusionType.SELF_EXCLUSION) {
        await this.auditService.logRgEvent(
          tenantId,
          ComplianceAuditAction.SELF_EXCLUSION_ENDED,
          {
            playerId,
            targetId: exclusion.id,
            description: 'Self-exclusion period ended',
          },
        );
      }
    }

    return active;
  }

  /**
   * Get exclusion history for player
   */
  async getExclusionHistory(
    tenantId: string,
    playerId: string,
  ): Promise<SelfExclusion[]> {
    return this.exclusionRepo.find({
      where: { tenantId, playerId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Process expired exclusions (called by scheduler)
   */
  async processExpiredExclusions(): Promise<number> {
    const now = new Date();

    const expired = await this.exclusionRepo
      .createQueryBuilder('exclusion')
      .where('exclusion.status = :status', { status: ExclusionStatus.ACTIVE })
      .andWhere('exclusion.expiresAt <= :now', { now })
      .getMany();

    for (const exclusion of expired) {
      exclusion.status = ExclusionStatus.EXPIRED;
      exclusion.endedAt = exclusion.expiresAt;
      exclusion.auditTrail = [
        ...(exclusion.auditTrail || []),
        {
          action: 'EXCLUSION_EXPIRED',
          performedBy: 'system',
          timestamp: now,
        },
      ];

      await this.exclusionRepo.save(exclusion);

      if (exclusion.type === ExclusionType.SELF_EXCLUSION) {
        await this.auditService.logRgEvent(
          exclusion.tenantId,
          ComplianceAuditAction.SELF_EXCLUSION_ENDED,
          {
            playerId: exclusion.playerId,
            targetId: exclusion.id,
            description: 'Self-exclusion expired',
          },
        );
      }
    }

    return expired.length;
  }
}
