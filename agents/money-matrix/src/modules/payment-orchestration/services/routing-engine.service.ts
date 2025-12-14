import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PaymentProvider, ProviderStatus } from '@modules/providers/entities/provider.entity';
import { RoutingRule, RuleConditionType, RuleAction } from '../entities/routing-rule.entity';
import { RoutingDecision } from '../entities/routing-decision.entity';
import { HealthMetricsService } from '@modules/provider-health/services/health-metrics.service';
import { CircuitBreakerService } from '@modules/provider-health/services/circuit-breaker.service';
import { CircuitState } from '@modules/provider-health/entities/circuit-breaker-state.entity';
import { ProviderSelection, RoutingDecisionReason } from '../types';
import Decimal from 'decimal.js';

interface RoutingContext {
  amount: number;
  currency: string;
  country: string;
  paymentMethod: string;
  tenantId: string;
  playerId: string;
  transactionId: string;
  transactionType: 'deposit' | 'withdrawal';
  playerTier?: string;
}

interface ScoredProvider {
  provider: PaymentProvider;
  score: number;
  successRate: number;
  avgResponseTime: number;
  totalFee: number;
  reasons: RoutingDecisionReason[];
  weights: Record<string, number>;
}

@Injectable()
export class RoutingEngineService {
  private readonly logger = new Logger(RoutingEngineService.name);

  constructor(
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    @InjectRepository(RoutingRule)
    private readonly ruleRepo: Repository<RoutingRule>,
    @InjectRepository(RoutingDecision)
    private readonly decisionRepo: Repository<RoutingDecision>,
    private readonly healthMetrics: HealthMetricsService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  /**
   * Select optimal provider for a transaction
   */
  async selectProvider(context: RoutingContext): Promise<ProviderSelection> {
    const startTime = Date.now();

    this.logger.log(
      `Selecting provider for ${context.transactionType} - ${context.amount} ${context.currency} via ${context.paymentMethod}`,
    );

    // Get eligible providers
    const eligibleProviders = await this.getEligibleProviders(context);

    if (eligibleProviders.length === 0) {
      throw new Error('No eligible providers found for this transaction');
    }

    this.logger.log(`Found ${eligibleProviders.length} eligible providers`);

    // Get active routing rules
    const rules = await this.getActiveRules(context.tenantId, context.transactionType);

    // Score each provider
    const scoredProviders = await this.scoreProviders(eligibleProviders, context, rules);

    // Sort by score (highest first)
    scoredProviders.sort((a, b) => b.score - a.score);

    const selected = scoredProviders[0];
    const fallbackProviders = scoredProviders
      .slice(1, 4)
      .map((p) => p.provider.code);

    const selection: ProviderSelection = {
      provider: selected.provider.code,
      providerId: selected.provider.id,
      priority: 1,
      score: selected.score,
      successRate: selected.successRate,
      avgProcessingTime: selected.avgResponseTime,
      fees: {
        fixed: parseFloat(
          context.transactionType === 'deposit'
            ? selected.provider.depositFeeFixed
            : selected.provider.withdrawalFeeFixed,
        ),
        percentage: parseFloat(
          context.transactionType === 'deposit'
            ? selected.provider.depositFeePercent
            : selected.provider.withdrawalFeePercent,
        ),
      },
      fallbackProviders,
      reason: selected.reasons[0] || 'HIGHEST_SUCCESS_RATE',
    };

    // Save routing decision for audit
    await this.saveRoutingDecision(context, scoredProviders, selection, startTime);

    this.logger.log(
      `Selected provider: ${selected.provider.code} (score: ${selected.score.toFixed(2)})`,
    );

    return selection;
  }

  /**
   * Get eligible providers based on transaction context
   *
   * NOTE: Providers are globally scoped across all tenants (not tenant-isolated).
   * This is by design as payment providers are shared infrastructure.
   * Tenant isolation is enforced at the routing rule and transaction level.
   */
  private async getEligibleProviders(
    context: RoutingContext,
  ): Promise<PaymentProvider[]> {
    // Providers are globally scoped - no tenantId filter needed
    const providers = await this.providerRepo.find({
      where: {
        isActive: true,
        status: ProviderStatus.ACTIVE,
      },
      order: { priority: 'ASC' },
    });

    const eligible: PaymentProvider[] = [];

    for (const provider of providers) {
      // Check currency support
      if (!provider.supportedCurrencies.includes(context.currency)) {
        continue;
      }

      // Check country support
      if (!provider.supportedCountries.includes(context.country) &&
          !provider.supportedCountries.includes('*')) {
        continue;
      }

      // Check payment method support
      if (!provider.supportedMethods.includes(context.paymentMethod) &&
          !provider.supportedMethods.includes('*')) {
        continue;
      }

      // Check amount limits
      const minAmount = new Decimal(
        context.transactionType === 'deposit'
          ? provider.minDepositAmount
          : provider.minWithdrawalAmount,
      );
      const maxAmount = new Decimal(
        context.transactionType === 'deposit'
          ? provider.maxDepositAmount
          : provider.maxWithdrawalAmount,
      );

      if (
        new Decimal(context.amount).lessThan(minAmount) ||
        new Decimal(context.amount).greaterThan(maxAmount)
      ) {
        continue;
      }

      // Check circuit breaker state
      const circuitState = await this.circuitBreaker.getState(provider.id);
      if (circuitState.state === CircuitState.OPEN) {
        this.logger.warn(
          `Provider ${provider.code} circuit is OPEN, excluding from routing`,
        );
        continue;
      }

      // Check daily/monthly limits
      if (provider.dailyLimit) {
        const dailyLimit = new Decimal(provider.dailyLimit);
        const dailyVolume = new Decimal(provider.dailyVolume || 0);
        if (dailyVolume.plus(context.amount).greaterThan(dailyLimit)) {
          this.logger.warn(
            `Provider ${provider.code} would exceed daily limit, excluding`,
          );
          continue;
        }
      }

      eligible.push(provider);
    }

    return eligible;
  }

  /**
   * Get active routing rules for tenant
   */
  private async getActiveRules(
    tenantId: string,
    transactionType: 'deposit' | 'withdrawal',
  ): Promise<RoutingRule[]> {
    const now = new Date();

    const rules = await this.ruleRepo.find({
      where: {
        tenantId,
        isEnabled: true,
      },
      order: { priority: 'DESC' },
    });

    return rules.filter((rule) => {
      // Check transaction type
      if (
        (transactionType === 'deposit' && !rule.appliesToDeposit) ||
        (transactionType === 'withdrawal' && !rule.appliesToWithdrawal)
      ) {
        return false;
      }

      // Check validity period
      if (rule.validFrom && now < rule.validFrom) return false;
      if (rule.validUntil && now > rule.validUntil) return false;

      return true;
    });
  }

  /**
   * Score providers based on multiple factors
   */
  private async scoreProviders(
    providers: PaymentProvider[],
    context: RoutingContext,
    rules: RoutingRule[],
  ): Promise<ScoredProvider[]> {
    const scored: ScoredProvider[] = [];

    for (const provider of providers) {
      const health = await this.healthMetrics.getProviderHealth(provider.id);

      const successRate = health
        ? health.currentMetrics.successRate
        : parseFloat(provider.successRate);
      const avgResponseTime = health
        ? health.currentMetrics.avgResponseTime
        : provider.avgProcessingTime;

      // Calculate total fee
      const feePercent = parseFloat(
        context.transactionType === 'deposit'
          ? provider.depositFeePercent
          : provider.withdrawalFeePercent,
      );
      const feeFixed = parseFloat(
        context.transactionType === 'deposit'
          ? provider.depositFeeFixed
          : provider.withdrawalFeeFixed,
      );
      const totalFee = (context.amount * feePercent) / 100 + feeFixed;

      // Base weights
      const weights = {
        successRate: 0.4,
        responseTime: 0.2,
        fees: 0.2,
        priority: 0.2,
      };

      // Apply rule-based adjustments
      const { adjustedWeights, reasons } = this.applyRules(
        provider,
        context,
        rules,
        weights,
      );

      // Calculate normalized scores (0-100)
      const successRateScore = successRate;
      const responseTimeScore = Math.max(
        0,
        100 - (avgResponseTime / 50), // 5000ms = 0 score
      );
      const feeScore = Math.max(0, 100 - (totalFee / context.amount) * 100);
      const priorityScore = Math.max(0, 100 - provider.priority);

      // Weighted total score
      const score =
        successRateScore * adjustedWeights.successRate +
        responseTimeScore * adjustedWeights.responseTime +
        feeScore * adjustedWeights.fees +
        priorityScore * adjustedWeights.priority;

      scored.push({
        provider,
        score,
        successRate,
        avgResponseTime,
        totalFee,
        reasons,
        weights: adjustedWeights,
      });
    }

    return scored;
  }

  /**
   * Apply routing rules to adjust provider scoring
   */
  private applyRules(
    provider: PaymentProvider,
    context: RoutingContext,
    rules: RoutingRule[],
    baseWeights: Record<string, number>,
  ): {
    adjustedWeights: Record<string, number>;
    reasons: RoutingDecisionReason[];
  } {
    const adjustedWeights = { ...baseWeights };
    const reasons: RoutingDecisionReason[] = [];

    for (const rule of rules) {
      if (!this.doesRuleApply(rule, context)) continue;

      switch (rule.action) {
        case RuleAction.PREFER_PROVIDER:
          if (rule.actionConfig.preferredProvider === provider.code) {
            adjustedWeights.priority = 0.6; // Boost priority weight
            reasons.push('PRIMARY_PROVIDER' as RoutingDecisionReason);
          }
          break;

        case RuleAction.EXCLUDE_PROVIDER:
          if (rule.actionConfig.excludedProviders?.includes(provider.code)) {
            adjustedWeights.successRate = 0;
            adjustedWeights.responseTime = 0;
            adjustedWeights.fees = 0;
            adjustedWeights.priority = 0;
          }
          break;

        case RuleAction.SET_PRIORITY:
          if (rule.actionConfig.priorityBoost) {
            adjustedWeights.priority *= 1 + rule.actionConfig.priorityBoost / 100;
          }
          break;

        case RuleAction.APPLY_FEE_MULTIPLIER:
          if (rule.actionConfig.feeMultiplier) {
            adjustedWeights.fees *= rule.actionConfig.feeMultiplier;
          }
          break;
      }
    }

    // Add default reasons if none set
    if (reasons.length === 0) {
      if (adjustedWeights.successRate > 0.3) {
        reasons.push('HIGHEST_SUCCESS_RATE' as RoutingDecisionReason);
      }
      if (adjustedWeights.fees > 0.3) {
        reasons.push('LOWEST_FEE' as RoutingDecisionReason);
      }
      if (adjustedWeights.responseTime > 0.3) {
        reasons.push('FASTEST_PROCESSING' as RoutingDecisionReason);
      }
    }

    return { adjustedWeights, reasons };
  }

  /**
   * Check if a routing rule applies to current context
   */
  private doesRuleApply(rule: RoutingRule, context: RoutingContext): boolean {
    const config = rule.conditionConfig;

    switch (rule.conditionType) {
      case RuleConditionType.AMOUNT_RANGE:
        if (config.minAmount && context.amount < config.minAmount) return false;
        if (config.maxAmount && context.amount > config.maxAmount) return false;
        break;

      case RuleConditionType.CURRENCY:
        if (config.currencies && !config.currencies.includes(context.currency))
          return false;
        break;

      case RuleConditionType.COUNTRY:
        if (config.countries && !config.countries.includes(context.country))
          return false;
        break;

      case RuleConditionType.PAYMENT_METHOD:
        if (config.methods && !config.methods.includes(context.paymentMethod))
          return false;
        break;

      case RuleConditionType.TIME_OF_DAY:
        const now = new Date();
        const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
        if (config.timeStart && currentTime < config.timeStart) return false;
        if (config.timeEnd && currentTime > config.timeEnd) return false;
        break;

      case RuleConditionType.DAY_OF_WEEK:
        const dayOfWeek = new Date().getDay();
        if (config.daysOfWeek && !config.daysOfWeek.includes(dayOfWeek))
          return false;
        break;

      case RuleConditionType.PLAYER_TIER:
        if (
          config.playerTiers &&
          context.playerTier &&
          !config.playerTiers.includes(context.playerTier)
        ) {
          return false;
        }
        break;
    }

    return true;
  }

  /**
   * Save routing decision to database for audit trail
   */
  private async saveRoutingDecision(
    context: RoutingContext,
    scoredProviders: ScoredProvider[],
    selection: ProviderSelection,
    startTime: number,
  ): Promise<void> {
    const decision = this.decisionRepo.create({
      transactionId: context.transactionId,
      tenantId: context.tenantId,
      playerId: context.playerId,
      amount: context.amount.toString(),
      currency: context.currency,
      paymentMethod: context.paymentMethod,
      country: context.country,
      selectedProvider: selection.provider,
      selectedProviderId: selection.providerId,
      selectionScore: selection.score.toFixed(4),
      providersEvaluated: scoredProviders.map((sp) => ({
        provider: sp.provider.code,
        providerId: sp.provider.id,
        score: sp.score,
        reason: sp.reasons.join(', '),
        metrics: {
          successRate: sp.successRate,
          avgResponseTime: sp.avgResponseTime,
          fee: sp.totalFee,
        },
      })),
      fallbackProviders: selection.fallbackProviders,
      routingRulesApplied: scoredProviders[0].reasons,
      decisionReasons: scoredProviders[0].reasons.map((reason) => ({
        reason,
        weight: scoredProviders[0].weights.successRate || 0,
        impact: 'high',
      })),
      executionTimeMs: Date.now() - startTime,
      wasFallback: false,
    });

    await this.decisionRepo.save(decision);

    this.logger.log(
      `Routing decision saved for transaction ${context.transactionId}`,
    );
  }

  /**
   * Get routing decisions for a tenant (analytics)
   */
  async getRoutingDecisions(
    tenantId: string,
    limit: number = 100,
  ): Promise<RoutingDecision[]> {
    return this.decisionRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
