import { Injectable } from '@nestjs/common';
import { TransactionContext, RuleResult, AmlRule } from './rule-engine';
import { getJurisdictionConfig } from '../../config/jurisdictions';

/**
 * Pattern-based AML rules
 * Detects suspicious transaction patterns
 */
@Injectable()
export class PatternRules {
  private readonly rules: AmlRule[] = [
    {
      id: 'PAT001',
      name: 'Structuring Detection',
      description: 'Detects transactions structured to avoid reporting thresholds',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const config = getJurisdictionConfig(ctx.jurisdiction);
        const threshold = config.aml.reportingThreshold;
        const amount = ctx.transaction.amount;

        // Suspicious if transaction is 70-95% of threshold (avoiding threshold)
        const ratioToThreshold = amount / threshold;
        const triggered = ratioToThreshold >= 0.7 && ratioToThreshold < 0.95;

        return {
          ruleId: 'PAT001',
          ruleName: 'Structuring Detection',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 40 : 0,
          reason: triggered
            ? `Transaction amount (${amount}) appears structured to avoid threshold (${threshold})`
            : 'No structuring pattern detected',
          details: {
            amount,
            threshold,
            ratioToThreshold: ratioToThreshold.toFixed(2),
            jurisdiction: ctx.jurisdiction,
          },
        };
      },
    },
    {
      id: 'PAT002',
      name: 'Multiple Payment Methods',
      description: 'Detects use of multiple payment methods in short timeframe',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const uniqueMethods = ctx.history.uniquePaymentMethods || 1;
        const threshold = 4;
        const triggered = uniqueMethods >= threshold;

        return {
          ruleId: 'PAT002',
          ruleName: 'Multiple Payment Methods',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 25 : 0,
          reason: triggered
            ? `Using ${uniqueMethods} different payment methods`
            : 'Payment method usage normal',
          details: {
            uniquePaymentMethods: uniqueMethods,
            threshold,
            currentMethod: ctx.transaction.method,
          },
        };
      },
    },
    {
      id: 'PAT003',
      name: 'Round Amount Detection',
      description: 'Detects suspiciously round transaction amounts',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const amount = ctx.transaction.amount;
        const config = getJurisdictionConfig(ctx.jurisdiction);

        // Check if amount is a round number above threshold
        const isRound = amount % 500 === 0 || amount % 1000 === 0;
        const isLarge = amount >= config.aml.reportingThreshold * 0.5;
        const triggered = isRound && isLarge;

        return {
          ruleId: 'PAT003',
          ruleName: 'Round Amount Detection',
          triggered,
          severity: triggered ? 'LOW' : 'LOW',
          score: triggered ? 10 : 0,
          reason: triggered
            ? `Large round amount detected (${amount})`
            : 'No suspicious round amount pattern',
          details: {
            amount,
            isRound,
            isLarge,
          },
        };
      },
    },
    {
      id: 'PAT004',
      name: 'Unusual Transaction Time',
      description: 'Detects transactions at unusual hours',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const hour = ctx.transaction.timestamp.getUTCHours();
        const isUnusualHour = hour >= 2 && hour <= 5;
        const isLarge = ctx.transaction.amount >= 1000;
        const triggered = isUnusualHour && isLarge;

        return {
          ruleId: 'PAT004',
          ruleName: 'Unusual Transaction Time',
          triggered,
          severity: triggered ? 'LOW' : 'LOW',
          score: triggered ? 15 : 0,
          reason: triggered
            ? `Large transaction at unusual hour (${hour}:00 UTC)`
            : 'Transaction time within normal range',
          details: {
            hour,
            amount: ctx.transaction.amount,
            isUnusualHour,
          },
        };
      },
    },
    {
      id: 'PAT005',
      name: 'Dormant Account Activity',
      description: 'Sudden activity on previously dormant accounts',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        // Account older than 90 days with low historical activity
        const isOldAccount = ctx.player.accountAge > 90;
        const lowHistoricalActivity =
          ctx.player.totalDeposits + ctx.player.totalWithdrawals < 500;
        const currentLargeTransaction = ctx.transaction.amount >= 500;
        const triggered = isOldAccount && lowHistoricalActivity && currentLargeTransaction;

        return {
          ruleId: 'PAT005',
          ruleName: 'Dormant Account Activity',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 30 : 0,
          reason: triggered
            ? 'Sudden activity on previously dormant account'
            : 'Account activity pattern normal',
          details: {
            accountAge: ctx.player.accountAge,
            historicalTotal: ctx.player.totalDeposits + ctx.player.totalWithdrawals,
            currentTransaction: ctx.transaction.amount,
          },
        };
      },
    },
    {
      id: 'PAT006',
      name: 'High-Risk Country',
      description: 'Transaction from high-risk jurisdiction',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const highRiskCountries = [
          'AF', 'BY', 'CF', 'CU', 'CD', 'IR', 'IQ', 'LY', 'ML', 'MM',
          'NI', 'KP', 'RU', 'SO', 'SS', 'SD', 'SY', 'VE', 'YE', 'ZW',
        ];

        const playerCountry = ctx.player.country?.toUpperCase() || '';
        const triggered = highRiskCountries.includes(playerCountry);

        return {
          ruleId: 'PAT006',
          ruleName: 'High-Risk Country',
          triggered,
          severity: triggered ? 'HIGH' : 'LOW',
          score: triggered ? 40 : 0,
          reason: triggered
            ? `Transaction from high-risk country: ${playerCountry}`
            : 'Player country not on high-risk list',
          details: {
            playerCountry,
            isHighRisk: triggered,
          },
        };
      },
    },
    {
      id: 'PAT007',
      name: 'PEP Enhanced Monitoring',
      description: 'Politically Exposed Person requires enhanced monitoring',
      enabled: true,
      evaluate: async (ctx: TransactionContext): Promise<RuleResult> => {
        const isPep = ctx.player.pepStatus === 'CONFIRMED' || ctx.player.pepStatus === 'POTENTIAL';
        const isSignificantTransaction = ctx.transaction.amount >= 500;
        const triggered = isPep && isSignificantTransaction;

        return {
          ruleId: 'PAT007',
          ruleName: 'PEP Enhanced Monitoring',
          triggered,
          severity: triggered ? 'MEDIUM' : 'LOW',
          score: triggered ? 30 : 0,
          reason: triggered
            ? `PEP player with significant transaction (${ctx.transaction.amount})`
            : 'Player not PEP or transaction below threshold',
          details: {
            pepStatus: ctx.player.pepStatus,
            amount: ctx.transaction.amount,
            requiresEnhancedDueDiligence: triggered,
          },
        };
      },
    },
  ];

  /**
   * Evaluate all pattern rules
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
