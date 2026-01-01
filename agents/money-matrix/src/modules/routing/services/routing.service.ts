import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LegacyRoutingRule, RoutingStrategy } from '../entities/routing-rule.entity';
import { PaymentProvider, ProviderStatus } from '@modules/providers/entities/provider.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import Decimal from 'decimal.js';

@Injectable()
export class RoutingService {
  constructor(
    @InjectRepository(LegacyRoutingRule)
    private readonly routingRuleRepo: Repository<LegacyRoutingRule>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
  ) {}

  async selectProvider(transaction: Transaction): Promise<PaymentProvider | null> {
    // Get applicable routing rules
    const rules = await this.getApplicableRules(transaction);

    if (rules.length === 0) {
      // Fallback to default provider selection
      return this.selectDefaultProvider(transaction);
    }

    // Use first matching rule (highest priority)
    const rule = rules[0];

    // Get providers based on rule
    const providers = await this.getProvidersFromRule(rule, transaction);

    if (providers.length === 0) {
      return null;
    }

    // Select provider based on strategy
    return this.selectByStrategy(providers, rule.strategy);
  }

  async getCascadeProviders(transaction: Transaction): Promise<PaymentProvider[]> {
    const rules = await this.getApplicableRules(transaction);

    if (rules.length === 0 || !rules[0].cascadeEnabled) {
      return [];
    }

    const rule = rules[0];
    const allProviders = await this.getProvidersFromRule(rule, transaction);

    // Remove the already used provider
    return allProviders.filter(p => p.id !== transaction.providerId);
  }

  private async getApplicableRules(transaction: Transaction): Promise<LegacyRoutingRule[]> {
    const allRules = await this.routingRuleRepo.find({
      where: { isActive: true },
      order: { priority: 'ASC' },
    });

    return allRules.filter(rule => this.ruleMatches(rule, transaction));
  }

  private ruleMatches(rule: LegacyRoutingRule, transaction: Transaction): boolean {
    const { conditions } = rule;

    if (conditions.currency && !conditions.currency.includes(transaction.currency)) {
      return false;
    }

    if (conditions.paymentMethod && !conditions.paymentMethod.includes(transaction.paymentMethod)) {
      return false;
    }

    const amount = new Decimal(transaction.amount);

    if (conditions.minAmount && amount.lt(conditions.minAmount)) {
      return false;
    }

    if (conditions.maxAmount && amount.gt(conditions.maxAmount)) {
      return false;
    }

    // Add more condition checks as needed

    return true;
  }

  private async getProvidersFromRule(rule: LegacyRoutingRule, transaction: Transaction): Promise<PaymentProvider[]> {
    const providerIds = rule.providerOrder.map(p => p.providerId);

    const providers = await this.providerRepo.find({
      where: {
        id: providerIds.length > 0 ? providerIds[0] : undefined,
        isActive: true,
        status: ProviderStatus.ACTIVE,
      },
    });

    // Get all providers matching the IDs (since TypeORM find doesn't support IN directly in this format)
    const allProviders = await this.providerRepo.createQueryBuilder('provider')
      .where('provider.id IN (:...ids)', { ids: providerIds })
      .andWhere('provider.isActive = :isActive', { isActive: true })
      .andWhere('provider.status = :status', { status: ProviderStatus.ACTIVE })
      .getMany();

    // Filter by currency support
    return allProviders.filter(p =>
      p.supportedCurrencies.includes(transaction.currency)
    );
  }

  private async selectDefaultProvider(transaction: Transaction): Promise<PaymentProvider | null> {
    const providers = await this.providerRepo.find({
      where: {
        isActive: true,
        status: ProviderStatus.ACTIVE,
      },
      order: {
        priority: 'ASC',
        successRate: 'DESC',
      },
    });

    const suitable = providers.filter(p =>
      p.supportedCurrencies.includes(transaction.currency)
    );

    return suitable.length > 0 ? suitable[0] : null;
  }

  private selectByStrategy(providers: PaymentProvider[], strategy: RoutingStrategy): PaymentProvider {
    switch (strategy) {
      case RoutingStrategy.COST_OPTIMIZATION:
        return this.selectByCost(providers);

      case RoutingStrategy.SUCCESS_RATE:
        return this.selectBySuccessRate(providers);

      case RoutingStrategy.SPEED:
        return this.selectBySpeed(providers);

      case RoutingStrategy.BALANCED:
        return this.selectBalanced(providers);

      default:
        return providers[0];
    }
  }

  private selectByCost(providers: PaymentProvider[]): PaymentProvider {
    return providers.reduce((best, current) => {
      const bestFee = new Decimal(best.depositFeePercent).plus(best.depositFeeFixed);
      const currentFee = new Decimal(current.depositFeePercent).plus(current.depositFeeFixed);

      return currentFee.lt(bestFee) ? current : best;
    });
  }

  private selectBySuccessRate(providers: PaymentProvider[]): PaymentProvider {
    return providers.reduce((best, current) =>
      new Decimal(current.successRate).gt(best.successRate) ? current : best
    );
  }

  private selectBySpeed(providers: PaymentProvider[]): PaymentProvider {
    return providers.reduce((best, current) =>
      current.avgProcessingTime < best.avgProcessingTime ? current : best
    );
  }

  private selectBalanced(providers: PaymentProvider[]): PaymentProvider {
    // Score based on success rate (60%), cost (20%), speed (20%)
    const scores = providers.map(p => {
      const successScore = new Decimal(p.successRate).div(100).times(60).toNumber();

      const maxFee = 10; // Normalize to 10
      const fee = new Decimal(p.depositFeePercent).plus(p.depositFeeFixed).toNumber();
      const costScore = Math.max(0, (1 - fee / maxFee)) * 20;

      const maxTime = 300; // 5 minutes in seconds
      const speedScore = Math.max(0, (1 - p.avgProcessingTime / maxTime)) * 20;

      return {
        provider: p,
        score: successScore + costScore + speedScore,
      };
    });

    return scores.reduce((best, current) =>
      current.score > best.score ? current : best
    ).provider;
  }

  async createRoutingRule(data: Partial<LegacyRoutingRule>): Promise<LegacyRoutingRule> {
    const rule = this.routingRuleRepo.create(data);
    return this.routingRuleRepo.save(rule);
  }

  async updateRoutingRule(id: string, data: Partial<LegacyRoutingRule>): Promise<LegacyRoutingRule> {
    await this.routingRuleRepo.update(id, data);
    const rule = await this.routingRuleRepo.findOne({ where: { id } });
    if (!rule) {
      throw new Error(`Routing rule with id ${id} not found`);
    }
    return rule;
  }

  async deleteRoutingRule(id: string): Promise<void> {
    await this.routingRuleRepo.update(id, { isActive: false });
  }

  async getAllRoutingRules(): Promise<LegacyRoutingRule[]> {
    return this.routingRuleRepo.find({
      where: { isActive: true },
      order: { priority: 'ASC' },
    });
  }
}
