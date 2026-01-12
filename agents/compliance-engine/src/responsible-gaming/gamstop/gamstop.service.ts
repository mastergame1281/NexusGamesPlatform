import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { SelfExclusion, ExclusionType, ExclusionStatus } from '../entities/self-exclusion.entity';
import { AuditService } from '../../audit/audit.service';
import { ComplianceAuditAction } from '../../audit/entities/audit-log.entity';

export interface GamstopCheckResult {
  isExcluded: boolean;
  exclusionEndDate?: Date;
  checkTimestamp: Date;
  referenceId: string;
  rawResponse?: Record<string, any>;
}

export interface GamstopPlayerData {
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  postcode: string;
  email: string;
  buildingNumber?: string;
  mobileNumber?: string;
}

/**
 * Gamstop Integration Service
 * UK LCCP 3.5.3 - National Online Self-Exclusion Scheme
 *
 * CRITICAL: This service must FAIL CLOSED
 * If Gamstop check fails, player must be blocked until verified clear
 */
@Injectable()
export class GamstopService {
  private readonly logger = new Logger(GamstopService.name);
  private readonly enabled: boolean;
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly operatorId: string;
  private readonly recheckIntervalHours: number;

  constructor(
    @InjectRepository(SelfExclusion)
    private readonly exclusionRepo: Repository<SelfExclusion>,
    private readonly configService: ConfigService,
    private readonly httpService: HttpService,
    private readonly auditService: AuditService,
  ) {
    this.enabled = this.configService.get('compliance.gamstop.enabled', false);
    this.apiUrl = this.configService.get('compliance.gamstop.apiUrl', '');
    this.apiKey = this.configService.get('compliance.gamstop.apiKey', '');
    this.operatorId = this.configService.get('compliance.gamstop.operatorId', '');
    this.recheckIntervalHours = this.configService.get('compliance.gamstop.recheckIntervalHours', 24);
  }

  /**
   * Check if a player is excluded on Gamstop
   * UK LCCP 3.5.3 Requirement
   */
  async checkExclusion(
    tenantId: string,
    playerId: string,
    playerData: GamstopPlayerData,
  ): Promise<GamstopCheckResult> {
    this.logger.log(`Gamstop check for player ${playerId}`);

    // Check if we have a recent check cached
    const existingExclusion = await this.getActiveExclusion(tenantId, playerId);
    if (existingExclusion?.gamstopCheckedAt) {
      const hoursSinceCheck =
        (Date.now() - existingExclusion.gamstopCheckedAt.getTime()) / (1000 * 60 * 60);

      if (hoursSinceCheck < this.recheckIntervalHours) {
        this.logger.debug(`Using cached Gamstop result for player ${playerId}`);
        return {
          isExcluded: true,
          exclusionEndDate: existingExclusion.expiresAt || undefined,
          checkTimestamp: existingExclusion.gamstopCheckedAt,
          referenceId: existingExclusion.gamstopReferenceId || 'cached',
        };
      }
    }

    let result: GamstopCheckResult;

    try {
      if (this.enabled && this.apiUrl && this.apiKey) {
        result = await this.callGamstopApi(playerData);
      } else {
        // Mock for development
        result = await this.mockGamstopCheck(playerData);
      }

      // Handle exclusion result
      if (result.isExcluded) {
        await this.recordGamstopExclusion(
          tenantId,
          playerId,
          result,
        );
      } else {
        // Clear any existing Gamstop exclusion if player is now clear
        await this.clearGamstopExclusion(tenantId, playerId);
      }

      // Audit log
      await this.auditService.log({
        tenantId,
        action: result.isExcluded
          ? ComplianceAuditAction.GAMSTOP_EXCLUSION_FOUND
          : ComplianceAuditAction.GAMSTOP_CHECK_PERFORMED,
        playerId,
        description: result.isExcluded
          ? 'Player found on Gamstop'
          : 'Gamstop check clear',
        metadata: {
          referenceId: result.referenceId,
          isExcluded: result.isExcluded,
          exclusionEndDate: result.exclusionEndDate?.toISOString(),
        },
      });

      return result;
    } catch (error) {
      this.logger.error(`Gamstop check failed: ${error.message}`, error.stack);

      // CRITICAL: FAIL CLOSED
      // If we can't verify, assume excluded for safety
      const failClosedResult: GamstopCheckResult = {
        isExcluded: true,
        checkTimestamp: new Date(),
        referenceId: `FAIL-CLOSED-${Date.now()}`,
        rawResponse: { error: error.message, failedClosed: true },
      };

      // Log the failure
      await this.auditService.log({
        tenantId,
        action: ComplianceAuditAction.GAMSTOP_CHECK_PERFORMED,
        playerId,
        success: false,
        errorMessage: error.message,
        description: 'Gamstop check failed - FAIL CLOSED applied',
        metadata: { failedClosed: true },
      });

      return failClosedResult;
    }
  }

  /**
   * Get active Gamstop exclusion for player
   */
  async getActiveExclusion(
    tenantId: string,
    playerId: string,
  ): Promise<SelfExclusion | null> {
    return this.exclusionRepo.findOne({
      where: {
        tenantId,
        playerId,
        type: ExclusionType.GAMSTOP,
        status: ExclusionStatus.ACTIVE,
      },
    });
  }

  /**
   * Check if player is currently blocked by Gamstop
   */
  async isBlocked(tenantId: string, playerId: string): Promise<boolean> {
    const exclusion = await this.getActiveExclusion(tenantId, playerId);
    if (!exclusion) return false;

    // Check if expired
    if (exclusion.expiresAt && new Date() > exclusion.expiresAt) {
      return false;
    }

    return true;
  }

  /**
   * Call Gamstop API
   */
  private async callGamstopApi(
    playerData: GamstopPlayerData,
  ): Promise<GamstopCheckResult> {
    try {
      const response = await firstValueFrom(
        this.httpService.post(
          `${this.apiUrl}/check`,
          {
            operatorId: this.operatorId,
            firstName: playerData.firstName,
            lastName: playerData.lastName,
            dateOfBirth: playerData.dateOfBirth.toISOString().split('T')[0],
            postcode: playerData.postcode,
            email: playerData.email,
            buildingNumber: playerData.buildingNumber,
            mobileNumber: playerData.mobileNumber,
          },
          {
            headers: {
              Authorization: `Bearer ${this.apiKey}`,
              'Content-Type': 'application/json',
            },
            timeout: 30000, // 30 second timeout
          },
        ),
      );

      const data = response.data;

      return {
        isExcluded: data.excluded === true,
        exclusionEndDate: data.exclusionEndDate
          ? new Date(data.exclusionEndDate)
          : undefined,
        checkTimestamp: new Date(),
        referenceId: data.referenceId || `GAMSTOP-${Date.now()}`,
        rawResponse: data,
      };
    } catch (error) {
      this.logger.error(`Gamstop API call failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Mock Gamstop check for development/testing
   */
  private async mockGamstopCheck(
    playerData: GamstopPlayerData,
  ): Promise<GamstopCheckResult> {
    // Simulate API delay
    await new Promise((resolve) => setTimeout(resolve, 200));

    // Test names that trigger exclusion
    const excludedTestNames = ['gamstop excluded', 'test gamstop', 'excluded test'];
    const fullName = `${playerData.firstName} ${playerData.lastName}`.toLowerCase();

    const isExcluded = excludedTestNames.some((name) =>
      fullName.includes(name),
    );

    return {
      isExcluded,
      exclusionEndDate: isExcluded
        ? new Date(Date.now() + 180 * 24 * 60 * 60 * 1000) // 180 days
        : undefined,
      checkTimestamp: new Date(),
      referenceId: `MOCK-GAMSTOP-${Date.now()}`,
      rawResponse: { mock: true, isExcluded },
    };
  }

  /**
   * Record Gamstop exclusion in database
   */
  private async recordGamstopExclusion(
    tenantId: string,
    playerId: string,
    result: GamstopCheckResult,
  ): Promise<SelfExclusion> {
    // Check for existing
    let exclusion = await this.getActiveExclusion(tenantId, playerId);

    if (exclusion) {
      // Update existing
      exclusion.gamstopCheckedAt = result.checkTimestamp;
      exclusion.gamstopReferenceId = result.referenceId;
      exclusion.expiresAt = result.exclusionEndDate || null;
      exclusion.metadata = { ...exclusion.metadata, lastCheck: result.rawResponse };
    } else {
      // Create new
      exclusion = this.exclusionRepo.create({
        tenantId,
        playerId,
        type: ExclusionType.GAMSTOP,
        status: ExclusionStatus.ACTIVE,
        reason: 'Gamstop exclusion detected',
        startsAt: new Date(),
        expiresAt: result.exclusionEndDate,
        gamstopReferenceId: result.referenceId,
        gamstopCheckedAt: result.checkTimestamp,
        initiatedBy: 'gamstop',
        excludedProducts: ['all'],
        auditTrail: [
          {
            action: 'GAMSTOP_EXCLUSION_DETECTED',
            performedBy: 'system',
            timestamp: new Date(),
            notes: `Reference: ${result.referenceId}`,
          },
        ],
        metadata: { rawResponse: result.rawResponse },
      });
    }

    return this.exclusionRepo.save(exclusion);
  }

  /**
   * Clear Gamstop exclusion when player is verified clear
   */
  private async clearGamstopExclusion(
    tenantId: string,
    playerId: string,
  ): Promise<void> {
    const exclusion = await this.getActiveExclusion(tenantId, playerId);
    if (!exclusion) return;

    exclusion.status = ExclusionStatus.EXPIRED;
    exclusion.endedAt = new Date();
    exclusion.auditTrail = [
      ...(exclusion.auditTrail || []),
      {
        action: 'GAMSTOP_EXCLUSION_CLEARED',
        performedBy: 'system',
        timestamp: new Date(),
        notes: 'Player no longer found on Gamstop',
      },
    ];

    await this.exclusionRepo.save(exclusion);
  }

  /**
   * Check if Gamstop verification is required for jurisdiction
   */
  isRequired(jurisdiction: string): boolean {
    return jurisdiction === 'UK' || jurisdiction === 'GB';
  }
}
