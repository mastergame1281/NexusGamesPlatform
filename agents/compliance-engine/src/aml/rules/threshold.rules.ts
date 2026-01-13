import { Injectable } from '@nestjs/common';
import { TransactionContext, RuleResult, AmlRule } from './rule-engine';
import { getJurisdictionConfig } from '../../config/jurisdictions';

/**
 * Threshold-based AML rules
 * Detects transactions that exceed regulatory thresholds
 */
@Injectable()
export class ThresholdRules {
  private readonly rules: AmlRule[] = [
    {
      id: 'THR001',
      name: 'Reporting Threshold Breach',
      description: 'Transaction exceeds jurisdiction reporting threshold',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.reportingThreshold;
        const triggered = ctx.transaction.amount >= threshold;

        return {
          ruleId: 'THR001',
          ruleName: 'Reporting Threshold Breach',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 50 : 0,
          reason: triggered
            ? `Transaction (${ctx.transaction.amount} ${ctx.transaction.currency}) exceeds reporting threshold (${threshold} ${config.aml.currency})`
            : 'Transaction below reporting threshold',
          details: {
            amount: ctx.transaction.amount,
            currency: ctx.transaction.currency,
            threshold,
            thresholdCurrency: config.aml.currency,
            jurisdiction: ctx.jurisdiction,
            regulator: config.regulator,
          },
        };
      },
    },
    {
      id: 'THR002',
      name: 'Enhanced Due Diligence Threshold',
      description: 'Transaction requires enhanced due diligence',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.enhancedDueDiligenceThreshold;
        const triggered = ctx.transaction.amount >= threshold;

        return {
          ruleId: 'THR002',
          ruleName: 'Enhanced Due Diligence Threshold',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 30 : 0,
          reason: triggered
            ? `Transaction (${ctx.transaction.amount}) triggers EDD threshold (${threshold})`
            : 'Transaction below EDD threshold',
          details: {
            amount: ctx.transaction.amount,
            eddThreshold: threshold,
            jurisdiction: ctx.jurisdiction,
            requiresEDD: triggered,
          },
        };
      },
    },
    {
      id: 'THR003',
      name: 'Source of Funds Threshold',
      description: 'Cumulative deposits exceed SOF verification threshold',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.sofThreshold;
        const totalDeposits = ctx.player.totalDeposits + ctx.transaction.amount;
        const triggered =
          ctx.transaction.type === 'deposit' && totalDeposits >= threshold;

        return {
          ruleId: 'THR003',
          ruleName: 'Source of Funds Threshold',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 35 : 0,
          reason: triggered
            ? `Cumulative deposits (${totalDeposits}) trigger SOF verification (threshold: ${threshold})`
            : 'Deposits below SOF threshold',
          details: {
            previousDeposits: ctx.player.totalDeposits,
            currentDeposit: ctx.transaction.amount,
            totalDeposits,
            sofThreshold: threshold,
            requiresSOF: triggered,
          },
        };
      },
    },
    {
      id: 'THR004',
      name: 'Monthly Cumulative Threshold',
      description: 'Monthly transaction total exceeds threshold',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.reportingThreshold * 3;
        const triggered = ctx.history.last30d >= threshold;

        return {
          ruleId: 'THR004',
          ruleName: 'Monthly Cumulative Threshold',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 25 : 0,
          reason: triggered
            ? `30-day cumulative (${ctx.history.last30d}) exceeds threshold (${threshold})`
            : 'Monthly cumulative within limits',
          details: {
            monthly: ctx.history.last30d,
            threshold,
            jurisdiction: ctx.jurisdiction,
          },
        };
      },
    },
    {
      id: 'THR005',
      name: 'Large Single Transaction',
      description: 'Single transaction significantly above player average',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const average = ctx.history.averageTransaction || 0;
        const current = ctx.transaction.amount;

        // Triggered if transaction is 5x the player's average
        const multiplier = average > 0 ? current / average : 0;
        const triggered = average > 0 && multiplier >= 5 && current >= 500;

        return {
          ruleId: 'THR005',
          ruleName: 'Large Single Transaction',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 25 : 0,
          reason: triggered
            ? `Transaction (${current}) is ${multiplier.toFixed(1)}x player average (${average.toFixed(0)})`
            : 'Transaction within normal range for player',
          details: {
            current,
            average,
            multiplier: multiplier.toFixed(2),
            threshold: '5x average',
          },
        };
      },
    },
    {
      id: 'THR006',
      name: 'Unverified Player Threshold',
      description: 'Unverified player approaching deposit limits',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const isUnverified = ctx.player.kycStatus !== 'VERIFIED';
        const unverifiedLimit = config.kyc.enhancedDueDiligenceThreshold;
        const totalAfterTransaction =
          ctx.player.totalDeposits + ctx.transaction.amount;
        const triggered =
          isUnverified &&
          ctx.transaction.type === 'deposit' &&
          totalAfterTransaction >= unverifiedLimit * 0.8;

        return {
          ruleId: 'THR006',
          ruleName: 'Unverified Player Threshold',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 35 : 0,
          reason: triggered
            ? `Unverified player approaching deposit limit (${totalAfterTransaction}/${unverifiedLimit})`
            : 'Player verified or within limits',
          details: {
            kycStatus: ctx.player.kycStatus,
            totalDeposits: totalAfterTransaction,
            unverifiedLimit,
            percentOfLimit: ((totalAfterTransaction / unverifiedLimit) * 100).toFixed(1),
          },
        };
      },
    },
    {
      id: 'THR007',
      name: 'Withdrawal Exceeds Deposits',
      description: 'Withdrawal request exceeds total lifetime deposits',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const triggered =
          ctx.transaction.type === 'withdrawal' &&
          ctx.transaction.amount > ctx.player.totalDeposits * 1.5;

        return {
          ruleId: 'THR007',
          ruleName: 'Withdrawal Exceeds Deposits',
          triggered,
          severity: triggered ? 'CRITICAL' : 'LOW',
          score: triggered ? 50 : 0,
          reason: triggered
            ? `Withdrawal (${ctx.transaction.amount}) significantly exceeds deposits (${ctx.player.totalDeposits})`
            : 'Withdrawal within expected range',
          details: {
            withdrawalAmount: ctx.transaction.amount,
            totalDeposits: ctx.player.totalDeposits,
            ratio: ctx.player.totalDeposits > 0
              ? (ctx.transaction.amount / ctx.player.totalDeposits).toFixed(2)
              : 'N/A',
          },
        };
      },
    },
  ];

  /**
   * Evaluate all threshold rules
   */
  async evaluate(ctx: TransactionContext): Promise<RuleResult[]> {
    const results: RuleResult[] = [];

    for (const rule of this.rules) {
      if (rule.enabled) {
        const result = await rule.evaluate(ctx);
        results.push(result);
      }
    }

    return results;
  }
}
