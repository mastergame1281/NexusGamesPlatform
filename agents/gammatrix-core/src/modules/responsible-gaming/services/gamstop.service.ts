import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { GamstopCheck } from '../entities/gamstop-check.entity';
import { Player } from '../../player/entities/player.entity';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '../../audit/entities/audit-log.entity';
import { GamstopMockProvider } from '../providers/gamstop-mock.provider';
import { GamstopApiProvider } from '../providers/gamstop-api.provider';
import { NationalRegistryProvider } from '../interfaces/national-registry.interface';
import {
  GamstopCheckReason,
  GamstopExclusionStatus,
  GamstopCheckResult,
} from '../types/gamstop.types';

/**
 * GAMSTOP Service
 * Orchestrates GAMSTOP registry checks for UK players
 *
 * Features:
 * - Tenant-configurable (UK tenants enable GAMSTOP)
 * - Check on registration, login, and deposit
 * - Complete audit trail for all checks
 * - Supports mock and real GAMSTOP providers
 *
 * GLI-19 §2.6 National Self-Exclusion Registry Integration
 */
@Injectable()
export class GamstopService {
  private readonly logger = new Logger(GamstopService.name);
  private readonly provider: NationalRegistryProvider;

  constructor(
    @InjectRepository(GamstopCheck)
    private readonly gamstopCheckRepo: Repository<GamstopCheck>,
    @InjectRepository(Player)
    private readonly playerRepo: Repository<Player>,
    private readonly auditService: AuditService,
    private readonly configService: ConfigService,
    private readonly gamstopMockProvider: GamstopMockProvider,
    private readonly gamstopApiProvider: GamstopApiProvider,
  ) {
    // Select provider based on configuration
    const useMock = this.configService.get<boolean>(
      'GAMSTOP_USE_MOCK',
      true,
    );
    this.provider = useMock
      ? this.gamstopMockProvider
      : this.gamstopApiProvider;

    this.logger.log(
      `GAMSTOP service initialized with ${useMock ? 'MOCK' : 'API'} provider`,
    );
  }

  /**
   * Check if GAMSTOP is enabled for a tenant
   */
  async isEnabledForTenant(tenantId: string): Promise<boolean> {
    const enabledTenants = this.configService
      .get<string>('GAMSTOP_ENABLED_TENANTS', '')
      .split(',')
      .filter(Boolean);

    if (enabledTenants.length === 0) {
      // If no specific tenants configured, enable for all
      return true;
    }

    return enabledTenants.includes(tenantId);
  }

  /**
   * Get GAMSTOP fail mode for a tenant
   * Returns 'closed' or 'open' - defaults to 'closed' for safety
   */
  private getFailModeForTenant(tenantId: string): 'closed' | 'open' {
    // Check for tenant-specific configuration first
    const tenantFailMode = this.configService.get<string>(
      `GAMSTOP_FAIL_MODE_${tenantId.toUpperCase()}`,
    );

    if (tenantFailMode === 'open' || tenantFailMode === 'closed') {
      return tenantFailMode;
    }

    // Fall back to global configuration
    const globalFailMode = this.configService.get<string>(
      'GAMSTOP_FAIL_MODE',
      'closed',
    );

    return globalFailMode === 'open' ? 'open' : 'closed';
  }

  /**
   * Check player against GAMSTOP registry
   */
  async checkPlayer(
    playerId: string,
    tenantId: string,
    reason: GamstopCheckReason,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<GamstopCheckResult> {
    this.logger.log(
      `Checking player ${playerId} against GAMSTOP registry (reason: ${reason})`,
    );

    // Check if GAMSTOP is enabled for this tenant
    const enabled = await this.isEnabledForTenant(tenantId);
    if (!enabled) {
      this.logger.log(
        `GAMSTOP not enabled for tenant ${tenantId}, skipping check`,
      );
      return {
        isExcluded: false,
        checkId: `skipped-${uuidv4()}`,
        status: GamstopExclusionStatus.NOT_EXCLUDED,
        checkedAt: new Date(),
      };
    }

    // Get player data
    const player = await this.playerRepo.findOne({
      where: { id: playerId, tenantId },
    });

    if (!player) {
      throw new Error(`Player ${playerId} not found`);
    }

    // Only check UK players
    if (player.country !== 'GB' && player.country !== 'UK') {
      this.logger.log(
        `Player ${playerId} is not from UK (${player.country}), skipping GAMSTOP check`,
      );
      return {
        isExcluded: false,
        checkId: `skipped-country-${uuidv4()}`,
        status: GamstopExclusionStatus.NOT_EXCLUDED,
        checkedAt: new Date(),
      };
    }

    // Prepare player data for registry check
    const playerData = {
      firstName: player.firstName,
      lastName: player.lastName,
      dateOfBirth: player.dateOfBirth,
      email: player.email,
      postcode: player.postalCode || '',
    };

    // Perform GAMSTOP check
    let checkResult: GamstopCheckResult;
    try {
      const registryResult = await this.provider.checkExclusion(playerData);

      checkResult = {
        isExcluded: registryResult.isExcluded,
        checkId: registryResult.checkId,
        status: registryResult.isExcluded
          ? GamstopExclusionStatus.EXCLUDED
          : GamstopExclusionStatus.NOT_EXCLUDED,
        exclusionEndDate: registryResult.exclusionEndDate,
        checkedAt: registryResult.checkedAt,
        matchConfidence: registryResult.matchConfidence,
        errorMessage: registryResult.errorMessage,
      };
    } catch (error) {
      this.logger.error(
        `GAMSTOP check failed for player ${playerId}`,
        error.stack,
      );

      // Get fail mode for this tenant
      const failMode = this.getFailModeForTenant(tenantId);

      // CRITICAL: Fail-closed by default for safety
      // When GAMSTOP API fails, block registration/deposit unless configured otherwise
      const isExcludedOnError = failMode === 'closed';

      this.logger.warn(
        `GAMSTOP API error - applying fail-${failMode} policy for tenant ${tenantId}: ` +
          `isExcluded=${isExcludedOnError} (reason: ${reason})`,
      );

      checkResult = {
        isExcluded: isExcludedOnError,
        checkId: `error-${uuidv4()}`,
        status: GamstopExclusionStatus.ERROR,
        checkedAt: new Date(),
        errorMessage: error.message,
      };
    }

    // Save check to database
    await this.saveCheck(
      playerId,
      tenantId,
      reason,
      checkResult,
      playerData,
      ipAddress,
      userAgent,
    );

    // Log to audit trail
    await this.auditService.log({
      tenantId,
      action: AuditAction.GAMSTOP_CHECK_PERFORMED,
      entityType: 'GamstopCheck',
      entityId: checkResult.checkId,
      playerId,
      metadata: {
        reason,
        isExcluded: checkResult.isExcluded,
        status: checkResult.status,
        matchConfidence: checkResult.matchConfidence,
        // Log fail mode policy for compliance review
        ...(checkResult.status === GamstopExclusionStatus.ERROR && {
          failMode: this.getFailModeForTenant(tenantId),
          failClosedApplied: checkResult.isExcluded,
          errorMessage: checkResult.errorMessage,
        }),
      },
      ipAddress,
      userAgent,
    });

    if (checkResult.isExcluded) {
      this.logger.warn(
        `Player ${playerId} is EXCLUDED from GAMSTOP until ${checkResult.exclusionEndDate}`,
      );
    }

    return checkResult;
  }

  /**
   * Get GAMSTOP check history for a player
   */
  async getPlayerCheckHistory(
    playerId: string,
    tenantId: string,
    limit = 10,
  ): Promise<GamstopCheck[]> {
    return this.gamstopCheckRepo.find({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  /**
   * Get latest GAMSTOP check for a player
   */
  async getLatestCheck(
    playerId: string,
    tenantId: string,
  ): Promise<GamstopCheck | null> {
    return this.gamstopCheckRepo.findOne({
      where: { playerId, tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Check GAMSTOP health
   */
  async healthCheck(): Promise<boolean> {
    try {
      return await this.provider.healthCheck();
    } catch (error) {
      this.logger.error('GAMSTOP health check failed', error.stack);
      return false;
    }
  }

  /**
   * Log GAMSTOP configuration change for compliance audit trail
   * Call this method when GAMSTOP settings are updated (e.g., fail mode, enabled tenants)
   */
  async logConfigurationChange(
    tenantId: string,
    configKey: string,
    oldValue: any,
    newValue: any,
    adminId?: string,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    this.logger.log(
      `GAMSTOP configuration changed for tenant ${tenantId}: ${configKey} = ${oldValue} -> ${newValue}`,
    );

    await this.auditService.log({
      tenantId,
      action: AuditAction.GAMSTOP_CONFIG_UPDATED,
      entityType: 'GamstopConfig',
      entityId: `${tenantId}-${configKey}`,
      adminId,
      oldValues: { [configKey]: oldValue },
      newValues: { [configKey]: newValue },
      metadata: {
        configKey,
        previousValue: oldValue,
        newValue,
        changedBy: adminId || 'SYSTEM',
      },
      ipAddress,
      userAgent,
    });
  }

  /**
   * Save GAMSTOP check to database
   */
  private async saveCheck(
    playerId: string,
    tenantId: string,
    reason: GamstopCheckReason,
    result: GamstopCheckResult,
    requestData: any,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<GamstopCheck> {
    const check = this.gamstopCheckRepo.create({
      checkId: result.checkId,
      playerId,
      tenantId,
      reason,
      status: result.status,
      isExcluded: result.isExcluded,
      exclusionEndDate: result.exclusionEndDate || null,
      matchConfidence: result.matchConfidence || null,
      requestData: {
        firstName: requestData.firstName,
        lastName: requestData.lastName,
        dateOfBirth: requestData.dateOfBirth.toISOString().split('T')[0],
        postcode: requestData.postcode,
        email: requestData.email,
      },
      responseData: result,
      errorMessage: result.errorMessage || null,
      ipAddress,
      userAgent,
    });

    return this.gamstopCheckRepo.save(check);
  }
}
