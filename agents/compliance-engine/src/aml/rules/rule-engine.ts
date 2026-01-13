import { Injectable, Logger } from '@nestjs/common';
import { VelocityRules } from './velocity.rules';
import { PatternRules } from './pattern.rules';
import { ThresholdRules } from './threshold.rules';

/**
 * Context for AML rule evaluation
 */
export interface TransactionContext {
  playerId: string;
  tenantId: string;
  jurisdiction: string;
  transaction: {
    id: string;
    type: 'deposit' | 'withdrawal';
    amount: number;
    currency: string;
    method: string;
    timestamp: Date;
  };
  player: {
    kycStatus: string;
    accountAge: number; // days
    totalDeposits: number;
    totalWithdrawals: number;
    riskScore: number;
    country?: string;
    isVIP?: boolean;
    pepStatus?: string;
  };
  history: {
    last24h: number;
    last7d: number;
    last30d: number;
    transactionCount24h?: number;
    transactionCount7d?: number;
    averageTransaction?: number;
    largestTransaction?: number;
    uniquePaymentMethods?: number;
  };
}

/**
 * Result of a rule evaluation
 */
export interface RuleResult {
  ruleId: string;
  ruleName: string;
  triggered: boolean;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  score: number;
  reason: string;
  details: Record<string, any>;
}

/**
 * Rule interface that all AML rules must implement
 */
export interface AmlRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  evaluate(ctx: TransactionContext): Promise<RuleResult>;
}

/**
 * AML Rule Engine
 * Evaluates transactions against configurable AML rules
 * Compliant with EU AMLD, UKGC, MGA requirements
 */
@Injectable()
export class AmlRuleEngine {
  private readonly logger = new Logger(AmlRuleEngine.name);

  constructor(
    private readonly velocityRules: VelocityRules,
    private readonly patternRules: PatternRules,
    private readonly thresholdRules: ThresholdRules,
  ) {}

  /**
   * Evaluate a transaction against all AML rules
   */
  async evaluate(ctx: TransactionContext): Promise<RuleResult[]> {
    this.logger.debug(
      `Evaluating AML rules for player ${ctx.playerId}, transaction ${ctx.transaction.id}`,
    );

    try {
      // Run all rule categories in parallel
      const [velocityResults, patternResults, thresholdResults] = await Promise.all([
        this.velocityRules.evaluate(ctx),
        this.patternRules.evaluate(ctx),
        this.thresholdRules.evaluate(ctx),
      ]);

      const allResults = [...velocityResults, ...patternResults, ...thresholdResults];

      // Log triggered rules
      const triggeredRules = allResults.filter((r) => r.triggered);
      if (triggeredRules.length > 0) {
        this.logger.warn(
          `AML rules triggered for player ${ctx.playerId}: ${triggeredRules.map((r) => r.ruleId).join(', ')}`,
        );
      }

      return allResults;
    } catch (error) {
      this.logger.error(`Error evaluating AML rules: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Calculate overall risk score from rule results
   */
  calculateRiskScore(results: RuleResult[]): number {
    const triggered = results.filter((r) => r.triggered);

    if (triggered.length === 0) {
      return 0;
    }

    // Sum scores with severity multipliers
    const severityMultiplier: Record<string, number> = {
      LOW: 1,
      MEDIUM: 1.5,
      HIGH: 2,
      CRITICAL: 3,
    };

    const totalScore = triggered.reduce((sum, r) => {
      const multiplier = severityMultiplier[r.severity] || 1;
      return sum + r.score * multiplier;
    }, 0);

    // Cap at 100
    return Math.min(Math.round(totalScore), 100);
  }

  /**
   * Determine if alert should be created based on results
   */
  shouldCreateAlert(results: RuleResult[]): boolean {
    const triggered = results.filter((r) => r.triggered);

    // Create alert if any CRITICAL or HIGH rule triggered
    if (triggered.some((r) => r.severity === 'CRITICAL' || r.severity === 'HIGH')) {
      return true;
    }

    // Create alert if multiple MEDIUM rules triggered
    if (triggered.filter((r) => r.severity === 'MEDIUM').length >= 2) {
      return true;
    }

    // Create alert if overall score exceeds threshold
    const score = this.calculateRiskScore(results);
    return score >= 50;
  }

  /**
   * Get the highest severity from results
   */
  getHighestSeverity(results: RuleResult[]): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    const triggered = results.filter((r) => r.triggered);

    if (triggered.some((r) => r.severity === 'CRITICAL')) return 'CRITICAL';
    if (triggered.some((r) => r.severity === 'HIGH')) return 'HIGH';
    if (triggered.some((r) => r.severity === 'MEDIUM')) return 'MEDIUM';
    return 'LOW';
  }
}
