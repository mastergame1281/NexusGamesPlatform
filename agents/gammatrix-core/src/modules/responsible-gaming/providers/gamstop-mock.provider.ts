import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  NationalRegistryProvider,
  PlayerRegistryData,
  RegistryCheckResult,
  ExclusionReportData,
  RegistryReportResult,
} from '../interfaces/national-registry.interface';

/**
 * GAMSTOP Mock Provider
 * For testing and development purposes
 *
 * Simulates GAMSTOP API behavior without making real API calls
 */
@Injectable()
export class GamstopMockProvider implements NationalRegistryProvider {
  private readonly logger = new Logger(GamstopMockProvider.name);
  readonly name = 'GAMSTOP';
  readonly country = 'GB';

  // Mock excluded players (for testing)
  private readonly mockExcludedPlayers = new Set([
    'john.doe@test.com',
    'excluded.player@test.com',
    'test.excluded@gamstop.com',
  ]);

  async checkExclusion(
    playerData: PlayerRegistryData,
  ): Promise<RegistryCheckResult> {
    this.logger.log(
      `[MOCK] Checking GAMSTOP exclusion for ${playerData.email}`,
    );

    // Simulate API delay
    await this.delay(100);

    const isExcluded = this.mockExcludedPlayers.has(
      playerData.email.toLowerCase(),
    );

    const result: RegistryCheckResult = {
      registry: this.name,
      isExcluded,
      checkedAt: new Date(),
      checkId: `mock-${uuidv4()}`,
      matchConfidence: isExcluded ? 100 : 0,
    };

    if (isExcluded) {
      // Mock exclusion until 1 year from now
      result.exclusionEndDate = new Date(
        Date.now() + 365 * 24 * 60 * 60 * 1000,
      );
      this.logger.warn(
        `[MOCK] Player ${playerData.email} is EXCLUDED from GAMSTOP until ${result.exclusionEndDate}`,
      );
    } else {
      this.logger.log(
        `[MOCK] Player ${playerData.email} is NOT excluded from GAMSTOP`,
      );
    }

    return result;
  }

  async reportExclusion(
    playerData: PlayerRegistryData,
    exclusionData: ExclusionReportData,
  ): Promise<RegistryReportResult> {
    this.logger.log(
      `[MOCK] Reporting self-exclusion to GAMSTOP for ${playerData.email}`,
    );

    // Simulate API delay
    await this.delay(150);

    // Add to mock excluded list
    this.mockExcludedPlayers.add(playerData.email.toLowerCase());

    return {
      success: true,
      reportId: `mock-report-${uuidv4()}`,
      reportedAt: new Date(),
    };
  }

  async healthCheck(): Promise<boolean> {
    this.logger.log('[MOCK] GAMSTOP health check');
    // Mock provider is always healthy
    return true;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Test helper: Add email to mock exclusion list
   */
  addMockExcludedPlayer(email: string): void {
    this.mockExcludedPlayers.add(email.toLowerCase());
    this.logger.log(`[MOCK] Added ${email} to exclusion list`);
  }

  /**
   * Test helper: Remove email from mock exclusion list
   */
  removeMockExcludedPlayer(email: string): void {
    this.mockExcludedPlayers.delete(email.toLowerCase());
    this.logger.log(`[MOCK] Removed ${email} from exclusion list`);
  }

  /**
   * Test helper: Clear all mock exclusions
   */
  clearMockExclusions(): void {
    this.mockExcludedPlayers.clear();
    this.logger.log('[MOCK] Cleared all mock exclusions');
  }
}
