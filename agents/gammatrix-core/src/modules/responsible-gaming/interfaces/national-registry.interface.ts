/**
 * National Registry Provider Interface
 * Abstract interface for national self-exclusion registry integrations
 *
 * Supported registries:
 * - GAMSTOP (UK)
 * - ROFUS (Denmark)
 * - CRUKS (Netherlands)
 * - Spelpaus (Sweden)
 * - EPIS (Belgium)
 *
 * GLI-19 §2.6 Self-Exclusion Requirements
 */

export interface NationalRegistryProvider {
  /**
   * Registry name (e.g., 'GAMSTOP', 'ROFUS')
   */
  readonly name: string;

  /**
   * Country code (ISO 3166-1 alpha-2)
   */
  readonly country: string;

  /**
   * Check if player is on the exclusion registry
   */
  checkExclusion(playerData: PlayerRegistryData): Promise<RegistryCheckResult>;

  /**
   * Report new self-exclusion to registry
   * Required for some jurisdictions
   */
  reportExclusion?(
    playerData: PlayerRegistryData,
    exclusionData: ExclusionReportData,
  ): Promise<RegistryReportResult>;

  /**
   * Health check for the registry API
   */
  healthCheck(): Promise<boolean>;
}

export interface PlayerRegistryData {
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  email: string;
  postcode?: string;
  nationalId?: string;
  address?: string;
}

export interface RegistryCheckResult {
  registry: string;
  isExcluded: boolean;
  exclusionEndDate?: Date | null;
  checkedAt: Date;
  checkId: string;
  matchConfidence?: number;
  errorMessage?: string;
}

export interface ExclusionReportData {
  duration: string;
  reason?: string;
  startDate: Date;
  endDate?: Date | null;
}

export interface RegistryReportResult {
  success: boolean;
  reportId?: string;
  reportedAt?: Date;
  errorMessage?: string;
}
