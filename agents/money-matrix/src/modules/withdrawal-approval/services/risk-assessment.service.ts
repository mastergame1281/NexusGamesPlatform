import { Injectable, Logger } from '@nestjs/common';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { KYCLevel } from '@modules/compliance/entities/kyc-verification.entity';
import { PlayerContext } from './player-context.builder';
import { RuleEvaluationResult } from './withdrawal-rule.evaluator';
import Decimal from 'decimal.js';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export interface RiskFactor {
  factor: string;
  weight: number;
  score: number;
  details: string;
}

export interface RiskAssessment {
  overallRisk: RiskLevel;
  factors: RiskFactor[];
  recommendation: string;
}

/**
 * Calculates risk assessment and priority for withdrawal approvals
 */
@Injectable()
export class RiskAssessmentService {
  private readonly logger = new Logger(RiskAssessmentService.name);

  /**
   * Calculate comprehensive risk assessment
   */
  calculate(
    context: PlayerContext,
    failedRules: RuleEvaluationResult[],
  ): RiskAssessment {
    const factors = this.calculateFactors(context, failedRules);
    const totalScore = this.calculateTotalScore(factors);
    const overallRisk = this.determineRiskLevel(totalScore);
    const recommendation = this.generateRecommendation(overallRisk);

    return {
      overallRisk,
      factors,
      recommendation,
    };
  }

  /**
   * Calculate priority score for a withdrawal
   */
  calculatePriority(
    failedRules: RuleEvaluationResult[],
    context: PlayerContext,
    transaction: Transaction,
  ): number {
    let priority = 50; // Base priority

    // Higher amount = higher priority
    const amount = new Decimal(transaction.amount);
    if (amount.gte(10000)) {
      priority += 20;
    } else if (amount.gte(5000)) {
      priority += 10;
    }

    // More failed rules = higher priority
    priority += failedRules.length * 5;

    // High fraud score = higher priority
    if (context.fraudScore >= 70) {
      priority += 20;
    } else if (context.fraudScore >= 50) {
      priority += 10;
    }

    // New accounts = higher priority
    if (context.accountAgeDays < 7) {
      priority += 15;
    }

    return Math.min(priority, 100);
  }

  private calculateFactors(
    context: PlayerContext,
    failedRules: RuleEvaluationResult[],
  ): RiskFactor[] {
    return [
      this.calculateFraudScoreFactor(context),
      this.calculateKycFactor(context),
      this.calculateAccountAgeFactor(context),
      this.calculateRuleViolationsFactor(failedRules),
    ];
  }

  private calculateFraudScoreFactor(context: PlayerContext): RiskFactor {
    return {
      factor: 'Fraud Score',
      weight: 0.30,
      score: Math.min(context.fraudScore, 100),
      details: `Current fraud score: ${context.fraudScore}`,
    };
  }

  private calculateKycFactor(context: PlayerContext): RiskFactor {
    const kycScore = this.getKycScore(context.kycLevel);
    return {
      factor: 'KYC Verification',
      weight: 0.25,
      score: kycScore,
      details: `KYC level: ${context.kycLevel || 'none'}`,
    };
  }

  private getKycScore(kycLevel: KYCLevel | null): number {
    if (kycLevel === KYCLevel.ADVANCED) return 0;
    if (kycLevel === KYCLevel.INTERMEDIATE) return 30;
    if (kycLevel === KYCLevel.BASIC) return 60;
    return 100;
  }

  private calculateAccountAgeFactor(context: PlayerContext): RiskFactor {
    const ageScore = this.getAccountAgeScore(context.accountAgeDays);
    return {
      factor: 'Account Age',
      weight: 0.20,
      score: ageScore,
      details: `Account age: ${context.accountAgeDays} days`,
    };
  }

  private getAccountAgeScore(accountAgeDays: number): number {
    if (accountAgeDays >= 90) return 0;
    if (accountAgeDays >= 30) return 30;
    if (accountAgeDays >= 7) return 60;
    return 100;
  }

  private calculateRuleViolationsFactor(
    failedRules: RuleEvaluationResult[],
  ): RiskFactor {
    const ruleScore = Math.min(failedRules.length * 25, 100);
    return {
      factor: 'Rule Violations',
      weight: 0.25,
      score: ruleScore,
      details: `${failedRules.length} rules triggered`,
    };
  }

  private calculateTotalScore(factors: RiskFactor[]): number {
    return factors.reduce((sum, f) => sum + (f.score * f.weight), 0);
  }

  private determineRiskLevel(totalScore: number): RiskLevel {
    if (totalScore >= 75) return 'critical';
    if (totalScore >= 50) return 'high';
    if (totalScore >= 25) return 'medium';
    return 'low';
  }

  private generateRecommendation(riskLevel: RiskLevel): string {
    const recommendations: Record<RiskLevel, string> = {
      critical: 'Manual review strongly recommended. Multiple high-risk factors present.',
      high: 'Review recommended. Some risk factors identified.',
      medium: 'Standard review. Minor concerns noted.',
      low: 'Low risk. Can proceed with standard processing.',
    };
    return recommendations[riskLevel];
  }
}
