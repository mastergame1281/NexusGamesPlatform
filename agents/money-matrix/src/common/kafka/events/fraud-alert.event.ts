/**
 * Event emitted when a high-risk transaction is detected
 * Topic: fraud.alerts.high_risk
 *
 * Consumed by:
 * - Compliance Engine: Review queue
 * - Analytics: Fraud metrics
 * - Support Systems: Alert generation
 */
export interface FraudAlertEvent {
  eventId: string;
  eventType: 'fraud.alerts.high_risk';
  timestamp: string;

  payload: {
    /** Money Matrix transaction ID */
    transactionId: string;

    /** Player ID */
    playerId: string;

    /** Tenant ID */
    tenantId: string;

    /** Alert severity level */
    severity: FraudSeverity;

    /** Calculated fraud score (0-100) */
    fraudScore: number;

    /** Transaction type */
    transactionType: string;

    /** Transaction amount */
    amount: string;

    /** Currency */
    currency: string;

    /** Individual check results */
    checkResults: FraudCheckResult[];

    /** Flags triggered */
    triggeredFlags: string[];

    /** Whether transaction was auto-declined */
    autoDeclined: boolean;

    /** Whether manual review is required */
    requiresReview: boolean;

    /** User context */
    userContext: {
      /** User's IP address */
      ipAddress?: string;
      /** Device fingerprint */
      deviceFingerprint?: string;
      /** User agent string */
      userAgent?: string;
      /** Geolocation country */
      country?: string;
      /** Account age in days */
      accountAgeDays?: number;
      /** Total transactions count */
      totalTransactions?: number;
      /** Previous fraud flags */
      previousFraudFlags?: number;
    };

    /** Additional metadata */
    metadata: Record<string, any>;
  };
}

export type FraudSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface FraudCheckResult {
  /** Check name */
  checkName: string;
  /** Whether check passed */
  passed: boolean;
  /** Score contribution (0-100) */
  score: number;
  /** Weight in final calculation */
  weight: number;
  /** Details about the check */
  details: Record<string, any>;
}

/**
 * Determine severity based on fraud score
 */
export function determineSeverity(fraudScore: number): FraudSeverity {
  if (fraudScore >= 90) return 'CRITICAL';
  if (fraudScore >= 75) return 'HIGH';
  if (fraudScore >= 50) return 'MEDIUM';
  return 'LOW';
}

/**
 * Factory function to create a fraud alert event payload
 */
export function createFraudAlertEventPayload(
  transaction: any,
  tenantId: string,
  fraudCheckResult: {
    score: number;
    checks: Record<string, { passed: boolean; score: number; details: any }>;
    flags: string[];
    requiresReview: boolean;
  },
  autoDeclined: boolean,
  userContext?: FraudAlertEvent['payload']['userContext'],
  additionalMetadata?: Record<string, any>,
): FraudAlertEvent['payload'] {
  const checkResults: FraudCheckResult[] = Object.entries(fraudCheckResult.checks).map(
    ([name, result]) => ({
      checkName: name,
      passed: result.passed,
      score: result.score,
      weight: getCheckWeight(name),
      details: result.details,
    }),
  );

  return {
    transactionId: transaction.id,
    playerId: transaction.userId,
    tenantId,
    severity: determineSeverity(fraudCheckResult.score),
    fraudScore: fraudCheckResult.score,
    transactionType: transaction.type,
    amount: transaction.amount,
    currency: transaction.currency,
    checkResults,
    triggeredFlags: fraudCheckResult.flags,
    autoDeclined,
    requiresReview: fraudCheckResult.requiresReview,
    userContext: userContext || {
      ipAddress: transaction.userIp,
      deviceFingerprint: transaction.deviceFingerprint,
      userAgent: transaction.userAgent,
    },
    metadata: additionalMetadata || {},
  };
}

/**
 * Get weight for each fraud check type
 */
function getCheckWeight(checkName: string): number {
  const weights: Record<string, number> = {
    velocityCheck: 0.25,
    deviceFingerprint: 0.15,
    ipAnalysis: 0.20,
    behavioralAnalysis: 0.20,
    blacklistCheck: 0.10,
    amountAnalysis: 0.10,
  };

  return weights[checkName] || 0.1;
}
