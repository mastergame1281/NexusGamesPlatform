import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { Subscription, SubscriptionStatus } from './entities/subscription.entity';
import { Invoice, InvoiceStatus, LineItem } from './entities/invoice.entity';
import { UsageRecord } from './entities/usage-record.entity';
import { Tenant, TenantTier } from '../tenant/entities/tenant.entity';
import { KafkaProducerService, TenantEvents } from '../../shared/kafka/kafka-producer.service';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);
  private stripe: Stripe | null = null;

  constructor(
    @InjectRepository(Subscription)
    private subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Invoice)
    private invoiceRepo: Repository<Invoice>,
    @InjectRepository(UsageRecord)
    private usageRepo: Repository<UsageRecord>,
    @InjectRepository(Tenant)
    private tenantRepo: Repository<Tenant>,
    private config: ConfigService,
    private kafkaProducer: KafkaProducerService,
  ) {
    const stripeKey = this.config.get<string>('STRIPE_SECRET_KEY');
    if (stripeKey) {
      this.stripe = new Stripe(stripeKey);
    }
  }

  async createSubscription(
    tenantId: string,
    tier: TenantTier,
    paymentMethodId?: string,
  ): Promise<Subscription> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new BadRequestException('Tenant not found');
    }

    let stripeCustomerId = tenant.metadata?.stripeCustomerId;
    let stripeSubscriptionId: string | null = null;

    if (this.stripe && paymentMethodId) {
      // Create or get Stripe customer
      if (!stripeCustomerId) {
        const customer = await this.stripe.customers.create({
          email: tenant.billingEmail || tenant.ownerEmail,
          name: tenant.companyName || tenant.name,
          metadata: { tenantId },
        });
        stripeCustomerId = customer.id;

        // Save Stripe customer ID
        await this.tenantRepo.update(tenantId, {
          metadata: { ...tenant.metadata, stripeCustomerId },
        });
      }

      // Attach payment method
      await this.stripe.paymentMethods.attach(paymentMethodId, {
        customer: stripeCustomerId,
      });

      await this.stripe.customers.update(stripeCustomerId, {
        invoice_settings: { default_payment_method: paymentMethodId },
      });

      // Create Stripe subscription
      const priceId = this.getTierPriceId(tier);
      if (priceId) {
        const stripeSubscription = await this.stripe.subscriptions.create({
          customer: stripeCustomerId,
          items: [{ price: priceId }],
          trial_period_days: tier === TenantTier.FREE ? 0 : 14,
          metadata: { tenantId },
        });
        stripeSubscriptionId = stripeSubscription.id;
      }
    }

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const subscription = this.subscriptionRepo.create({
      tenantId,
      tier,
      status: SubscriptionStatus.ACTIVE,
      stripeSubscriptionId,
      stripeCustomerId,
      monthlyPrice: this.getTierPrice(tier),
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      trialEnd: tier !== TenantTier.FREE ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) : null,
    });

    await this.subscriptionRepo.save(subscription);

    // Update tenant tier
    await this.tenantRepo.update(tenantId, { tier });

    await this.kafkaProducer.emit(TenantEvents.SUBSCRIPTION_CREATED, {
      tenantId,
      tier,
      subscriptionId: subscription.id,
    });

    return subscription;
  }

  async getSubscription(tenantId: string): Promise<Subscription | null> {
    return this.subscriptionRepo.findOne({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async upgradeTier(tenantId: string, newTier: TenantTier): Promise<Subscription> {
    const subscription = await this.getSubscription(tenantId);
    if (!subscription) {
      throw new BadRequestException('No active subscription');
    }

    const oldTier = subscription.tier;
    subscription.tier = newTier;
    subscription.monthlyPrice = this.getTierPrice(newTier);

    await this.subscriptionRepo.save(subscription);
    await this.tenantRepo.update(tenantId, { tier: newTier });

    // Update Stripe subscription if exists
    if (this.stripe && subscription.stripeSubscriptionId) {
      const priceId = this.getTierPriceId(newTier);
      if (priceId) {
        const stripeSubscription = await this.stripe.subscriptions.retrieve(subscription.stripeSubscriptionId);
        await this.stripe.subscriptions.update(subscription.stripeSubscriptionId, {
          items: [{ id: stripeSubscription.items.data[0].id, price: priceId }],
          proration_behavior: 'create_prorations',
        });
      }
    }

    await this.kafkaProducer.emit(TenantEvents.TIER_UPGRADED, {
      tenantId,
      oldTier,
      newTier,
    });

    return subscription;
  }

  async cancelSubscription(tenantId: string): Promise<Subscription> {
    const subscription = await this.getSubscription(tenantId);
    if (!subscription) {
      throw new BadRequestException('No active subscription');
    }

    subscription.status = SubscriptionStatus.CANCELLED;
    subscription.cancelledAt = new Date();

    await this.subscriptionRepo.save(subscription);

    // Cancel Stripe subscription
    if (this.stripe && subscription.stripeSubscriptionId) {
      await this.stripe.subscriptions.cancel(subscription.stripeSubscriptionId);
    }

    await this.kafkaProducer.emit(TenantEvents.SUBSCRIPTION_CANCELLED, {
      tenantId,
      subscriptionId: subscription.id,
    });

    return subscription;
  }

  async recordUsage(tenantId: string, metric: string, quantity: number): Promise<void> {
    await this.usageRepo.insert({
      tenantId,
      metric,
      quantity,
      recordedAt: new Date(),
    });

    await this.checkUsageLimits(tenantId, metric);
  }

  private async checkUsageLimits(tenantId: string, metric: string): Promise<void> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) return;

    const limit = tenant.resourceLimits?.[metric];
    if (!limit || limit === -1) return; // No limit or unlimited

    const usage = await this.getCurrentMonthUsage(tenantId, metric);
    if (usage >= limit * 0.9) {
      this.logger.warn(`Tenant ${tenantId} approaching ${metric} limit: ${usage}/${limit}`);
    }
  }

  private async getCurrentMonthUsage(tenantId: string, metric: string): Promise<number> {
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const result = await this.usageRepo
      .createQueryBuilder('u')
      .select('SUM(u.quantity)', 'total')
      .where('u.tenantId = :tenantId', { tenantId })
      .andWhere('u.metric = :metric', { metric })
      .andWhere('u.recordedAt >= :start', { start: startOfMonth })
      .getRawOne();

    return parseInt(result?.total || '0');
  }

  async getUsageReport(tenantId: string, period: string = 'current_month') {
    const { startDate, endDate } = this.getPeriodDates(period);

    const usage = await this.usageRepo
      .createQueryBuilder('u')
      .select('u.metric', 'metric')
      .addSelect('SUM(u.quantity)', 'total')
      .where('u.tenantId = :tenantId', { tenantId })
      .andWhere('u.recordedAt BETWEEN :start AND :end', { start: startDate, end: endDate })
      .groupBy('u.metric')
      .getRawMany();

    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const limits = tenant?.resourceLimits || {};

    return {
      period,
      startDate,
      endDate,
      usage: usage.map(u => ({
        metric: u.metric,
        used: parseInt(u.total),
        limit: limits[u.metric] ?? -1,
        percentage: limits[u.metric] > 0 ? (parseInt(u.total) / limits[u.metric]) * 100 : 0,
      })),
    };
  }

  async generateInvoice(tenantId: string): Promise<Invoice> {
    const subscription = await this.getSubscription(tenantId);
    if (!subscription) {
      throw new BadRequestException('No active subscription');
    }

    const period = {
      start: subscription.currentPeriodStart,
      end: subscription.currentPeriodEnd,
    };

    const usageCharges = await this.calculateUsageCharges(tenantId, period);

    const lineItems: LineItem[] = [
      {
        description: `${subscription.tier} Plan - Monthly`,
        quantity: 1,
        unitPrice: Number(subscription.monthlyPrice),
        amount: Number(subscription.monthlyPrice),
      },
      ...usageCharges,
    ];

    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const tax = subtotal * 0.1; // 10% tax
    const total = subtotal + tax;

    const invoice = this.invoiceRepo.create({
      tenantId,
      subscriptionId: subscription.id,
      invoiceNumber: `INV-${Date.now()}`,
      status: InvoiceStatus.PENDING,
      subtotal,
      tax,
      total,
      lineItems,
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    await this.invoiceRepo.save(invoice);

    await this.kafkaProducer.emit(TenantEvents.INVOICE_GENERATED, {
      tenantId,
      invoiceId: invoice.id,
      total,
    });

    return invoice;
  }

  async getInvoices(tenantId: string): Promise<Invoice[]> {
    return this.invoiceRepo.find({
      where: { tenantId },
      order: { createdAt: 'DESC' },
    });
  }

  async markInvoicePaid(invoiceId: string): Promise<Invoice> {
    const invoice = await this.invoiceRepo.findOne({ where: { id: invoiceId } });
    if (!invoice) {
      throw new BadRequestException('Invoice not found');
    }

    invoice.status = InvoiceStatus.PAID;
    invoice.paidAt = new Date();

    await this.invoiceRepo.save(invoice);

    await this.kafkaProducer.emit(TenantEvents.INVOICE_PAID, {
      tenantId: invoice.tenantId,
      invoiceId: invoice.id,
    });

    return invoice;
  }

  // Revenue metrics for admin dashboard
  async getMRR(): Promise<number> {
    const result = await this.subscriptionRepo
      .createQueryBuilder('s')
      .select('SUM(s.monthlyPrice)', 'mrr')
      .where('s.status = :status', { status: SubscriptionStatus.ACTIVE })
      .getRawOne();

    return parseFloat(result?.mrr || '0');
  }

  async getARR(): Promise<number> {
    return (await this.getMRR()) * 12;
  }

  async getChurnRate(): Promise<number> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [cancelled, total] = await Promise.all([
      this.subscriptionRepo.count({
        where: {
          status: SubscriptionStatus.CANCELLED,
          cancelledAt: Between(thirtyDaysAgo, new Date()),
        },
      }),
      this.subscriptionRepo.count(),
    ]);

    return total > 0 ? (cancelled / total) * 100 : 0;
  }

  private async calculateUsageCharges(
    tenantId: string,
    period: { start: Date; end: Date },
  ): Promise<LineItem[]> {
    // Implement overage billing logic here
    return [];
  }

  private getPeriodDates(period: string): { startDate: Date; endDate: Date } {
    const now = new Date();
    let startDate: Date;
    let endDate: Date = new Date();

    switch (period) {
      case 'current_month':
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
        break;
      case 'last_month':
        startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        endDate = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case 'last_30_days':
        startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    return { startDate, endDate };
  }

  private getTierPrice(tier: TenantTier): number {
    const prices = {
      [TenantTier.FREE]: 0,
      [TenantTier.STARTER]: 299,
      [TenantTier.PROFESSIONAL]: 999,
      [TenantTier.ENTERPRISE]: 2999,
    };
    return prices[tier];
  }

  private getTierPriceId(tier: TenantTier): string | null {
    const priceIds = {
      [TenantTier.FREE]: null,
      [TenantTier.STARTER]: this.config.get<string>('STRIPE_PRICE_STARTER'),
      [TenantTier.PROFESSIONAL]: this.config.get<string>('STRIPE_PRICE_PROFESSIONAL'),
      [TenantTier.ENTERPRISE]: this.config.get<string>('STRIPE_PRICE_ENTERPRISE'),
    };
    return priceIds[tier] || null;
  }
}
