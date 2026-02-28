import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull } from 'typeorm';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { KYCLevel } from '@modules/compliance/entities/kyc-verification.entity';
import {
  ApprovalRule,
  ApprovalRuleType,
  ApprovalRuleAction,
} from '../entities/approval-rule.entity';
import {
  WithdrawalApproval,
  ApprovalStatus,
  ApprovalTier,
} from '../entities/withdrawal-approval.entity';
import { PlayerContextBuilder, PlayerContext } from './player-context.builder';
import { WithdrawalRuleEvaluator, RuleEvaluationResult } from './withdrawal-rule.evaluator';
import { RiskAssessmentService, RiskAssessment } from './risk-assessment.service';
import { BonusEngineClient, WageringCheckResult } from '@clients/bonus-engine.client';

interface ApprovalDecision {
  status: ApprovalStatus;
  tier: ApprovalTier;
  triggeredRules: RuleEvaluationResult[];
  riskAssessment: RiskAssessment;
  priority: number;
  slaMinutes: number;
  wageringCheck?: WageringCheckResult;
  rejectionReason?: string;
}

@Injectable()
export class ApprovalEngineService {
  private readonly logger = new Logger(ApprovalEngineService.name);

  constructor(
    @InjectRepository(ApprovalRule)
    private readonly ruleRepo: Repository<ApprovalRule>,
    @InjectRepository(WithdrawalApproval)
    private readonly approvalRepo: Repository<WithdrawalApproval>,
    private readonly playerContextBuilder: PlayerContextBuilder,
    private readonly ruleEvaluator: WithdrawalRuleEvaluator,
    private readonly riskAssessmentService: RiskAssessmentService,
    @Optional() private readonly bonusEngineClient?: BonusEngineClient,
  ) {}

  /**
   * Evaluate a withdrawal transaction and determine approval path
   */
  async evaluateWithdrawal(transaction: Transaction): Promise<ApprovalDecision> {
    this.logger.log(`Evaluating withdrawal ${transaction.id} for user ${transaction.userId}`);

    // CRITICAL: Check wagering requirements FIRST before any other evaluation
    // This prevents withdrawals while player has active bonus with incomplete wagering
    const wageringCheck = await this.checkWageringRequirements(transaction);
    if (wageringCheck.hasIncompleteWagering) {
      this.logger.warn(
        `Withdrawal ${transaction.id} rejected: incomplete wagering. ` +
        `Remaining: ${wageringCheck.totalRemaining} across ${wageringCheck.activeBonuses.length} bonus(es)`,
      );

      return {
        status: ApprovalStatus.REJECTED,
        tier: ApprovalTier.TIER_1_AUTO,
        triggeredRules: [],
        riskAssessment: {
          overallRisk: 'critical',
          factors: [{
            factor: 'wagering_incomplete',
            score: 100,
            weight: 1,
            details: `Active bonus with ${wageringCheck.totalRemaining} wagering remaining`,
          }],
          recommendation: 'Withdrawal rejected due to incomplete wagering requirements',
        },
        priority: 0,
        slaMinutes: 0,
        wageringCheck,
        rejectionReason: `Incomplete wagering requirements. Total remaining: ${wageringCheck.totalRemaining.toFixed(2)}`,
      };
    }

    // Get active rules for this tenant, sorted by priority
    const rules = await this.getActiveRules(transaction.tenantId, transaction.currency);

    // Auto-approve when no approval rules are configured
    if (rules.length === 0) {
      this.logger.log(`No approval rules configured — auto-approving withdrawal ${transaction.id}`);
      return {
        status: ApprovalStatus.AUTO_APPROVED,
        tier: ApprovalTier.TIER_1_AUTO,
        triggeredRules: [],
        riskAssessment: { overallRisk: 'low', factors: [], recommendation: 'No rules configured' },
        priority: 0,
        slaMinutes: 0,
      };
    }

    // Get player context using the builder
    const playerContext = await this.playerContextBuilder.build(transaction);

    // Evaluate all rules using the evaluator
    const evaluationResults = this.ruleEvaluator.evaluateAll(rules, transaction, playerContext);

    // Determine final decision based on triggered rules
    const decision = this.determineDecision(evaluationResults, playerContext, transaction);

    return decision;
  }

  /**
   * Check if player has incomplete wagering requirements
   */
  private async checkWageringRequirements(transaction: Transaction): Promise<WageringCheckResult> {
    if (!this.bonusEngineClient) {
      this.logger.warn('BonusEngineClient not available, skipping wagering check');
      return { hasIncompleteWagering: false, activeBonuses: [], totalRemaining: 0 };
    }

    try {
      return await this.bonusEngineClient.checkWageringRequirements(
        transaction.userId,
        transaction.tenantId,
      );
    } catch (error) {
      this.logger.error(`Wagering check failed: ${error.message}`, error.stack);
      // FAIL-CLOSED: Block withdrawal if we can't verify wagering requirements
      return { hasIncompleteWagering: true, activeBonuses: [], totalRemaining: -1 };
    }
  }

  /**
   * Create a withdrawal approval record
   */
  async createApproval(
    transaction: Transaction,
    decision: ApprovalDecision,
    playerContext?: PlayerContext,
  ): Promise<WithdrawalApproval> {
    const context = playerContext || await this.playerContextBuilder.build(transaction);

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
    } else if (triggeredActions.includes(ApprovalRuleAction.REJECT)) {
      tier = ApprovalTier.TIER_4_MANUAL_HOLD;
      status = ApprovalStatus.REJECTED;
      slaMinutes = 0;
    } else if (triggeredActions.includes(ApprovalRuleAction.ESCALATE)) {
      tier = ApprovalTier.TIER_4_MANUAL_HOLD;
      status = ApprovalStatus.ESCALATED;
      slaMinutes = 240; // 4 hours
    } else if (triggeredActions.includes(ApprovalRuleAction.MANUAL_HOLD)) {
      tier = ApprovalTier.TIER_4_MANUAL_HOLD;
      status = ApprovalStatus.PENDING;
      slaMinutes = 240; // 4 hours
    } else if (triggeredActions.includes(ApprovalRuleAction.REQUIRE_SENIOR_APPROVAL)) {
      tier = ApprovalTier.TIER_3_SENIOR;
      status = ApprovalStatus.AWAITING_SENIOR_APPROVAL;
      slaMinutes = 120; // 2 hours
    } else {
      // Default to review
      tier = ApprovalTier.TIER_2_REVIEW;
      status = ApprovalStatus.UNDER_REVIEW;
      slaMinutes = 60; // 1 hour
    }

    // Calculate risk assessment using the service
    const riskAssessment = this.riskAssessmentService.calculate(context, failedRules);

    // Calculate priority (higher = more urgent)
    const priority = this.riskAssessmentService.calculatePriority(failedRules, context, transaction);

    return {
      status,
      tier,
      triggeredRules: failedRules,
      riskAssessment,
      priority,
      slaMinutes,
    };
  }

  /**
   * Get default rules for seeding
   */
  getDefaultRules(): Partial<ApprovalRule>[] {
    return [
      {
        name: 'Auto-approve under $500',
        description: 'Automatically approve withdrawals under $500 for verified users',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.AUTO_APPROVE,
        tier: 'TIER_1',
        priority: 10,
        thresholds: { amountMax: 500 },
        requiresKycLevel: KYCLevel.BASIC,
      },
      {
        name: 'Manual review $500-$5000',
        description: 'Require manual review for withdrawals between $500 and $5000',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        tier: 'TIER_2',
        priority: 20,
        thresholds: { amountMin: 500, amountMax: 5000 },
      },
      {
        name: 'Senior review $5000-$25000',
        description: 'Require senior approval for withdrawals between $5000 and $25000',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.REQUIRE_SENIOR_APPROVAL,
        tier: 'TIER_3',
        priority: 30,
        thresholds: { amountMin: 5000, amountMax: 25000 },
      },
      {
        name: 'Director review over $25000',
        description: 'Require director-level approval for withdrawals exceeding $25000',
        type: ApprovalRuleType.AMOUNT_THRESHOLD,
        action: ApprovalRuleAction.ESCALATE,
        tier: 'TIER_4',
        priority: 40,
        thresholds: { amountMin: 25000 },
      },
      {
        name: 'First withdrawal review',
        description: 'All first-time withdrawals require manual review',
        type: ApprovalRuleType.FIRST_WITHDRAWAL,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        tier: 'TIER_2',
        priority: 15,
        thresholds: {},
      },
      {
        name: 'KYC incomplete hold',
        description: 'Hold withdrawals for accounts with incomplete KYC verification',
        type: ApprovalRuleType.KYC_LEVEL,
        action: ApprovalRuleAction.MANUAL_HOLD,
        tier: 'TIER_3',
        priority: 5,
        thresholds: {},
        requiresKycLevel: KYCLevel.BASIC,
      },
      {
        name: 'Daily velocity check',
        description: 'Flag accounts with more than 3 withdrawals per day',
        type: ApprovalRuleType.VELOCITY,
        action: ApprovalRuleAction.REQUIRE_REVIEW,
        tier: 'TIER_2',
        priority: 25,
        thresholds: { transactionCount: 3 },
      },
      {
        name: 'New account hold',
        description: 'Hold withdrawals from accounts less than 7 days old',
        type: ApprovalRuleType.ACCOUNT_AGE,
        action: ApprovalRuleAction.MANUAL_HOLD,
        tier: 'TIER_3',
        priority: 8,
        thresholds: { accountAgeDays: 7 },
      },
    ];
  }
}
