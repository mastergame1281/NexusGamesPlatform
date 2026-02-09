import { Injectable, Logger } from '@nestjs/common';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { KYCLevel } from '@modules/compliance/entities/kyc-verification.entity';
import {
  ApprovalRule,
  ApprovalRuleType,
  ApprovalRuleAction,
  ComparisonOperator,
} from '../entities/approval-rule.entity';
import { PlayerContext } from './player-context.builder';
import Decimal from 'decimal.js';

export interface RuleEvaluationResult {
  ruleId: string;
  ruleName: string;
  ruleType: ApprovalRuleType;
  passed: boolean;
  action: ApprovalRuleAction;
  reason: string;
  details?: Record<string, any>;
}

/**
 * Evaluates withdrawal approval rules against transactions and player context
 */
@Injectable()
export class WithdrawalRuleEvaluator {
  private readonly logger = new Logger(WithdrawalRuleEvaluator.name);

  /**
   * Evaluate a single rule against a transaction
   */
  evaluate(
    rule: ApprovalRule,
    transaction: Transaction,
    context: PlayerContext,
  ): RuleEvaluationResult {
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

      case ApprovalRuleType.FIRST_WITHDRAWAL:
        return this.evaluateFirstWithdrawal(rule, context);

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

  /**
   * Evaluate multiple rules against a transaction
   */
  evaluateAll(
    rules: ApprovalRule[],
    transaction: Transaction,
    context: PlayerContext,
  ): RuleEvaluationResult[] {
    return rules.map(rule => this.evaluate(rule, transaction, context));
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

  private evaluateFirstWithdrawal(
    rule: ApprovalRule,
    context: PlayerContext,
  ): RuleEvaluationResult {
    const isFirstWithdrawal = context.totalWithdrawals === 0;

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed: !isFirstWithdrawal,
      action: rule.action,
      reason: isFirstWithdrawal
        ? 'First withdrawal for this account - review required'
        : `Account has ${context.totalWithdrawals} previous withdrawal(s)`,
      details: {
        totalWithdrawals: context.totalWithdrawals,
        isFirstWithdrawal,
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
    const passed = rule.conditions.every(condition => {
      const value = this.getFieldValue(condition.field, transaction, context);
      return this.evaluateCondition(
        value,
        condition.operator,
        condition.value,
        condition.secondaryValue
      );
    });

    return {
      ruleId: rule.id,
      ruleName: rule.name,
      ruleType: rule.type,
      passed,
      action: rule.action,
      reason: passed ? 'Custom conditions passed' : 'Custom conditions failed',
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
}
