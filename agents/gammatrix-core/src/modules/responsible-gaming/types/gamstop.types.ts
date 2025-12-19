/**
 * GAMSTOP Integration Types
 * UK National Self-Exclusion Scheme
 *
 * GLI-19 §2.6 Compliance
 */

export enum GamstopExclusionStatus {
  NOT_EXCLUDED = 'NOT_EXCLUDED',
  EXCLUDED = 'EXCLUDED',
  ERROR = 'ERROR',
}

export enum GamstopCheckReason {
  REGISTRATION = 'REGISTRATION',
  LOGIN = 'LOGIN',
  DEPOSIT = 'DEPOSIT',
  MANUAL_CHECK = 'MANUAL_CHECK',
  PERIODIC_VERIFICATION = 'PERIODIC_VERIFICATION',
}

export interface GamstopCheckRequest {
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  postcode: string;
  email?: string;
}

export interface GamstopCheckResult {
  isExcluded: boolean;
  checkId: string;
  status: GamstopExclusionStatus;
  exclusionEndDate?: Date | null;
  checkedAt: Date;
  matchConfidence?: number; // 0-100
  errorMessage?: string;
}

export interface GamstopReportRequest {
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  postcode: string;
  email: string;
  exclusionDuration: GamstopExclusionDuration;
}

export enum GamstopExclusionDuration {
  SIX_MONTHS = '6_MONTHS',
  ONE_YEAR = '1_YEAR',
  FIVE_YEARS = '5_YEARS',
}

export interface GamstopReportResult {
  success: boolean;
  reportId?: string;
  reportedAt?: Date;
  errorMessage?: string;
}

export interface GamstopConfig {
  enabled: boolean;
  apiUrl: string;
  apiKey: string;
  timeout: number; // milliseconds
  useMockProvider: boolean;
}

export interface GamstopAuditData {
  checkId: string;
  playerId: string;
  tenantId: string;
  reason: GamstopCheckReason;
  isExcluded: boolean;
  matchConfidence?: number;
  requestData: Partial<GamstopCheckRequest>;
  responseData: GamstopCheckResult;
  ipAddress?: string;
  userAgent?: string;
}
