export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchType?: 'ip' | 'device' | 'payment_method' | 'email_pattern';
  linkedAccounts?: string[];
  riskScore: number;
  details?: Record<string, any>;
}

export interface ValidationResult {
  isValid: boolean;
  reason?: string;
  riskScore?: number;
  violationType?: 'MAX_BET' | 'GAME_RESTRICTED' | 'BONUS_STACKING' | 'SUSPENDED';
}

export interface AbusePattern {
  type: 'LOW_WAGERING' | 'MAX_BET_VIOLATION' | 'GAME_ABUSE' | 'RAPID_CLAIMING' | 'MULTI_ACCOUNT';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  evidence: Record<string, any>;
  detectedAt: Date;
}

export interface AbuseDetectionResult {
  isAbusive: boolean;
  patterns: AbusePattern[];
  riskScore: number;
  recommendation: 'allow' | 'review' | 'block';
  metadata?: Record<string, any>;
}

export interface AbusePreventionRules {
  MAX_BET_ENFORCEMENT: {
    enabled: boolean;
    blockExceedingBets: boolean;
  };
  BONUS_STACKING: {
    enabled: boolean;
    maxActiveBonus: number;
  };
  GAME_ELIGIBILITY: {
    enabled: boolean;
    blockExcludedGames: boolean;
  };
  DUPLICATE_DETECTION: {
    checkIP: boolean;
    checkDevice: boolean;
    checkPaymentMethod: boolean;
  };
  LOW_WAGERING_DETECTION: {
    minWageringRatio: number;
  };
}

export const ABUSE_PREVENTION_RULES: AbusePreventionRules = {
  MAX_BET_ENFORCEMENT: {
    enabled: true,
    blockExceedingBets: true,
  },
  BONUS_STACKING: {
    enabled: process.env.DISABLE_BONUS_STACKING_CHECK !== 'true',
    maxActiveBonus: parseInt(process.env.MAX_ACTIVE_BONUSES_PER_PLAYER || '5', 10),
  },
  GAME_ELIGIBILITY: {
    enabled: true,
    blockExcludedGames: true,
  },
  DUPLICATE_DETECTION: {
    checkIP: true,
    checkDevice: true,
    checkPaymentMethod: true,
  },
  LOW_WAGERING_DETECTION: {
    minWageringRatio: 0.5,
  },
};

export enum AbuseFlagStatus {
  PENDING = 'PENDING',
  UNDER_REVIEW = 'UNDER_REVIEW',
  RESOLVED = 'RESOLVED',
  CONFIRMED = 'CONFIRMED',
  FALSE_POSITIVE = 'FALSE_POSITIVE',
}

export enum AbuseFlagSeverity {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  CRITICAL = 'CRITICAL',
}

export enum AbuseEventType {
  MAX_BET_VIOLATION = 'MAX_BET_VIOLATION',
  BONUS_STACKING_BLOCKED = 'BONUS_STACKING_BLOCKED',
  DUPLICATE_ACCOUNT_DETECTED = 'DUPLICATE_ACCOUNT_DETECTED',
  ABUSE_PATTERN_DETECTED = 'ABUSE_PATTERN_DETECTED',
  PLAYER_FLAGGED_FOR_REVIEW = 'PLAYER_FLAGGED_FOR_REVIEW',
  GAME_RESTRICTION_VIOLATION = 'GAME_RESTRICTION_VIOLATION',
  LOW_WAGERING_DETECTED = 'LOW_WAGERING_DETECTED',
}
