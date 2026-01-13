import { Injectable } from '@nestjs/common';
import { TransactionContext, RuleResult, AmlRule } from './rule-engine';
import { getJurisdictionConfig } from '../../config/jurisdictions';

/**
 * Velocity-based AML rules
 * Detects rapid transaction patterns that may indicate money laundering
 */
@Injectable()
export class VelocityRules {
  private readonly rules: AmlRule[] = [
    {
      id: 'VEL001',
      name: 'High 24h Transaction Volume',
      description: 'Detects unusually high transaction volume in 24 hours',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.reportingThreshold * 2.5;
        const triggered = ctx.history.last24h > threshold;

        return {
          ruleId: 'VEL001',
          ruleName: 'High 24h Transaction Volume',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 25 : 0,
          reason: triggered
            ? `24h volume (${ctx.history.last24h}) exceeds threshold (${threshold})`
            : '24h volume within normal range',
          details: {
            volume24h: ctx.history.last24h,
            threshold,
            currency: config.aml.currency,
          },
        };
      },
    },
    {
      id: 'VEL002',
      name: 'Rapid Transaction Frequency',
      description: 'Detects unusually high number of transactions in 24 hours',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const count = ctx.history.transactionCount24h || 0;
        const threshold = 20;
        const triggered = count > threshold;

        return {
          ruleId: 'VEL002',
          ruleName: 'Rapid Transaction Frequency',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 30 : 0,
          reason: triggered
            ? `Transaction count (${count}) exceeds threshold (${threshold})`
            : 'Transaction frequency within normal range',
          details: {
            transactionCount: count,
            threshold,
            timeWindow: '24h',
          },
        };
      },
    },
    {
      id: 'VEL003',
      name: 'Weekly Volume Spike',
      description: 'Detects sudden increase in 7-day transaction volume',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.reportingThreshold * 5;
        const triggered = ctx.history.last7d > threshold;

        return {
          ruleId: 'VEL003',
          ruleName: 'Weekly Volume Spike',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 20 : 0,
          reason: triggered
            ? `7d volume (${ctx.history.last7d}) exceeds threshold (${threshold})`
            : '7d volume within normal range',
          details: {
            volume7d: ctx.history.last7d,
            threshold,
          },
        };
      },
    },
    {
      id: 'VEL004',
      name: 'New Account High Activity',
      description: 'High transaction activity on newly created accounts',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const isNewAccount = ctx.player.accountAge < 30;
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const highActivity = ctx.history.last24h > config.aml.reportingThreshold;
        const triggered = isNewAccount && highActivity;

        return {
          ruleId: 'VEL004',
          ruleName: 'New Account High Activity',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 35 : 0,
          reason: triggered
            ? `New account (${ctx.player.accountAge} days) with high activity`
            : 'Account age or activity level normal',
          details: {
            accountAge: ctx.player.accountAge,
            volume24h: ctx.history.last24h,
            isNewAccount,
          },
        };
      },
    },
    {
      id: 'VEL005',
      name: 'Deposit-Withdrawal Velocity',
      description: 'Rapid deposits followed by withdrawals (layering)',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        // Check if deposits and withdrawals are close to each other
        const depositTotal = ctx.player.totalDeposits;
        const withdrawalTotal = ctx.player.totalWithdrawals;

        // Suspicious if withdrawals are 80-100% of deposits within short timeframe
        const ratio = depositTotal > 0 ? withdrawalTotal / depositTotal : 0;
        const triggered = ratio >= 0.8 && ratio <= 1.1 && ctx.history.last7d > 1000;

        return {
          ruleId: 'VEL005',
          ruleName: 'Deposit-Withdrawal Velocity',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 40 : 0,
          reason: triggered
            ? `Suspicious deposit/withdrawal ratio (${(ratio * 100).toFixed(1)}%)`
            : 'Deposit/withdrawal pattern normal',
          details: {
            depositTotal,
            withdrawalTotal,
            ratio: ratio.toFixed(2),
            potentialLayering: triggered,
          },
        };
      },
    },
  ];

  /**
   * Evaluate all velocity rules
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
