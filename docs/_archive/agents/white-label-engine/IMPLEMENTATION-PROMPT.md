# White Label Engine - Implementation Prompt

## Project Overview

**Service Name:** white-label-engine
**Tech Stack:** NestJS 10.x, TypeScript, PostgreSQL (TypeORM), Redis
**Purpose:** Multi-tenant white-label platform management for B2B iGaming operators

---

## Current State Analysis

White-label-engine has a solid foundation with core modules:

### Existing Modules
1. **TenantModule** - Core tenant management, CRUD operations
2. **ApiModule** - API key management, usage tracking
3. **HealthModule** - Health check endpoint

### Existing Entities
- `Tenant` - Core tenant with status, tier, resource limits
- `TenantConfig` - Feature flags, pricing, limits, compliance settings
- `TenantTheme` - Branding, colors, typography, layout
- `TenantDomain` - Custom domain management
- `TenantAsset` - Logo, favicon, images
- `TenantApiKey` - API key for tenant integrations
- `ApiUsage` - API call tracking

### What's Missing/Needs Completion
1. **Tenant Provisioning** - Automated setup of tenant resources
2. **Domain Routing** - Custom domain resolution and SSL
3. **Billing System** - Usage-based billing, invoicing
4. **Admin Portal** - Super-admin management interface
5. **Tenant Isolation** - Cross-service tenant context
6. **Feature Gating** - Tier-based feature access
7. **Onboarding Flow** - Self-service tenant signup
8. **Kafka Integration** - Event publishing for tenant lifecycle
9. **Production Deployment** - Dockerfile, K8s manifests

---

## Implementation Tasks

### Phase 1: Tenant Provisioning System (Priority: High)

**Goal:** Automated tenant setup across all platform services

#### 1.1 Provisioning Service

```typescript
// src/modules/provisioning/provisioning.service.ts

@Injectable()
export class ProvisioningService {
  constructor(
    private tenantService: TenantService,
    private kafkaProducer: KafkaProducerService,
    private gammatrixClient: GammatrixCoreClient,
    @InjectQueue('provisioning') private provisioningQueue: Queue,
  ) {}

  async provisionTenant(tenantId: string): Promise<ProvisioningResult> {
    const tenant = await this.tenantService.findOne(tenantId);

    if (tenant.status !== TenantStatus.PENDING) {
      throw new BadRequestException('Tenant already provisioned');
    }

    // Queue provisioning tasks
    await this.provisioningQueue.add('provision', {
      tenantId,
      steps: [
        'CREATE_DATABASE_SCHEMA',
        'CREATE_ADMIN_USER',
        'SETUP_DEFAULT_CONFIG',
        'PROVISION_PAYMENT_GATEWAY',
        'SETUP_GAME_PROVIDERS',
        'CONFIGURE_BONUS_ENGINE',
        'SETUP_AFFILIATE_PROGRAM',
        'GENERATE_API_KEYS',
        'NOTIFY_SERVICES',
      ],
    });

    return { tenantId, status: 'PROVISIONING' };
  }

  @Process('provision')
  async processProvisioning(job: Job<ProvisioningJob>) {
    const { tenantId, steps } = job.data;

    for (const step of steps) {
      try {
        await this.executeProvisioningStep(tenantId, step);
        await job.progress((steps.indexOf(step) + 1) / steps.length * 100);
      } catch (error) {
        await this.handleProvisioningError(tenantId, step, error);
        throw error;
      }
    }

    // Activate tenant
    await this.tenantService.activate(tenantId);

    // Publish tenant ready event
    await this.kafkaProducer.emit('tenant.provisioned', {
      tenantId,
      provisionedAt: new Date().toISOString(),
    });
  }

  private async executeProvisioningStep(tenantId: string, step: string) {
    switch (step) {
      case 'CREATE_DATABASE_SCHEMA':
        await this.createTenantSchema(tenantId);
        break;
      case 'CREATE_ADMIN_USER':
        await this.createTenantAdmin(tenantId);
        break;
      case 'SETUP_DEFAULT_CONFIG':
        await this.setupDefaultConfig(tenantId);
        break;
      case 'PROVISION_PAYMENT_GATEWAY':
        await this.setupPaymentGateway(tenantId);
        break;
      case 'SETUP_GAME_PROVIDERS':
        await this.setupGameProviders(tenantId);
        break;
      case 'CONFIGURE_BONUS_ENGINE':
        await this.setupBonusEngine(tenantId);
        break;
      case 'SETUP_AFFILIATE_PROGRAM':
        await this.setupAffiliateProgram(tenantId);
        break;
      case 'GENERATE_API_KEYS':
        await this.generateApiKeys(tenantId);
        break;
      case 'NOTIFY_SERVICES':
        await this.notifyAllServices(tenantId);
        break;
    }
  }

  private async createTenantAdmin(tenantId: string) {
    const tenant = await this.tenantService.findOne(tenantId);

    // Create admin user in gammatrix-core
    await this.gammatrixClient.createTenantAdmin({
      tenantId,
      email: tenant.ownerEmail,
      name: tenant.ownerName,
      role: 'TENANT_ADMIN',
    });
  }

  private async notifyAllServices(tenantId: string) {
    const tenant = await this.tenantService.findOne(tenantId);

    // Notify all microservices about new tenant
    const services = [
      'gammatrix-core',
      'money-matrix',
      'casino-engine',
      'bonus-engine',
      'partner-matrix',
    ];

    for (const service of services) {
      await this.kafkaProducer.emit(`${service}.tenant.created`, {
        tenantId,
        name: tenant.name,
        slug: tenant.slug,
        tier: tenant.tier,
        config: tenant.config,
      });
    }
  }
}
```

---

### Phase 2: Domain Routing & SSL (Priority: High)

**Goal:** Support custom domains for tenants

#### 2.1 Domain Service Enhancement

```typescript
// src/modules/tenant/domain.service.ts

@Injectable()
export class DomainService {
  constructor(
    @InjectRepository(TenantDomain)
    private domainRepo: Repository<TenantDomain>,
    private cloudflareService: CloudflareService,
    private certService: CertificateService,
  ) {}

  async addDomain(tenantId: string, domain: string): Promise<TenantDomain> {
    // Validate domain ownership
    const verified = await this.verifyDomainOwnership(domain);
    if (!verified) {
      throw new BadRequestException('Domain ownership verification failed');
    }

    // Check if domain already exists
    const existing = await this.domainRepo.findOne({ where: { domain } });
    if (existing) {
      throw new ConflictException('Domain already registered');
    }

    // Create domain record
    const tenantDomain = this.domainRepo.create({
      tenantId,
      domain,
      isPrimary: false,
      sslEnabled: false,
      verificationStatus: 'PENDING_SSL',
      verificationToken: nanoid(32),
    });

    await this.domainRepo.save(tenantDomain);

    // Queue SSL certificate provisioning
    await this.provisionSSL(tenantDomain.id);

    // Configure Cloudflare routing
    await this.cloudflareService.addDomainRouting(domain, tenantId);

    return tenantDomain;
  }

  async verifyDomainOwnership(domain: string): Promise<boolean> {
    // Check DNS TXT record
    try {
      const records = await dns.promises.resolveTxt(`_nexus-verify.${domain}`);
      const verificationToken = records.flat().find(r => r.startsWith('nexus-verify='));
      return !!verificationToken;
    } catch {
      return false;
    }
  }

  async provisionSSL(domainId: string) {
    const domain = await this.domainRepo.findOne({ where: { id: domainId } });

    try {
      // Request Let's Encrypt certificate via cert-manager
      const cert = await this.certService.requestCertificate(domain.domain);

      await this.domainRepo.update(domainId, {
        sslEnabled: true,
        sslExpiresAt: cert.expiresAt,
        verificationStatus: 'VERIFIED',
      });
    } catch (error) {
      await this.domainRepo.update(domainId, {
        verificationStatus: 'SSL_FAILED',
        metadata: { sslError: error.message },
      });
    }
  }

  async resolveTenant(hostname: string): Promise<Tenant | null> {
    // Check custom domain first
    const customDomain = await this.domainRepo.findOne({
      where: { domain: hostname, verificationStatus: 'VERIFIED' },
      relations: ['tenant'],
    });

    if (customDomain) {
      return customDomain.tenant;
    }

    // Check subdomain (e.g., tenant.nexusgames.xyz)
    const subdomain = hostname.split('.')[0];
    const tenant = await this.tenantRepo.findOne({
      where: { subdomain, isActive: true },
    });

    return tenant;
  }
}
```

#### 2.2 Tenant Resolution Middleware

```typescript
// src/middleware/tenant-resolver.middleware.ts

@Injectable()
export class TenantResolverMiddleware implements NestMiddleware {
  constructor(
    private domainService: DomainService,
    private tenantService: TenantService,
  ) {}

  async use(req: Request, res: Response, next: NextFunction) {
    const hostname = req.hostname;

    // Try to resolve tenant from hostname
    const tenant = await this.domainService.resolveTenant(hostname);

    if (!tenant) {
      // Check for tenant header (for API calls)
      const tenantId = req.headers['x-tenant-id'] as string;
      if (tenantId) {
        req['tenant'] = await this.tenantService.findOne(tenantId);
      }
    } else {
      req['tenant'] = tenant;
    }

    if (!req['tenant']) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    // Attach tenant context to request
    req['tenantId'] = req['tenant'].id;

    next();
  }
}
```

---

### Phase 3: Billing System (Priority: High)

**Goal:** Usage-based billing with Stripe integration

#### 3.1 Billing Entities

```typescript
// src/modules/billing/entities/subscription.entity.ts

@Entity('subscriptions')
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'enum', enum: TenantTier })
  tier: TenantTier;

  @Column({ type: 'enum', enum: SubscriptionStatus })
  status: SubscriptionStatus;

  @Column({ name: 'stripe_subscription_id', nullable: true })
  stripeSubscriptionId: string;

  @Column({ name: 'stripe_customer_id', nullable: true })
  stripeCustomerId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  monthlyPrice: number;

  @Column({ type: 'timestamp', name: 'current_period_start' })
  currentPeriodStart: Date;

  @Column({ type: 'timestamp', name: 'current_period_end' })
  currentPeriodEnd: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'trial_end' })
  trialEnd: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'cancelled_at' })
  cancelledAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Tenant)
  @JoinColumn({ name: 'tenant_id' })
  tenant: Tenant;
}

// src/modules/billing/entities/invoice.entity.ts

@Entity('invoices')
export class Invoice {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'subscription_id' })
  subscriptionId: string;

  @Column({ name: 'invoice_number', unique: true })
  invoiceNumber: string;

  @Column({ type: 'enum', enum: InvoiceStatus })
  status: InvoiceStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  subtotal: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  tax: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total: number;

  @Column({ type: 'jsonb', name: 'line_items' })
  lineItems: {
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }[];

  @Column({ type: 'timestamp', name: 'due_date' })
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'paid_at' })
  paidAt: Date;

  @Column({ name: 'stripe_invoice_id', nullable: true })
  stripeInvoiceId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
```

#### 3.2 Billing Service

```typescript
// src/modules/billing/billing.service.ts

@Injectable()
export class BillingService {
  private stripe: Stripe;

  constructor(
    @InjectRepository(Subscription)
    private subscriptionRepo: Repository<Subscription>,
    @InjectRepository(Invoice)
    private invoiceRepo: Repository<Invoice>,
    @InjectRepository(UsageRecord)
    private usageRepo: Repository<UsageRecord>,
    private config: ConfigService,
  ) {
    this.stripe = new Stripe(config.get('STRIPE_SECRET_KEY'), {
      apiVersion: '2023-10-16',
    });
  }

  async createSubscription(
    tenantId: string,
    tier: TenantTier,
    paymentMethodId: string,
  ): Promise<Subscription> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });

    // Create or get Stripe customer
    let stripeCustomerId = tenant.metadata?.stripeCustomerId;
    if (!stripeCustomerId) {
      const customer = await this.stripe.customers.create({
        email: tenant.billingEmail || tenant.ownerEmail,
        name: tenant.companyName || tenant.name,
        metadata: { tenantId },
      });
      stripeCustomerId = customer.id;
    }

    // Attach payment method
    await this.stripe.paymentMethods.attach(paymentMethodId, {
      customer: stripeCustomerId,
    });

    await this.stripe.customers.update(stripeCustomerId, {
      invoice_settings: { default_payment_method: paymentMethodId },
    });

    // Create subscription
    const priceId = this.getTierPriceId(tier);
    const stripeSubscription = await this.stripe.subscriptions.create({
      customer: stripeCustomerId,
      items: [{ price: priceId }],
      trial_period_days: tier === TenantTier.FREE ? 0 : 14,
      metadata: { tenantId },
    });

    // Save subscription
    const subscription = this.subscriptionRepo.create({
      tenantId,
      tier,
      status: 'ACTIVE',
      stripeSubscriptionId: stripeSubscription.id,
      stripeCustomerId,
      monthlyPrice: this.getTierPrice(tier),
      currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
      currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
      trialEnd: stripeSubscription.trial_end
        ? new Date(stripeSubscription.trial_end * 1000)
        : null,
    });

    await this.subscriptionRepo.save(subscription);

    // Update tenant tier
    await this.tenantRepo.update(tenantId, { tier });

    return subscription;
  }

  async recordUsage(tenantId: string, metric: string, quantity: number) {
    await this.usageRepo.insert({
      tenantId,
      metric,
      quantity,
      recordedAt: new Date(),
    });

    // Check if usage exceeds tier limits
    await this.checkUsageLimits(tenantId, metric);
  }

  async getUsageReport(tenantId: string, period: string) {
    const { startDate, endDate } = this.getPeriodDates(period);

    const usage = await this.usageRepo
      .createQueryBuilder('u')
      .select('u.metric', 'metric')
      .addSelect('SUM(u.quantity)', 'total')
      .where('u.tenantId = :tenantId', { tenantId })
      .andWhere('u.recordedAt BETWEEN :start AND :end', {
        start: startDate,
        end: endDate,
      })
      .groupBy('u.metric')
      .getRawMany();

    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    const limits = tenant.resourceLimits;

    return {
      period,
      usage: usage.map(u => ({
        metric: u.metric,
        used: parseInt(u.total),
        limit: limits[u.metric] || -1,
        percentage: limits[u.metric] > 0
          ? (parseInt(u.total) / limits[u.metric]) * 100
          : 0,
      })),
    };
  }

  async generateInvoice(subscriptionId: string, period: { start: Date; end: Date }) {
    const subscription = await this.subscriptionRepo.findOne({
      where: { id: subscriptionId },
      relations: ['tenant'],
    });

    const usageCharges = await this.calculateUsageCharges(
      subscription.tenantId,
      period,
    );

    const lineItems = [
      {
        description: `${subscription.tier} Plan - Monthly`,
        quantity: 1,
        unitPrice: subscription.monthlyPrice,
        amount: subscription.monthlyPrice,
      },
      ...usageCharges,
    ];

    const subtotal = lineItems.reduce((sum, item) => sum + item.amount, 0);
    const tax = subtotal * 0.1; // 10% tax - configure per jurisdiction
    const total = subtotal + tax;

    const invoice = this.invoiceRepo.create({
      tenantId: subscription.tenantId,
      subscriptionId,
      invoiceNumber: `INV-${Date.now()}`,
      status: 'PENDING',
      subtotal,
      tax,
      total,
      lineItems,
      dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
    });

    return this.invoiceRepo.save(invoice);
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
}
```

---

### Phase 4: Feature Gating (Priority: Medium)

**Goal:** Control feature access based on tenant tier

```typescript
// src/modules/tenant/feature-gate.service.ts

@Injectable()
export class FeatureGateService {
  constructor(
    @InjectRepository(TenantConfig)
    private configRepo: Repository<TenantConfig>,
  ) {}

  async checkFeature(tenantId: string, feature: string): Promise<boolean> {
    const config = await this.configRepo.findOne({
      where: { tenantId },
    });

    if (!config) return false;

    return config.featureFlags[feature] === true;
  }

  async checkResourceLimit(
    tenantId: string,
    resource: string,
    currentUsage: number,
  ): Promise<{ allowed: boolean; limit: number; used: number }> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });

    const limit = tenant.resourceLimits[resource];

    // -1 means unlimited
    if (limit === -1) {
      return { allowed: true, limit: -1, used: currentUsage };
    }

    return {
      allowed: currentUsage < limit,
      limit,
      used: currentUsage,
    };
  }

  async getAvailableFeatures(tenantId: string): Promise<string[]> {
    const config = await this.configRepo.findOne({
      where: { tenantId },
    });

    if (!config) return [];

    return Object.entries(config.featureFlags)
      .filter(([_, enabled]) => enabled)
      .map(([feature]) => feature);
  }
}

// Feature guard decorator
export const RequireFeature = (feature: string) => {
  return SetMetadata('required_feature', feature);
};

// Feature guard
@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private reflector: Reflector,
    private featureGate: FeatureGateService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredFeature = this.reflector.get<string>(
      'required_feature',
      context.getHandler(),
    );

    if (!requiredFeature) return true;

    const request = context.switchToHttp().getRequest();
    const tenantId = request.tenantId;

    if (!tenantId) return false;

    return this.featureGate.checkFeature(tenantId, requiredFeature);
  }
}
```

---

### Phase 5: Admin Portal API (Priority: Medium)

**Goal:** Super-admin management interface

```typescript
// src/modules/admin/admin.controller.ts

@Controller('admin')
@ApiTags('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  @Get('dashboard')
  async getDashboard() {
    return {
      tenants: {
        total: await this.tenantService.count(),
        active: await this.tenantService.countByStatus(TenantStatus.ACTIVE),
        pending: await this.tenantService.countByStatus(TenantStatus.PENDING),
        suspended: await this.tenantService.countByStatus(TenantStatus.SUSPENDED),
      },
      revenue: {
        mrr: await this.billingService.getMRR(),
        arr: await this.billingService.getARR(),
        churnRate: await this.billingService.getChurnRate(),
      },
      usage: {
        totalPlayers: await this.getTotalPlayers(),
        totalApiCalls: await this.getTotalApiCalls(),
        storageUsed: await this.getTotalStorage(),
      },
      tierDistribution: await this.tenantService.getTierDistribution(),
    };
  }

  @Get('tenants')
  async getTenants(@Query() filters: TenantFiltersDto) {
    return this.tenantService.findAll(filters);
  }

  @Get('tenants/:id')
  async getTenant(@Param('id') id: string) {
    return this.tenantService.findOne(id);
  }

  @Post('tenants/:id/provision')
  async provisionTenant(@Param('id') id: string) {
    return this.provisioningService.provisionTenant(id);
  }

  @Post('tenants/:id/suspend')
  async suspendTenant(@Param('id') id: string, @Body() dto: SuspendDto) {
    return this.tenantService.suspend(id, dto.reason);
  }

  @Post('tenants/:id/upgrade')
  async upgradeTenant(@Param('id') id: string, @Body() dto: UpgradeTierDto) {
    return this.billingService.upgradeTier(id, dto.tier);
  }

  @Get('tenants/:id/usage')
  async getTenantUsage(@Param('id') id: string, @Query('period') period: string) {
    return this.billingService.getUsageReport(id, period);
  }

  @Get('tenants/:id/invoices')
  async getTenantInvoices(@Param('id') id: string) {
    return this.billingService.getInvoices(id);
  }

  @Get('revenue/report')
  async getRevenueReport(@Query() query: RevenueReportDto) {
    return this.billingService.getRevenueReport(query);
  }
}
```

---

### Phase 6: Onboarding Flow (Priority: Medium)

**Goal:** Self-service tenant signup

```typescript
// src/modules/onboarding/onboarding.service.ts

@Injectable()
export class OnboardingService {
  constructor(
    private tenantService: TenantService,
    private billingService: BillingService,
    private provisioningService: ProvisioningService,
    private emailService: EmailService,
  ) {}

  async startOnboarding(dto: OnboardingDto): Promise<OnboardingSession> {
    // 1. Create tenant in pending state
    const tenant = await this.tenantService.create({
      name: dto.brandName,
      slug: this.generateSlug(dto.brandName),
      subdomain: this.generateSubdomain(dto.brandName),
      ownerEmail: dto.email,
      ownerName: dto.name,
      ownerPhone: dto.phone,
      companyName: dto.companyName,
      country: dto.country,
      tier: dto.selectedTier || TenantTier.STARTER,
    });

    // 2. Send verification email
    await this.emailService.sendVerificationEmail(tenant.ownerEmail, {
      tenantId: tenant.id,
      verificationToken: this.generateVerificationToken(tenant.id),
    });

    return {
      tenantId: tenant.id,
      status: 'EMAIL_VERIFICATION_REQUIRED',
      nextStep: 'VERIFY_EMAIL',
    };
  }

  async verifyEmail(tenantId: string, token: string): Promise<OnboardingSession> {
    const valid = await this.verifyToken(tenantId, token);
    if (!valid) {
      throw new BadRequestException('Invalid verification token');
    }

    return {
      tenantId,
      status: 'EMAIL_VERIFIED',
      nextStep: 'CONFIGURE_BRANDING',
    };
  }

  async configureBranding(tenantId: string, dto: BrandingDto): Promise<OnboardingSession> {
    await this.tenantService.updateTheme(tenantId, {
      brandName: dto.brandName,
      tagline: dto.tagline,
      colors: dto.colors,
      logoUrl: dto.logoUrl,
      faviconUrl: dto.faviconUrl,
    });

    return {
      tenantId,
      status: 'BRANDING_CONFIGURED',
      nextStep: 'SETUP_PAYMENT',
    };
  }

  async setupPayment(tenantId: string, dto: PaymentSetupDto): Promise<OnboardingSession> {
    const tenant = await this.tenantService.findOne(tenantId);

    if (tenant.tier !== TenantTier.FREE) {
      await this.billingService.createSubscription(
        tenantId,
        tenant.tier,
        dto.paymentMethodId,
      );
    }

    return {
      tenantId,
      status: 'PAYMENT_CONFIGURED',
      nextStep: 'PROVISION',
    };
  }

  async completeOnboarding(tenantId: string): Promise<OnboardingSession> {
    // Start provisioning
    await this.provisioningService.provisionTenant(tenantId);

    // Send welcome email
    const tenant = await this.tenantService.findOne(tenantId);
    await this.emailService.sendWelcomeEmail(tenant.ownerEmail, {
      brandName: tenant.name,
      dashboardUrl: `https://${tenant.subdomain}.nexusgames.xyz/admin`,
    });

    return {
      tenantId,
      status: 'COMPLETE',
      nextStep: null,
      dashboardUrl: `https://${tenant.subdomain}.nexusgames.xyz/admin`,
    };
  }
}
```

---

### Phase 7: Kafka Integration (Priority: Medium)

**Goal:** Publish tenant lifecycle events

```typescript
// src/shared/kafka/kafka-producer.service.ts

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private producer: Producer;

  constructor(private config: ConfigService) {}

  async emit(topic: string, message: any, key?: string): Promise<void> {
    await this.producer.send({
      topic,
      messages: [{
        key: key || message.tenantId,
        value: JSON.stringify({
          ...message,
          timestamp: new Date().toISOString(),
          source: 'white-label-engine',
        }),
      }],
    });
  }
}

// Published events
export const TenantEvents = {
  CREATED: 'tenant.created',
  PROVISIONED: 'tenant.provisioned',
  ACTIVATED: 'tenant.activated',
  SUSPENDED: 'tenant.suspended',
  TIER_UPGRADED: 'tenant.tier.upgraded',
  CONFIG_UPDATED: 'tenant.config.updated',
  DOMAIN_ADDED: 'tenant.domain.added',
  DOMAIN_VERIFIED: 'tenant.domain.verified',
  SUBSCRIPTION_CREATED: 'tenant.subscription.created',
  SUBSCRIPTION_CANCELLED: 'tenant.subscription.cancelled',
  INVOICE_GENERATED: 'tenant.invoice.generated',
  INVOICE_PAID: 'tenant.invoice.paid',
};
```

---

### Phase 8: Production Deployment (Priority: High)

#### 8.1 Dockerfile

```dockerfile
# agents/white-label-engine/Dockerfile
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:18-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package*.json ./
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

#### 8.2 Kubernetes Deployment

```yaml
# k8s/white-label-engine-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: white-label-engine
  namespace: applications
spec:
  replicas: 2
  selector:
    matchLabels:
      app: white-label-engine
  template:
    metadata:
      labels:
        app: white-label-engine
    spec:
      containers:
        - name: white-label-engine
          image: nexusgamesstaging.azurecr.io/white-label-engine:staging-latest
          ports:
            - containerPort: 3000
          env:
            - name: NODE_ENV
              value: "production"
            - name: DATABASE_HOST
              value: "postgres-wle.databases"
            - name: DATABASE_PORT
              value: "5432"
            - name: DATABASE_NAME
              value: "white_label_engine"
            - name: DATABASE_USER
              valueFrom:
                secretKeyRef:
                  name: wle-db-credentials
                  key: username
            - name: DATABASE_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: wle-db-credentials
                  key: password
            - name: REDIS_HOST
              value: "redis.databases"
            - name: KAFKA_ENABLED
              value: "true"
            - name: KAFKA_BROKERS
              value: "kafka.messaging:9092"
            - name: STRIPE_SECRET_KEY
              valueFrom:
                secretKeyRef:
                  name: wle-secrets
                  key: STRIPE_SECRET_KEY
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 30
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 5
          resources:
            requests:
              cpu: "100m"
              memory: "256Mi"
            limits:
              cpu: "500m"
              memory: "512Mi"
---
apiVersion: v1
kind: Service
metadata:
  name: white-label-engine
  namespace: applications
spec:
  selector:
    app: white-label-engine
  ports:
    - port: 3000
      targetPort: 3000
```

---

## API Reference Summary

### Tenants
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/tenants` | GET | List all tenants |
| `/tenants` | POST | Create new tenant |
| `/tenants/:id` | GET | Get tenant details |
| `/tenants/:id` | PUT | Update tenant |
| `/tenants/:id/activate` | POST | Activate tenant |
| `/tenants/:id/suspend` | POST | Suspend tenant |
| `/tenants/by-slug/:slug` | GET | Get by slug |
| `/tenants/by-subdomain/:subdomain` | GET | Get by subdomain |

### Domains
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/tenants/:id/domains` | GET | List domains |
| `/tenants/:id/domains` | POST | Add domain |
| `/tenants/:id/domains/:domainId` | DELETE | Remove domain |
| `/tenants/:id/domains/:domainId/verify` | POST | Verify domain |

### Themes
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/tenants/:id/theme` | GET | Get theme |
| `/tenants/:id/theme` | PUT | Update theme |

### Config
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/tenants/:id/config` | GET | Get config |
| `/tenants/:id/config` | PUT | Update config |
| `/tenants/:id/config/features` | GET | Get enabled features |

### Billing
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/billing/subscription` | GET | Get subscription |
| `/billing/subscription` | POST | Create subscription |
| `/billing/subscription/upgrade` | POST | Upgrade tier |
| `/billing/subscription/cancel` | POST | Cancel subscription |
| `/billing/invoices` | GET | List invoices |
| `/billing/usage` | GET | Get usage report |

### Onboarding
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/onboarding/start` | POST | Start onboarding |
| `/onboarding/verify-email` | POST | Verify email |
| `/onboarding/branding` | POST | Configure branding |
| `/onboarding/payment` | POST | Setup payment |
| `/onboarding/complete` | POST | Complete onboarding |

---

## Environment Variables

```env
# Database
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_USER=postgres
DATABASE_PASSWORD=secret
DATABASE_NAME=white_label_engine

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379

# Kafka
KAFKA_ENABLED=true
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=white-label-engine

# Stripe
STRIPE_SECRET_KEY=sk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
STRIPE_PRICE_STARTER=price_xxx
STRIPE_PRICE_PROFESSIONAL=price_xxx
STRIPE_PRICE_ENTERPRISE=price_xxx

# Cloudflare
CLOUDFLARE_API_TOKEN=xxx
CLOUDFLARE_ZONE_ID=xxx

# Email
SMTP_HOST=smtp.sendgrid.net
SMTP_USER=apikey
SMTP_PASSWORD=xxx
EMAIL_FROM=noreply@nexusgames.xyz
```

---

## Testing Checklist

- [ ] Tenant creation and CRUD
- [ ] Theme customization
- [ ] Config feature flags
- [ ] Domain addition and verification
- [ ] SSL certificate provisioning
- [ ] Tenant resolution from hostname
- [ ] Subscription creation with Stripe
- [ ] Tier upgrade/downgrade
- [ ] Usage tracking and limits
- [ ] Invoice generation
- [ ] Onboarding flow complete
- [ ] Provisioning workflow
- [ ] Kafka event publishing
- [ ] Feature gate enforcement

---

## Success Criteria

1. **Multi-tenancy:** Complete tenant isolation across all services
2. **Self-service:** Tenants can onboard without manual intervention
3. **Billing:** Accurate usage tracking and Stripe integration
4. **Branding:** Full customization of look and feel
5. **Domains:** Custom domains with automatic SSL
