/**
 * AML Transaction Monitoring Interfaces
 * Compliance: 5AMLD/6AMLD
 */

export interface AMLMonitoringService {
  /**
   * Analyze transaction for suspicious activity
   * Call BEFORE processing transaction
   */
  analyzeTransaction(transaction: TransactionForAnalysis): Promise<AMLAnalysisResult>;

  /**
   * Get player risk score
   */
  getPlayerRiskScore(playerId: string, tenantId: string): Promise<PlayerRiskScore>;

  /**
   * Flag transaction for manual review
   */
  flagForReview(transactionId: string, reason: string, tenantId: string): Promise<void>;

  /**
   * Generate Suspicious Activity Report (SAR)
   */
  generateSAR(playerId: string, tenantId: string, reason: string): Promise<SARReport>;

  /**
   * Get transaction velocity for player
   */
  getVelocityMetrics(playerId: string, tenantId: string): Promise<VelocityMetrics>;
}

export interface TransactionForAnalysis {
  transactionId: string;
  playerId: string;
  tenantId: string;
  type: 'deposit' | 'withdrawal' | 'bet' | 'win' | 'p2p_transfer';
  amount: number;
  currency: string;
  paymentMethod: string;
  ipAddress: string;
  deviceFingerprint?: string;
  countryCode?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

export interface AMLAnalysisResult {
  transactionId: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  flags: AMLFlag[];
  action: 'allow' | 'review' | 'block';
  requiresEDD: boolean;
  requiresSAR: boolean;
  riskScore: number; // 0-100
}

export interface AMLFlag {
  code: string;
  name: string;
  description: string;
  severity: 'info' | 'warning' | 'alert' | 'critical';
  metadata?: Record<string, any>;
}

export interface PlayerRiskScore {
  playerId: string;
  tenantId: string;
  overallScore: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  factors: RiskFactor[];
  lastUpdated: Date;
}

export interface RiskFactor {
  name: string;
  weight: number;
  score: number;
  description: string;
}

export interface VelocityMetrics {
  playerId: string;
  tenantId: string;
  periods: {
    hourly: VelocityPeriod;
    daily: VelocityPeriod;
    weekly: VelocityPeriod;
    monthly: VelocityPeriod;
  };
  anomalies: string[];
  isAnomalous: boolean;
}

export interface VelocityPeriod {
  depositCount: number;
  depositAmount: number;
  withdrawalCount: number;
  withdrawalAmount: number;
  threshold?: number;
  breached?: boolean;
}

export interface SARReport {
  reportId: string;
  playerId: string;
  tenantId: string;
  generatedAt: Date;
  submittedAt?: Date;
  status: 'draft' | 'submitted' | 'acknowledged';
  content: {
    playerInfo: {
      playerId: string;
      email?: string;
      kycLevel?: number;
      registrationDate?: Date;
    };
    suspiciousActivity: string;
    transactions: Array<{
      transactionId: string;
      type: string;
      amount: number;
      currency: string;
      timestamp: Date;
    }>;
    alertsTriggered: AMLFlag[];
    supportingDocuments: string[];
  };
}

// AML Rule Definitions
export const AML_RULES = {
  LARGE_TRANSACTION: {
    code: 'AML001',
    name: 'Large Transaction',
    threshold: 10000, // EUR equivalent
    description: 'Transaction exceeds reporting threshold',
  },
  VELOCITY_BREACH: {
    code: 'AML002',
    name: 'Velocity Breach',
    description: 'Unusual transaction frequency detected',
  },
  STRUCTURED_DEPOSITS: {
    code: 'AML003',
    name: 'Structured Deposits',
    description: 'Multiple deposits just below threshold (smurfing)',
  },
  RAPID_WITHDRAWAL: {
    code: 'AML004',
    name: 'Rapid Withdrawal',
    description: 'Withdrawal shortly after deposit with minimal play',
  },
  GEO_ANOMALY: {
    code: 'AML005',
    name: 'Geographic Anomaly',
    description: 'Transaction from unusual location',
  },
  PAYMENT_METHOD_MISMATCH: {
    code: 'AML006',
    name: 'Payment Method Mismatch',
    description: 'Withdrawal to different method than deposit',
  },
};

// Velocity Thresholds
export const VELOCITY_THRESHOLDS = {
  HOURLY: {
    DEPOSIT_COUNT: 5,
    DEPOSIT_AMOUNT: 5000, // EUR
    WITHDRAWAL_COUNT: 3,
  },
  DAILY: {
    DEPOSIT_COUNT: 10,
    DEPOSIT_AMOUNT: 15000, // EUR
    WITHDRAWAL_COUNT: 5,
  },
  WEEKLY: {
    DEPOSIT_COUNT: 30,
    DEPOSIT_AMOUNT: 50000, // EUR
    WITHDRAWAL_COUNT: 15,
  },
  MONTHLY: {
    DEPOSIT_COUNT: 100,
    DEPOSIT_AMOUNT: 200000, // EUR
    WITHDRAWAL_COUNT: 50,
  },
};

// Smurfing Detection Configuration
export const SMURFING_CONFIG = {
  THRESHOLD_PERCENTAGE: 0.9, // 90% of large transaction threshold
  TIME_WINDOW_HOURS: 24,
  MIN_TRANSACTION_COUNT: 3,
};

// Rapid Withdrawal Detection
export const RAPID_WITHDRAWAL_CONFIG = {
  MAX_TIME_HOURS: 24,
  MIN_PLAY_AMOUNT: 100, // Minimum expected play amount
};
