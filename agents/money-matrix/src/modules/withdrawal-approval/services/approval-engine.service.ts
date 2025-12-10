import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual, IsNull } from 'typeorm';
import { Transaction, TransactionType } from '@modules/transactions/entities/transaction.entity';
import { KYCVerification, KYCLevel } from '@modules/compliance/entities/kyc-verification.entity';
import { FraudCheck } from '@modules/fraud/entities/fraud-check.entity';
import {
  ApprovalRule,
  ApprovalRuleType,
  ApprovalRuleAction,
  ComparisonOperator,
} from '../entities/approval-rule.entity';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
} from '../entities/withdrawal-approval.entity';
import Decimal from 'decimal.js';

interface RuleEvaluationResult {
  ruleId: string;
  ruleName: string;
  ruleType: ApprovalRuleType;
  passed: boolean;
  action: ApprovalRuleAction;
  reason: string;
  details?: Record<string, any>;
}

interface ApprovalDecision {
  status: ApprovalStatus;
  tier: ApprovalTier;
  triggeredRules: RuleEvaluationResult[];
  riskAssessment: {
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
    factors: {
      factor: string;
      weight: number;
      score: number;
      details: string;
    }[];
    recommendation: string;
  };
  priority: number;
  slaMinutes: number;
}

interface PlayerContext {
  userId: string;
  tenantId: string;
  kycLevel: KYCLevel | null;
  kycStatus: string | null;
  accountAgeDays: number;
  fraudScore: number;
  totalWithdrawals: number;
  totalWithdrawalAmount: Decimal;
  dailyWithdrawalAmount: Decimal;
  weeklyWithdrawalAmount: Decimal;
  dailyWithdrawalCount: number;
  weeklyWithdrawalCount: number;
  lastWithdrawalDate: Date | null;
  country: string | null;
}

@Injectable()
export class ApprovalEngineService {
  private readonly logger = new Logger(ApprovalEngineService.name);

  constructor(
    @InjectRepository(ApprovalRule)
    private readonly ruleRepo: Repository<ApprovalRule>,
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(KYCVerification)
    private readonly kycRepo: Repository<KYCVerification>,
    @InjectRepository(FraudCheck)
    private readonly fraudCheckRepo: Repository<FraudCheck>,
  ) {}

  /**
   * Evaluate a withdrawal transaction and determine approval path
   */
  async evaluateWithdrawal(transaction: Transaction): Promise<ApprovalDecision> {
    this.logger.log(`Evaluating withdrawal ${transaction.id} for user ${transaction.userId}`);

    // Get player context
    const playerContext = await this.buildPlayerContext(transaction);

    // Get active rules for this tenant, sorted by priority
    const rules = await this.getActiveRules(transaction.tenantId, transaction.currency);

    // Evaluate each rule
    const evaluationResults: RuleEvaluationResult[] = [];
    for (const rule of rules) {
      const result = await this.evaluateRule(rule, transaction, playerContext);
      evaluationResults.push(result);
    }

    // Determine final decision based on triggered rules
    const decision = this.determineDecision(evaluationResults, playerContext, transaction);

    return decision;
  }

  /**
   * Create a withdrawal approval record
   */
  async createApproval(
    transaction: Transaction,
    decision: ApprovalDecision,
    playerContext?: PlayerContext,
  ): Promise<WithdrawalApproval> {
    const context = playerContext || await this.buildPlayerContext(transaction);

    const approvalData = {
      transactionId: transaction.id,
      userId: transaction.userId,
      tenantId: transaction.tenantId,
      status: decision.status,
      tier: decision.tier,
      amount: transaction.amount,
      currency: transaction.currency,
      paymentMethod: transaction.paymentMethod,
      fraudScore: context.fraudScore,
      kycLevel: context.kycLevel,
      accountAgeDays: context.accountAgeDays,
      triggeredRules: decision.triggeredRules.map(r => ({
        ruleId: r.ruleId,
        ruleName: r.ruleName,
        ruleType: r.ruleType,
        action: r.action,
        reason: r.reason,
      })),
      triggeredRuleCount: decision.triggeredRules.filter(r => !r.passed).length,
      riskAssessment: decision.riskAssessment,
      priority: decision.priority,
      slaDeadline: new Date(Date.now() + decision.slaMinutes * 60 * 1000),
      playerHistory: {
        totalWithdrawals: context.totalWithdrawals,
        totalWithdrawalAmount: context.totalWithdrawalAmount.toString(),
        successfulWithdrawals: context.totalWithdrawals,
        rejectedWithdrawals: 0,
        firstWithdrawalDate: context.lastWithdrawalDate,
        lastWithdrawalDate: context.lastWithdrawalDate,
        averageWithdrawalAmount: context.totalWithdrawals > 0
          ? context.totalWithdrawalAmount.div(context.totalWithdrawals).toString()
          : '0',
      },
      auditTrail: [{
        action: 'CREATED',
        performedBy: 'SYSTEM',
        performedAt: new Date(),
        previousStatus: null,
        newStatus: decision.status,
        details: { decision },
      }],
    };

    const approval = this.approvalRepo.create(approvalData as any);
    return this.approvalRepo.save(approval as any);
  }

  /**
   * Build player context for rule evaluation
   */
  private async buildPlayerContext(transaction: Transaction): Promise<PlayerContext> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Get KYC status
    const kyc = await this.kycRepo.findOne({
      where: { userId: transaction.userId },
      order: { createdAt: 'DESC' },
    });

    // Get fraud check for this transaction
    const fraudCheck = await this.fraudCheckRepo.findOne({
      where: { transactionId: transaction.id },
      order: { createdAt: 'DESC' },
    });

    // Get historical withdrawals
    const allWithdrawals = await this.transactionRepo.find({
      where: {
        userId: transaction.userId,
        type: TransactionType.WITHDRAWAL,
      },
      order: { createdAt: 'DESC' },
    });

    const dailyWithdrawals = allWithdrawals.filter(
      t => t.createdAt >= oneDayAgo
    );

    const weeklyWithdrawals = allWithdrawals.filter(
      t => t.createdAt >= oneWeekAgo
    );

    // Calculate totals
    const totalAmount = allWithdrawals.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    const dailyAmount = dailyWithdrawals.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    const weeklyAmount = weeklyWithdrawals.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    // Calculate account age (in production, get from auth service)
    const firstTransaction = allWithdrawals[allWithdrawals.length - 1];
    const accountAgeDays = firstTransaction
      ? Math.floor((now.getTime() - firstTransaction.createdAt.getTime()) / (24 * 60 * 60 * 1000))
      : 0;

    return {
      userId: transaction.userId,
      tenantId: transaction.tenantId,
      kycLevel: kyc?.level || null,
      kycStatus: kyc?.status || null,
      accountAgeDays,
      fraudScore: fraudCheck?.riskScore || transaction.fraudScore || 0,
      totalWithdrawals: allWithdrawals.length,
      totalWithdrawalAmount: totalAmount,
      dailyWithdrawalAmount: dailyAmount.plus(transaction.amount),
      weeklyWithdrawalAmount: weeklyAmount.plus(transaction.amount),
      dailyWithdrawalCount: dailyWithdrawals.length + 1,
      weeklyWithdrawalCount: weeklyWithdrawals.length + 1,
      lastWithdrawalDate: allWithdrawals[0]?.createdAt || null,
      country: kyc?.address?.country || null,
    };
  }

  /**
   * Get active rules for tenant and currency
   */
  private async getActiveRules(
    tenantId: string,
    currency: string,
  ): Promise<ApprovalRule[]> {
    const rules = await this.ruleRepo.find({
      where: [
        { tenantId, isActive: true },
        { tenantId: IsNull(), isActive: true }, // Global rules
      ],
      order: { priority: 'ASC' },
    });

    // Filter by currency if specified
    return rules.filter(rule => {
      if (!rule.currencies || rule.currencies.length === 0) {
        return true;
      }
      return rule.currencies.includes(currency);
    });
  }

  /**
   * Evaluate a single rule against transaction
   */
  private async evaluateRule(
    rule: ApprovalRule,
    transaction: Transaction,
    context: PlayerContext,
  ): Promise<RuleEvaluationResult> {
    const amount = new Decimal(transaction.amount);

    switch (rule.type) {
      case ApprovalRuleType.AMOUNT_THRESHOLD:
        return this.evaluateAmountThreshold(rule, amount);

      case ApprovalRuleType.DAILY_LIMIT:
        return this.evaluateDailyLimit(rule, context);

      case ApprovalRuleType.WEEKLY_LIMIT:
        return this.evaluateWeeklyLimit(rule, context);

      case ApprovalRuleType.KYC_LEVEL:
        return this.evaluateKycLevel(rule, context);

      case ApprovalRuleType.ACCOUNT_AGE:
        return this.evaluateAccountAge(rule, context);

      case ApprovalRuleType.FRAUD_SCORE:
        return this.evaluateFraudScore(rule, context);

      case ApprovalRuleType.VELOCITY:
        return this.evaluateVelocity(rule, context);

      case ApprovalRuleType.CUSTOM:
        return this.evaluateCustomRule(rule, transaction, context);

      default:
        return {
          ruleId: rule.id,
          ruleName: rule.name,
          ruleType: rule.type,
          passed: true,
          action: ApprovalRuleAction.AUTO_APPROVE,
          reason: 'Unknown rule type - skipped',
        };
    }
  }

  private evaluateAmountThreshold(
    rule: ApprovalRule,
    amount: Decimal,
  ): RuleEvaluationResult {
    const min = rule.thresholds?.amountMin ?? 0;
    const max = rule.thresholds?.amountMax ?? Infinity;

    const passed = amount.gte(min) && amount.lte(max);

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed: !passed, // Rule triggers when amount is OUTSIDE threshold
      action: rule.action,
      reason: passed
        ? `Amount ${amount} is within threshold [${min}, ${max}]`
        : `Amount ${amount} exceeds threshold [${min}, ${max}]`,
      details: { amount: amount.toString(), min, max },
    };
  }

  private evaluateDailyLimit(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const limit = rule.thresholds?.dailyLimit ?? Infinity;
    const exceeded = context.dailyWithdrawalAmount.gt(limit);

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed: !exceeded,
      action: rule.action,
      reason: exceeded
        ? `Daily withdrawal ${context.dailyWithdrawalAmount} exceeds limit ${limit}`
        : `Daily withdrawal ${context.dailyWithdrawalAmount} within limit ${limit}`,
      details: {
        dailyAmount: context.dailyWithdrawalAmount.toString(),
        limit,
      },
    };
  }

  private evaluateWeeklyLimit(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const limit = rule.thresholds?.weeklyLimit ?? Infinity;
    const exceeded = context.weeklyWithdrawalAmount.gt(limit);

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed: !exceeded,
      action: rule.action,
      reason: exceeded
        ? `Weekly withdrawal ${context.weeklyWithdrawalAmount} exceeds limit ${limit}`
        : `Weekly withdrawal ${context.weeklyWithdrawalAmount} within limit ${limit}`,
      details: {
        weeklyAmount: context.weeklyWithdrawalAmount.toString(),
        limit,
      },
    };
  }

  private evaluateKycLevel(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const requiredLevel = rule.requiresKycLevel || rule.thresholds?.kycLevel;
    const kycLevels: Record<string, number> = {
      [KYCLevel.BASIC]: 1,
      [KYCLevel.INTERMEDIATE]: 2,
      [KYCLevel.ADVANCED]: 3,
    };

    const userLevelValue = context.kycLevel ? kycLevels[context.kycLevel] || 0 : 0;
    const requiredLevelValue = requiredLevel ? kycLevels[requiredLevel] || 0 : 0;

    const passed = userLevelValue >= requiredLevelValue;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed
        ? `KYC level ${context.kycLevel} meets requirement ${requiredLevel}`
        : `KYC level ${context.kycLevel || 'none'} does not meet requirement ${requiredLevel}`,
      details: {
        userKycLevel: context.kycLevel,
        requiredLevel,
      },
    };
  }

  private evaluateAccountAge(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const requiredAge = rule.thresholds?.accountAgeDays ?? 0;
    const passed = context.accountAgeDays >= requiredAge;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed
        ? `Account age ${context.accountAgeDays} days meets requirement ${requiredAge} days`
        : `Account age ${context.accountAgeDays} days does not meet requirement ${requiredAge} days`,
      details: {
        accountAgeDays: context.accountAgeDays,
        requiredAge,
      },
    };
  }

  private evaluateFraudScore(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const maxScore = rule.thresholds?.fraudScoreMax ?? 100;
    const passed = context.fraudScore <= maxScore;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed
        ? `Fraud score ${context.fraudScore} within acceptable limit ${maxScore}`
        : `Fraud score ${context.fraudScore} exceeds limit ${maxScore}`,
      details: {
        fraudScore: context.fraudScore,
        maxScore,
      },
    };
  }

  private evaluateVelocity(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const maxDaily = rule.thresholds?.transactionCount ?? 10;
    const passed = context.dailyWithdrawalCount <= maxDaily;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed
        ? `Daily withdrawal count ${context.dailyWithdrawalCount} within limit ${maxDaily}`
        : `Daily withdrawal count ${context.dailyWithdrawalCount} exceeds limit ${maxDaily}`,
      details: {
        dailyCount: context.dailyWithdrawalCount,
        limit: maxDaily,
      },
    };
  }

  private evaluateCustomRule(
    rule: ApprovalRule,
    transaction: Transaction,
    context: PlayerContext,
  ): RuleEvaluationResult {
    // Evaluate custom conditions
    const passed = rule.conditions.every(condition => {
      const value = this.getFieldValue(condition.field, transaction, context);
      return this.evaluateCondition(value, condition.operator, condition.value, condition.secondaryValue);
    });

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed
        ? `Custom conditions passed`
        : `Custom conditions failed`,
      details: { conditions: rule.conditions },
    };
  }

  private getFieldValue(
    field: string,
    transaction: Transaction,
    context: PlayerContext,
  ): any {
    const fieldMap: Record<string, any> = {
      'amount': new Decimal(transaction.amount).toNumber(),
      'currency': transaction.currency,
      'paymentMethod': transaction.paymentMethod,
      'fraudScore': context.fraudScore,
      'kycLevel': context.kycLevel,
      'accountAgeDays': context.accountAgeDays,
      'dailyAmount': context.dailyWithdrawalAmount.toNumber(),
      'weeklyAmount': context.weeklyWithdrawalAmount.toNumber(),
      'dailyCount': context.dailyWithdrawalCount,
      'weeklyCount': context.weeklyWithdrawalCount,
      'country': context.country,
    };

    return fieldMap[field];
  }

  private evaluateCondition(
    value: any,
    operator: ComparisonOperator,
    compareValue: any,
    secondaryValue?: any,
  ): boolean {
    switch (operator) {
      case ComparisonOperator.EQUALS:
        return value === compareValue;
      case ComparisonOperator.NOT_EQUALS:
        return value !== compareValue;
      case ComparisonOperator.GREATER_THAN:
        return value > compareValue;
      case ComparisonOperator.GREATER_THAN_OR_EQUALS:
        return value >= compareValue;
      case ComparisonOperator.LESS_THAN:
        return value < compareValue;
      case ComparisonOperator.LESS_THAN_OR_EQUALS:
        return value <= compareValue;
      case ComparisonOperator.IN:
        return Array.isArray(compareValue) && compareValue.includes(value);
      case ComparisonOperator.NOT_IN:
        return Array.isArray(compareValue) && !compareValue.includes(value);
      case ComparisonOperator.BETWEEN:
        return value >= compareValue && value <= secondaryValue;
      default:
        return true;
    }
  }

  /**
   * Determine final approval decision based on rule evaluations
   */
  private determineDecision(
    results: RuleEvaluationResult[],
    context: PlayerContext,
    transaction: Transaction,
  ): ApprovalDecision {
    const failedRules = results.filter(r => !r.passed);
    const triggeredActions = failedRules.map(r => r.action);

    // Determine tier and status based on triggered actions
    let tier: ApprovalTier;
    let status: ApprovalStatus;
    let slaMinutes: number;

    if (failedRules.length === 0) {
      // No rules triggered - auto approve
      tier = ApprovalTier.TIER_1_AUTO;
      status = ApprovalStatus.AUTO_APPROVED;
      slaMinutes = 0;
    } else if (triggeredActions.includes(ApprovalRuleAction.MANUAL_HOLD)) {
      tier = ApprovalTier.TIER_4_MANUAL_HOLD;
      status = ApprovalStatus.PENDING;
      slaMinutes = 240; // 4 hours
    } else if (triggeredActions.includes(ApprovalRuleAction.REQUIRE_SENIOR_APPROVAL)) {
      tier = ApprovalTier.TIER_3_SENIOR;
      status = ApprovalStatus.AWAITING_SENIOR_APPROVAL;
      slaMinutes = 120; // 2 hours
    } else if (triggeredActions.includes(ApprovalRuleAction.REJECT)) {
      tier = ApprovalTier.TIER_4_MANUAL_HOLD;
      status = ApprovalStatus.REJECTED;
      slaMinutes = 0;
    } else {
      // Default to review
      tier = ApprovalTier.TIER_2_REVIEW;
      status = ApprovalStatus.UNDER_REVIEW;
      slaMinutes = 60; // 1 hour
    }

    // Calculate risk assessment
    const riskAssessment = this.calculateRiskAssessment(context, failedRules);

    // Calculate priority (higher = more urgent)
    const priority = this.calculatePriority(failedRules, context, transaction);

    return {
      status,
      tier,
      triggeredRules: failedRules,
      riskAssessment,
      priority,
      slaMinutes,
    };
  }

  private calculateRiskAssessment(
    context: PlayerContext,
    failedRules: RuleEvaluationResult[],
  ): ApprovalDecision['riskAssessment'] {
    const factors: ApprovalDecision['riskAssessment']['factors'] = [];

    // Fraud score factor
    factors.push({
      factor: 'Fraud Score',
      weight: 0.30,
      score: Math.min(context.fraudScore, 100),
      details: `Current fraud score: ${context.fraudScore}`,
    });

    // KYC factor
    const kycScore = context.kycLevel === KYCLevel.ADVANCED ? 0
      : context.kycLevel === KYCLevel.INTERMEDIATE ? 30
      : context.kycLevel === KYCLevel.BASIC ? 60
      : 100;
    factors.push({
      factor: 'KYC Verification',
      weight: 0.25,
      score: kycScore,
      details: `KYC level: ${context.kycLevel || 'none'}`,
    });

    // Account age factor
    const ageScore = context.accountAgeDays >= 90 ? 0
      : context.accountAgeDays >= 30 ? 30
      : context.accountAgeDays >= 7 ? 60
      : 100;
    factors.push({
      factor: 'Account Age',
      weight: 0.20,
      score: ageScore,
      details: `Account age: ${context.accountAgeDays} days`,
    });

    // Rule violations factor
    const ruleScore = Math.min(failedRules.length * 25, 100);
    factors.push({
      factor: 'Rule Violations',
      weight: 0.25,
      score: ruleScore,
      details: `${failedRules.length} rules triggered`,
    });

    // Calculate weighted total
    const totalScore = factors.reduce((sum, f) => sum + (f.score * f.weight), 0);

    const overallRisk: ApprovalDecision['riskAssessment']['overallRisk'] =
      totalScore >= 75 ? 'critical'
      : totalScore >= 50 ? 'high'
      : totalScore >= 25 ? 'medium'
      : 'low';

    const recommendation = overallRisk === 'critical'
      ? 'Manual review strongly recommended. Multiple high-risk factors present.'
      : overallRisk === 'high'
      ? 'Review recommended. Some risk factors identified.'
      : overallRisk === 'medium'
      ? 'Standard review. Minor concerns noted.'
      : 'Low risk. Can proceed with standard processing.';

    return {
      overallRisk,
      factors,
      recommendation,
    };
  }

  private calculatePriority(
    failedRules: RuleEvaluationResult[],
    context: PlayerContext,
    transaction: Transaction,
  ): number {
    let priority = 50; // Base priority

    // Higher amount = higher priority
    const amount = new Decimal(transaction.amount);
    if (amount.gte(10000)) priority += 20;
    else if (amount.gte(5000)) priority += 10;

    // More failed rules = higher priority
    priority += failedRules.length * 5;

    // High fraud score = higher priority
    if (context.fraudScore >= 70) priority += 20;
    else if (context.fraudScore >= 50) priority += 10;

    // New accounts = higher priority
    if (context.accountAgeDays < 7) priority += 15;

    return Math.min(priority, 100);
  }

  /**
   * Get default rules for seeding
   */
  getDefaultRules(): Partial<ApprovalRule>[] {
    return [
      {
        name: 'Auto-approve small withdrawals',
        description: 'Automatically approve withdrawals under $500 for verified users',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.AUTO_APPROVE,
        priority: 10,
        thresholds: { amountMax: 500 },
        requiresKycLevel: KYCLevel.BASIC,
      },
      {
        name: 'Review medium withdrawals',
        description: 'Require review for withdrawals between $500 and $5000',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        priority: 20,
        thresholds: { amountMin: 500, amountMax: 5000 },
      },
      {
        name: 'Senior approval for large withdrawals',
        description: 'Require senior approval for withdrawals over $5000',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.REQUIRE_SENIOR_APPROVAL,
        priority: 30,
        thresholds: { amountMin: 5000 },
      },
      {
        name: 'Daily limit check',
        description: 'Flag withdrawals exceeding $10000 daily limit',
        type: ApprovalRuleType.DAILY_LIMIT,
        action: ApprovalRuleAction.REQUIRE_SENIOR_APPROVAL,
        priority: 40,
        thresholds: { dailyLimit: 10000 },
      },
      {
        name: 'High fraud score hold',
        description: 'Hold withdrawals from accounts with fraud score above 70',
        type: ApprovalRuleType.FRAUD_SCORE,
        action: ApprovalRuleAction.MANUAL_HOLD,
        priority: 5,
        thresholds: { fraudScoreMax: 70 },
      },
      {
        name: 'KYC requirement for large amounts',
        description: 'Require intermediate KYC for withdrawals over $1000',
        type: ApprovalRuleType.KYC_LEVEL,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        priority: 15,
        thresholds: { amountMin: 1000 },
        requiresKycLevel: KYCLevel.INTERMEDIATE,
      },
      {
        name: 'New account velocity check',
        description: 'Limit new accounts to 3 withdrawals per day',
        type: ApprovalRuleType.VELOCITY,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        priority: 25,
        thresholds: { transactionCount: 3, accountAgeDays: 30 },
      },
    ];
  }
}
