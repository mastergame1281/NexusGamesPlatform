# Partner Matrix - Implementation Prompt

## Project Overview

**Service Name:** partner-matrix
**Tech Stack:** NestJS 10.x, TypeScript, PostgreSQL (Prisma), Redis, Bull Queue
**Purpose:** Comprehensive affiliate and agent management system for the Nexus Games iGaming platform

---

## Current State Analysis

Partner-matrix has a well-structured foundation with 10 modules:

### Existing Modules
1. **AffiliateModule** - Affiliate registration, management, KYC, hierarchy
2. **AgentModule** - Agent/Master Agent credit system
3. **TrackingModule** - Click, impression, registration, deposit tracking
4. **CommissionModule** - Revenue share, CPA, hybrid commission calculations
5. **MarketingModule** - Banners, landing pages, tracking links
6. **ReportingModule** - Dashboard, analytics, reports
7. **PaymentModule** - Affiliate payouts
8. **CommunicationModule** - Messages, notifications
9. **FraudModule** - Fraud detection and logging
10. **IntegrationModule** - Gammatrix/Casino integrations

### What's Missing/Needs Completion
1. **Kafka Integration** - Event-driven communication with gammatrix-core
2. **Authentication** - JWT-based affiliate login and API key auth
3. **Real-time Statistics** - Live player activity, revenue tracking
4. **Postback System** - S2S callbacks for conversions
5. **Multi-tier Commission** - Complex sub-affiliate calculations
6. **Payment Processing** - Integration with money-matrix for payouts
7. **Admin Dashboard API** - Backend operations management
8. **Production Deployment** - Dockerfile, K8s manifests

---

## Implementation Tasks

### Phase 1: Kafka Integration (Priority: High)

**Goal:** Enable real-time event processing from gammatrix-core and casino-engine

#### 1.1 Create Kafka Module

```
src/shared/kafka/
├── kafka.module.ts
├── kafka-producer.service.ts
├── kafka-consumer.service.ts
└── events/
    ├── player-events.ts
    ├── transaction-events.ts
    └── commission-events.ts
```

**Consumed Topics:**
| Topic | Source | Handler |
|-------|--------|---------|
| `gammatrix.player.registered` | gammatrix-core | Track new registration |
| `gammatrix.wallet.credited` | gammatrix-core | Track deposit for commission |
| `gammatrix.wallet.debited` | gammatrix-core | Track bet for turnover commission |
| `game.bet.placed` | casino-engine | Calculate turnover commission |
| `game.round.completed` | casino-engine | Calculate GGR commission |

**Published Topics:**
| Topic | Description |
|-------|-------------|
| `partner.commission.calculated` | Commission calculated for affiliate |
| `partner.commission.approved` | Commission approved for payout |
| `partner.payment.initiated` | Payment processing started |
| `partner.payment.completed` | Payment sent to affiliate |
| `partner.fraud.detected` | Suspicious activity detected |

#### 1.2 Event Handlers

```typescript
// src/shared/kafka/kafka-consumer.service.ts

@Injectable()
export class KafkaConsumerService implements OnModuleInit {
  constructor(
    private readonly trackingService: TrackingService,
    private readonly commissionService: CommissionService,
    private readonly fraudService: FraudService,
  ) {}

  async handlePlayerRegistered(event: PlayerRegisteredEvent) {
    // 1. Check if registration has tracking clickId
    if (!event.metadata?.clickId) return;

    // 2. Track registration conversion
    await this.trackingService.track({
      type: 'REGISTRATION',
      affiliateId: event.metadata.affiliateId,
      playerId: event.playerId,
      clickId: event.metadata.clickId,
      ip: event.registrationIp,
      userAgent: event.metadata.userAgent || '',
    });

    // 3. Check for CPA commission
    await this.commissionService.checkCpaCommission(
      event.metadata.affiliateId,
      event.playerId,
    );
  }

  async handleDepositCompleted(event: WalletCreditedEvent) {
    if (event.type !== 'DEPOSIT') return;

    // 1. Get player attribution
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    // 2. Track deposit
    await this.trackingService.track({
      type: 'DEPOSIT',
      affiliateId: attribution.affiliateId,
      playerId: event.playerId,
      ip: '',
      userAgent: '',
      data: {
        amount: event.amount,
        currency: event.currency,
        isFirstDeposit: !attribution.firstDepositDate,
      },
    });

    // 3. Check for CPA with FTD requirement
    if (!attribution.firstDepositDate) {
      await this.commissionService.checkCpaCommission(
        attribution.affiliateId,
        event.playerId,
        'FTD',
      );
    }
  }

  async handleBetPlaced(event: BetPlacedEvent) {
    // 1. Get player attribution
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    // 2. Accumulate player activity for period
    await this.commissionService.accumulateActivity(
      attribution.affiliateId,
      event.playerId,
      {
        bets: event.betAmount,
        wins: 0,
        netRevenue: event.betAmount, // Will be adjusted on win
      },
    );

    // 3. Check for fraud patterns
    await this.fraudService.checkBetPattern(event.playerId, event);
  }

  async handleGameRoundCompleted(event: GameRoundCompletedEvent) {
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId: event.playerId },
    });

    if (!attribution) return;

    // Update activity with actual GGR
    const ggr = event.betAmount - event.winAmount;
    await this.commissionService.accumulateActivity(
      attribution.affiliateId,
      event.playerId,
      {
        bets: 0,
        wins: event.winAmount,
        netRevenue: ggr,
      },
    );
  }
}
```

---

### Phase 2: Authentication System (Priority: High)

**Goal:** Secure affiliate portal and API access

#### 2.1 Create Auth Module

```
src/modules/auth/
├── auth.module.ts
├── auth.controller.ts
├── auth.service.ts
├── strategies/
│   ├── jwt.strategy.ts
│   ├── api-key.strategy.ts
│   └── local.strategy.ts
├── guards/
│   ├── jwt-auth.guard.ts
│   ├── api-key.guard.ts
│   └── roles.guard.ts
└── dto/
    ├── login.dto.ts
    └── register.dto.ts
```

```typescript
// src/modules/auth/auth.service.ts

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
  ) {}

  async validateAffiliate(email: string, password: string) {
    const affiliate = await this.prisma.affiliate.findFirst({
      where: { contactEmail: email },
    });

    if (!affiliate || !affiliate.passwordHash) {
      return null;
    }

    const valid = await bcrypt.compare(password, affiliate.passwordHash);
    if (!valid) return null;

    if (affiliate.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    return affiliate;
  }

  async login(affiliate: Affiliate) {
    const payload = {
      sub: affiliate.id,
      email: affiliate.contactEmail,
      type: affiliate.type,
      code: affiliate.code,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      refreshToken: this.jwtService.sign(payload, { expiresIn: '7d' }),
      affiliate: {
        id: affiliate.id,
        code: affiliate.code,
        companyName: affiliate.companyName,
        type: affiliate.type,
        status: affiliate.status,
      },
    };
  }

  async validateApiKey(apiKey: string) {
    return this.prisma.affiliate.findUnique({
      where: { apiKey },
    });
  }
}
```

#### 2.2 Auth Controller

```typescript
// src/modules/auth/auth.controller.ts

@Controller('auth')
@ApiTags('auth')
export class AuthController {
  @Post('login')
  async login(@Body() dto: LoginDto) {
    const affiliate = await this.authService.validateAffiliate(dto.email, dto.password);
    if (!affiliate) {
      throw new UnauthorizedException('Invalid credentials');
    }
    return this.authService.login(affiliate);
  }

  @Post('register')
  async register(@Body() dto: RegisterAffiliateDto) {
    return this.affiliateService.create(dto);
  }

  @Post('refresh')
  async refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getProfile(@Request() req) {
    return this.affiliateService.findOne(req.user.sub);
  }
}
```

---

### Phase 3: Real-time Statistics (Priority: Medium)

**Goal:** Provide live dashboard data for affiliates

#### 3.1 Statistics Service

```typescript
// src/modules/reporting/statistics.service.ts

@Injectable()
export class StatisticsService {
  constructor(
    private prisma: PrismaService,
    @InjectRedis() private redis: Redis,
  ) {}

  async getRealTimeStats(affiliateId: string): Promise<RealTimeStats> {
    // Get from Redis cache (updated by Kafka events)
    const cached = await this.redis.get(`stats:realtime:${affiliateId}`);
    if (cached) {
      return JSON.parse(cached);
    }

    // Fallback to DB calculation
    return this.calculateRealTimeStats(affiliateId);
  }

  async updateRealTimeStats(affiliateId: string, activity: PlayerActivity) {
    const key = `stats:realtime:${affiliateId}`;
    const current = await this.redis.get(key);

    const stats = current ? JSON.parse(current) : {
      clicks: 0,
      registrations: 0,
      deposits: 0,
      depositAmount: 0,
      bets: 0,
      ggr: 0,
      commission: 0,
    };

    // Update based on activity type
    if (activity.type === 'click') stats.clicks++;
    if (activity.type === 'registration') stats.registrations++;
    if (activity.type === 'deposit') {
      stats.deposits++;
      stats.depositAmount += activity.amount;
    }
    if (activity.type === 'bet') {
      stats.bets += activity.amount;
    }
    if (activity.type === 'ggr') {
      stats.ggr += activity.amount;
    }

    await this.redis.setex(key, 300, JSON.stringify(stats)); // 5 min TTL
  }

  async getDashboardStats(affiliateId: string, period: string) {
    const { startDate, endDate } = this.getPeriodDates(period);

    const [clicks, registrations, ftds, commissions] = await Promise.all([
      this.prisma.trackingClick.count({
        where: {
          affiliateId,
          timestamp: { gte: startDate, lte: endDate },
        },
      }),
      this.prisma.playerAttribution.count({
        where: {
          affiliateId,
          registrationDate: { gte: startDate, lte: endDate },
        },
      }),
      this.prisma.playerAttribution.count({
        where: {
          affiliateId,
          firstDepositDate: { gte: startDate, lte: endDate },
        },
      }),
      this.prisma.commission.aggregate({
        where: {
          affiliateId,
          calculationDate: { gte: startDate, lte: endDate },
        },
        _sum: {
          commissionAmount: true,
          grossRevenue: true,
          netRevenue: true,
        },
      }),
    ]);

    return {
      period,
      clicks,
      registrations,
      ftds,
      conversionRate: clicks > 0 ? (registrations / clicks) * 100 : 0,
      ftdRate: registrations > 0 ? (ftds / registrations) * 100 : 0,
      grossRevenue: commissions._sum.grossRevenue || 0,
      netRevenue: commissions._sum.netRevenue || 0,
      commission: commissions._sum.commissionAmount || 0,
    };
  }
}
```

---

### Phase 4: Postback System (Priority: Medium)

**Goal:** S2S callbacks for third-party tracking

```typescript
// src/modules/tracking/postback.service.ts

@Injectable()
export class PostbackService {
  constructor(
    private prisma: PrismaService,
    private httpService: HttpService,
    @InjectQueue('postback') private postbackQueue: Queue,
  ) {}

  async sendPostback(affiliateId: string, event: string, data: any) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
    });

    const postbackUrl = affiliate?.metadata?.postbackUrl;
    if (!postbackUrl) return;

    // Build postback URL with macros
    const url = this.buildPostbackUrl(postbackUrl, event, data);

    // Queue for async sending
    await this.postbackQueue.add('send', {
      affiliateId,
      url,
      event,
      data,
      attempts: 0,
    });
  }

  private buildPostbackUrl(template: string, event: string, data: any): string {
    const macros: Record<string, string> = {
      '{event}': event,
      '{click_id}': data.clickId || '',
      '{player_id}': data.playerId || '',
      '{amount}': data.amount?.toString() || '0',
      '{currency}': data.currency || 'USD',
      '{timestamp}': new Date().toISOString(),
      '{transaction_id}': data.transactionId || '',
    };

    let url = template;
    for (const [macro, value] of Object.entries(macros)) {
      url = url.replace(new RegExp(macro, 'g'), encodeURIComponent(value));
    }

    return url;
  }

  @Process('send')
  async processPostback(job: Job<PostbackJob>) {
    const { url, affiliateId, event, attempts } = job.data;

    try {
      const response = await this.httpService.axiosRef.get(url, {
        timeout: 5000,
      });

      await this.logPostback(affiliateId, event, url, 'SUCCESS', response.status);
    } catch (error) {
      await this.logPostback(affiliateId, event, url, 'FAILED', error.message);

      // Retry up to 3 times
      if (attempts < 3) {
        await this.postbackQueue.add('send', {
          ...job.data,
          attempts: attempts + 1,
        }, {
          delay: Math.pow(2, attempts) * 60000, // Exponential backoff
        });
      }
    }
  }
}
```

---

### Phase 5: Multi-tier Commission (Priority: Medium)

**Goal:** Complex commission calculations for affiliate networks

```typescript
// src/modules/commission/multi-tier.service.ts

@Injectable()
export class MultiTierCommissionService {
  constructor(
    private prisma: PrismaService,
    private commissionEngine: CommissionEngineService,
  ) {}

  async calculateNetworkCommissions(
    playerId: string,
    activity: PlayerActivity,
    period: string,
  ) {
    // Get full attribution chain
    const attribution = await this.prisma.playerAttribution.findUnique({
      where: { playerId },
      include: {
        affiliate: {
          include: { deals: { where: { isActive: true } } },
        },
      },
    });

    if (!attribution) return [];

    const commissions = [];
    const chain = attribution.attributionChain as any[];

    // Level 1: Direct affiliate (100% of configured rate)
    const directCommission = await this.calculateTierCommission(
      attribution.affiliateId,
      playerId,
      activity,
      period,
      1.0, // 100%
      1,
    );
    if (directCommission) commissions.push(directCommission);

    // Level 2+: Sub-affiliate override
    for (let i = 1; i < chain.length && i < 5; i++) {
      const tier = chain[i];
      const overrideRate = this.getOverrideRate(i + 1);

      const tierCommission = await this.calculateTierCommission(
        tier.affiliateId,
        playerId,
        activity,
        period,
        overrideRate,
        i + 1,
      );

      if (tierCommission) commissions.push(tierCommission);
    }

    return commissions;
  }

  private getOverrideRate(level: number): number {
    // Standard override rates
    const rates: Record<number, number> = {
      2: 0.10, // 10% override on sub-affiliates
      3: 0.05, // 5% on level 3
      4: 0.02, // 2% on level 4
      5: 0.01, // 1% on level 5
    };
    return rates[level] || 0;
  }

  private async calculateTierCommission(
    affiliateId: string,
    playerId: string,
    activity: PlayerActivity,
    period: string,
    multiplier: number,
    level: number,
  ) {
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
      include: { deals: { where: { isActive: true } } },
    });

    if (!affiliate || !affiliate.deals.length) return null;

    const deal = affiliate.deals[0];
    const adjustedActivity = {
      ...activity,
      netRevenue: activity.netRevenue * multiplier,
    };

    const commission = await this.commissionEngine.calculate({
      dealId: deal.id,
      affiliateId,
      playerId,
      period,
      activity: adjustedActivity,
    });

    if (commission.amount <= 0) return null;

    return {
      ...commission,
      level,
      multiplier,
      isOverride: level > 1,
    };
  }
}
```

---

### Phase 6: Payment Processing (Priority: Medium)

**Goal:** Integrate with money-matrix for affiliate payouts

```typescript
// src/modules/payment/payment-processor.service.ts

@Injectable()
export class PaymentProcessorService {
  constructor(
    private prisma: PrismaService,
    private moneyMatrixClient: MoneyMatrixClient,
    private kafkaProducer: KafkaProducerService,
    @InjectQueue('payment') private paymentQueue: Queue,
  ) {}

  async initiatePayment(affiliateId: string, period: string) {
    // 1. Get approved commissions
    const commissions = await this.prisma.commission.findMany({
      where: {
        affiliateId,
        period,
        status: 'APPROVED',
        paymentId: null,
      },
    });

    if (!commissions.length) {
      throw new BadRequestException('No approved commissions to pay');
    }

    const totalAmount = commissions.reduce(
      (sum, c) => sum + parseFloat(c.commissionAmount.toString()),
      0,
    );

    // 2. Get affiliate payment details
    const affiliate = await this.prisma.affiliate.findUnique({
      where: { id: affiliateId },
    });

    if (!affiliate?.metadata?.paymentDetails) {
      throw new BadRequestException('Payment details not configured');
    }

    // 3. Check minimum payout
    const minPayout = parseFloat(process.env.MIN_AFFILIATE_PAYOUT || '100');
    if (totalAmount < minPayout) {
      throw new BadRequestException(`Minimum payout is ${minPayout}`);
    }

    // 4. Create payment record
    const payment = await this.prisma.payment.create({
      data: {
        affiliateId,
        amount: totalAmount,
        currency: commissions[0].currency,
        paymentMethod: affiliate.metadata.paymentDetails.method,
        status: 'PENDING',
        periodStart: new Date(period.split('-')[0]),
        periodEnd: new Date(period.split('-')[1] || period.split('-')[0]),
        accountDetails: affiliate.metadata.paymentDetails,
        netAmount: totalAmount, // Fee deducted later
      },
    });

    // 5. Link commissions to payment
    await this.prisma.commission.updateMany({
      where: { id: { in: commissions.map(c => c.id) } },
      data: { paymentId: payment.id },
    });

    // 6. Queue for processing
    await this.paymentQueue.add('process', {
      paymentId: payment.id,
      affiliateId,
      amount: totalAmount,
      currency: payment.currency,
      method: payment.paymentMethod,
      accountDetails: payment.accountDetails,
    });

    // 7. Emit event
    await this.kafkaProducer.emit('partner.payment.initiated', {
      paymentId: payment.id,
      affiliateId,
      amount: totalAmount,
    });

    return payment;
  }

  @Process('process')
  async processPayment(job: Job<PaymentJob>) {
    const { paymentId, affiliateId, amount, currency, method, accountDetails } = job.data;

    try {
      // Call money-matrix payout API
      const result = await this.moneyMatrixClient.initiateWithdrawal({
        recipientType: 'AFFILIATE',
        recipientId: affiliateId,
        amount,
        currency,
        method,
        accountDetails,
        reference: paymentId,
      });

      // Update payment status
      await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'PROCESSING',
          transactionId: result.transactionId,
          processedAt: new Date(),
        },
      });

      // Emit event
      await this.kafkaProducer.emit('partner.payment.processing', {
        paymentId,
        transactionId: result.transactionId,
      });
    } catch (error) {
      await this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: 'FAILED',
          notes: error.message,
        },
      });

      await this.kafkaProducer.emit('partner.payment.failed', {
        paymentId,
        error: error.message,
      });
    }
  }
}
```

---

### Phase 7: Admin Dashboard API (Priority: Medium)

```typescript
// src/modules/admin/admin.controller.ts

@Controller('admin')
@ApiTags('admin')
@UseGuards(ServiceAuthGuard)
export class AdminController {
  @Get('dashboard')
  async getDashboard() {
    return {
      affiliates: {
        total: await this.affiliateService.count(),
        active: await this.affiliateService.countByStatus('ACTIVE'),
        pending: await this.affiliateService.countByStatus('PENDING'),
      },
      commissions: {
        pending: await this.commissionService.getPendingTotal(),
        approved: await this.commissionService.getApprovedTotal(),
        paid: await this.commissionService.getPaidTotal(),
      },
      tracking: {
        clicksToday: await this.trackingService.getClicksToday(),
        registrationsToday: await this.trackingService.getRegistrationsToday(),
        ftdsToday: await this.trackingService.getFtdsToday(),
      },
      fraud: {
        alertsToday: await this.fraudService.getAlertsToday(),
        blockedAffiliates: await this.affiliateService.countByStatus('SUSPENDED'),
      },
    };
  }

  @Get('affiliates')
  async getAffiliates(@Query() filters: AffiliateFiltersDto) {
    return this.affiliateService.findAll(filters);
  }

  @Post('affiliates/:id/approve')
  async approveAffiliate(@Param('id') id: string) {
    return this.affiliateService.activate(id);
  }

  @Post('affiliates/:id/suspend')
  async suspendAffiliate(@Param('id') id: string, @Body() dto: SuspendDto) {
    return this.affiliateService.suspend(id, dto.reason);
  }

  @Get('commissions')
  async getCommissions(@Query() filters: CommissionFiltersDto) {
    return this.commissionService.getCommissions(filters);
  }

  @Post('commissions/approve')
  async approveCommissions(@Body() dto: ApproveCommissionsDto) {
    return this.commissionService.approveCommissionsBatch(dto.commissionIds);
  }

  @Get('fraud/alerts')
  async getFraudAlerts(@Query() filters: FraudFiltersDto) {
    return this.fraudService.getAlerts(filters);
  }
}
```

---

### Phase 8: Production Deployment (Priority: High)

#### 8.1 Dockerfile

```dockerfile
# agents/partner-matrix/Dockerfile
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci
COPY . .
RUN npx prisma generate
RUN npm run build

FROM node:18-alpine AS production
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package*.json ./
EXPOSE 3000
CMD ["node", "dist/main.js"]
```

#### 8.2 Kubernetes Deployment

```yaml
# k8s/partner-matrix-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: partner-matrix
  namespace: applications
spec:
  replicas: 2
  selector:
    matchLabels:
      app: partner-matrix
  template:
    metadata:
      labels:
        app: partner-matrix
    spec:
      containers:
        - name: partner-matrix
          image: nexusgamesstaging.azurecr.io/partner-matrix:staging-latest
          ports:
            - containerPort: 3000
          env:
            - name: NODE_ENV
              value: "production"
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef:
                  name: partner-matrix-db
                  key: DATABASE_URL
            - name: REDIS_HOST
              value: "redis.databases"
            - name: KAFKA_ENABLED
              value: "true"
            - name: KAFKA_BROKERS
              value: "kafka.messaging:9092"
            - name: JWT_SECRET
              valueFrom:
                secretKeyRef:
                  name: partner-matrix-secrets
                  key: JWT_SECRET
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
  name: partner-matrix
  namespace: applications
spec:
  selector:
    app: partner-matrix
  ports:
    - port: 3000
      targetPort: 3000
```

---

## API Reference Summary

### Authentication
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/auth/login` | POST | Affiliate login |
| `/auth/register` | POST | Affiliate registration |
| `/auth/me` | GET | Get current affiliate profile |

### Affiliates
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/affiliates` | GET | List affiliates |
| `/affiliates/:id` | GET | Get affiliate details |
| `/affiliates/:id` | PUT | Update affiliate |
| `/affiliates/:id/activate` | POST | Activate affiliate |
| `/affiliates/:id/suspend` | POST | Suspend affiliate |
| `/affiliates/:id/api-key` | POST | Regenerate API key |

### Tracking
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/tracking/click` | POST | Track click |
| `/tracking/impression` | POST | Track impression |
| `/tracking/postback` | POST | Configure postback URL |
| `/tracking/stats` | GET | Get tracking statistics |

### Commissions
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/commissions` | GET | List commissions |
| `/commissions/summary` | GET | Commission summary |
| `/commissions/calculate` | POST | Trigger calculation |
| `/commissions/approve` | POST | Approve commissions |

### Payments
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/payments` | GET | List payments |
| `/payments/initiate` | POST | Initiate payout |
| `/payments/:id/status` | GET | Payment status |

### Marketing
| Endpoint | Method | Description |
|----------|--------|-------------|
| `/marketing/links` | GET | Get tracking links |
| `/marketing/links/generate` | POST | Generate new link |
| `/marketing/banners` | GET | List banners |
| `/marketing/landing-pages` | GET | List landing pages |

---

## Environment Variables

```env
# Database
DATABASE_URL=postgresql://user:pass@host:5432/partner_matrix

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# Kafka
KAFKA_ENABLED=true
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=partner-matrix
KAFKA_GROUP_ID=partner-matrix-group

# JWT
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=24h

# Integration
GAMMATRIX_CORE_URL=http://gammatrix-core:3000
GAMMATRIX_API_KEY=your-api-key
MONEY_MATRIX_URL=http://money-matrix:3000
MONEY_MATRIX_API_KEY=your-api-key

# Business Config
MIN_AFFILIATE_PAYOUT=100
COMMISSION_CALCULATION_CRON=0 0 1 * *
```

---

## Testing Checklist

- [ ] Affiliate registration and login
- [ ] Click/impression tracking
- [ ] Registration attribution (clickId -> playerId)
- [ ] First deposit tracking
- [ ] Revenue share commission calculation
- [ ] CPA commission on registration/FTD
- [ ] Hybrid commission model
- [ ] Multi-tier sub-affiliate overrides
- [ ] Postback delivery
- [ ] Payment initiation and processing
- [ ] Fraud detection triggers
- [ ] Real-time statistics update
- [ ] Admin dashboard operations

---

## Success Criteria

1. **Tracking:** Accurate click-to-conversion attribution
2. **Commission:** Correct calculations for all deal types
3. **Payments:** Successful affiliate payouts
4. **Performance:** <100ms API response times
5. **Reliability:** 99.9% uptime with proper error handling
