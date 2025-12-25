# Bonus Engine - Implementation Prompt

## Project Overview

**Service Name:** bonus-engine
**Tech Stack:** NestJS 10.x, TypeScript, PostgreSQL, GraphQL (Apollo), Kafka, Redis
**Purpose:** Comprehensive bonus, loyalty, gamification, and campaign management for the Nexus Games iGaming platform

---

## Current State Analysis

The bonus-engine already has a solid foundation with:

### Existing Modules (Partially Implemented)
1. **BonusModule** - Core bonus management with GraphQL
2. **CampaignModule** - Marketing campaigns with A/B testing
3. **WageringModule** - Wagering requirement tracking
4. **GamificationModule** - Achievements, levels, leaderboards
5. **LoyaltyModule** - Tier-based loyalty program
6. **NotificationModule** - Notification templates and logs

### What's Missing/Needs Completion
1. **Kafka Integration** - Event-driven communication with other services
2. **REST API Controllers** - Currently only GraphQL, need REST for service-to-service
3. **Gammatrix Core Integration** - Connect to wallet service for bonus crediting
4. **Free Spins/Free Bets** - Game integration for special bonus types
5. **Scheduler Jobs** - Automated bonus expiry, tier reviews, leaderboard resets
6. **Admin API** - Bonus management, campaign analytics, player lookup
7. **Production Deployment** - Dockerfile, K8s manifests, health checks

---

## Implementation Tasks

### Phase 1: Kafka Integration (Priority: High)

**Goal:** Enable event-driven communication with gammatrix-core, casino-engine, and money-matrix

#### 1.1 Create Kafka Module

```
src/shared/kafka/
├── kafka.module.ts
├── kafka-producer.service.ts
├── kafka-consumer.service.ts
└── events/
    ├── index.ts
    ├── bonus-awarded.event.ts
    ├── bonus-completed.event.ts
    ├── wagering-progress.event.ts
    └── tier-upgraded.event.ts
```

**Consumed Topics:**
| Topic | Source | Handler |
|-------|--------|---------|
| `game.bet.placed` | casino-engine | Update wagering progress |
| `game.round.completed` | casino-engine | Check achievements |
| `transaction.deposit.completed` | money-matrix | Trigger deposit bonuses |
| `player.registered` | gammatrix-core | Award welcome bonus |
| `gammatrix.wallet.credited` | gammatrix-core | Track deposit bonuses |

**Published Topics:**
| Topic | Description |
|-------|-------------|
| `bonus.awarded` | Bonus credited to player |
| `bonus.completed` | Wagering requirements met |
| `bonus.expired` | Bonus expired |
| `bonus.forfeited` | Player forfeited bonus |
| `loyalty.tierUpgraded` | Player moved to new tier |
| `achievement.unlocked` | Achievement completed |
| `freespins.awarded` | Free spins credited |

#### 1.2 Kafka Consumer Implementation

```typescript
// src/shared/kafka/kafka-consumer.service.ts

@Injectable()
export class KafkaConsumerService implements OnModuleInit {
  constructor(
    private readonly bonusService: BonusService,
    private readonly wageringService: WageringService,
    private readonly loyaltyService: LoyaltyService,
    private readonly gamificationService: GamificationService,
  ) {}

  async onModuleInit() {
    await this.consumer.subscribe({
      topics: [
        'game.bet.placed',
        'game.round.completed',
        'transaction.deposit.completed',
        'player.registered',
      ],
      fromBeginning: false,
    });
  }

  async handleBetPlaced(event: BetPlacedEvent) {
    // 1. Update wagering progress for all active bonuses
    await this.wageringService.processBet({
      playerId: event.playerId,
      gameId: event.gameId,
      gameName: event.gameName,
      gameCategory: event.gameCategory,
      betAmount: event.betAmount,
      winAmount: event.winAmount,
      timestamp: new Date(event.timestamp),
    });

    // 2. Award loyalty points (1 point per $1 wagered)
    await this.loyaltyService.awardLoyaltyPoints(
      event.playerId,
      event.betAmount,
      'game_bet',
    );

    // 3. Check achievements (total_bets, game_specific, etc.)
    await this.gamificationService.checkAchievements(
      event.playerId,
      'total_bets',
      event.betAmount,
    );
  }

  async handleDepositCompleted(event: DepositCompletedEvent) {
    // 1. Check for eligible deposit bonuses
    const eligibleBonuses = await this.bonusService.findEligibleDepositBonuses(
      event.playerId,
      event.amount,
      event.isFirstDeposit,
    );

    // 2. Auto-claim if applicable
    for (const bonus of eligibleBonuses) {
      if (bonus.isAutoClaim) {
        await this.bonusService.claimBonus({
          playerId: event.playerId,
          bonusId: bonus.id,
          depositAmount: event.amount,
        });
      }
    }

    // 3. Check deposit-related achievements
    await this.gamificationService.checkAchievements(
      event.playerId,
      'total_deposits',
      event.amount,
    );
  }

  async handlePlayerRegistered(event: PlayerRegisteredEvent) {
    // 1. Initialize loyalty profile
    await this.loyaltyService.initializePlayerLoyalty(event.playerId);

    // 2. Award welcome bonus if available
    const welcomeBonus = await this.bonusService.findWelcomeBonus();
    if (welcomeBonus && welcomeBonus.isAutoClaim) {
      await this.bonusService.claimBonus({
        playerId: event.playerId,
        bonusId: welcomeBonus.id,
      });
    }

    // 3. Initialize gamification profile
    await this.gamificationService.initializePlayer(event.playerId);
  }
}
```

---

### Phase 2: Gammatrix Core Integration (Priority: High)

**Goal:** Credit bonus funds to player wallets via gammatrix-core

#### 2.1 Create Gammatrix Client

```
src/clients/
└── gammatrix-core.client.ts
```

```typescript
// src/clients/gammatrix-core.client.ts

@Injectable()
export class GammatrixCoreClient {
  private readonly baseUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = config.get('GAMMATRIX_CORE_URL');
  }

  private getHeaders() {
    return {
      'X-Internal-Api-Key': this.config.get('GAMMATRIX_API_KEY'),
      'X-Service-Name': 'bonus-engine',
      'Content-Type': 'application/json',
    };
  }

  async getPlayerWallets(playerId: string): Promise<Wallet[]> {
    const response = await this.httpService.axiosRef.get(
      `${this.baseUrl}/players/${playerId}/wallets`,
      { headers: this.getHeaders() },
    );
    return response.data;
  }

  async creditBonusWallet(
    walletId: string,
    amount: number,
    metadata: {
      bonusId: string;
      playerBonusId: string;
      bonusType: string;
      description: string;
    },
  ): Promise<any> {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/credit`,
      {
        amount,
        type: 'BONUS_AWARD',
        transactionId: `bonus_${metadata.playerBonusId}_${Date.now()}`,
        description: metadata.description,
        metadata: {
          source: 'bonus-engine',
          bonusId: metadata.bonusId,
          playerBonusId: metadata.playerBonusId,
          bonusType: metadata.bonusType,
        },
      },
      { headers: this.getHeaders() },
    );
    return response.data;
  }

  async convertBonusToReal(
    playerId: string,
    bonusWalletId: string,
    realWalletId: string,
    amount: number,
    playerBonusId: string,
  ): Promise<void> {
    // 1. Debit from bonus wallet
    await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${bonusWalletId}/debit`,
      {
        amount,
        type: 'BONUS_CONVERT',
        transactionId: `convert_debit_${playerBonusId}`,
        description: 'Bonus wagering completed - converting to real money',
      },
      { headers: this.getHeaders() },
    );

    // 2. Credit to real wallet
    await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${realWalletId}/credit`,
      {
        amount,
        type: 'BONUS_CONVERT',
        transactionId: `convert_credit_${playerBonusId}`,
        description: 'Bonus wagering completed - real money credited',
      },
      { headers: this.getHeaders() },
    );
  }
}
```

#### 2.2 Update Bonus Service for Wallet Integration

```typescript
// In bonus.service.ts - add wallet crediting

async claimBonus(dto: ClaimBonusDto): Promise<PlayerBonus> {
  // ... existing validation ...

  const playerBonus = await this.createPlayerBonus(dto, bonus, bonusAmount);

  // Credit bonus wallet in gammatrix-core
  const wallets = await this.gammatrixClient.getPlayerWallets(dto.playerId);
  const bonusWallet = wallets.find(w => w.walletType === 'BONUS');

  if (bonusWallet) {
    await this.gammatrixClient.creditBonusWallet(bonusWallet.id, bonusAmount, {
      bonusId: bonus.id,
      playerBonusId: playerBonus.id,
      bonusType: bonus.type,
      description: `Bonus: ${bonus.name}`,
    });
  }

  // Publish Kafka event
  await this.kafkaProducer.emitBonusAwarded({
    playerId: dto.playerId,
    playerBonusId: playerBonus.id,
    bonusId: bonus.id,
    bonusType: bonus.type,
    amount: bonusAmount,
    wageringRequired: playerBonus.wageringRequired,
    expiresAt: playerBonus.expiresAt,
  });

  return playerBonus;
}
```

---

### Phase 3: REST API Controllers (Priority: Medium)

**Goal:** Add REST endpoints for service-to-service communication (GraphQL is player-facing)

#### 3.1 Bonus Controller (REST)

```typescript
// src/modules/bonus/bonus.controller.ts

@ApiTags('bonuses')
@Controller('bonuses')
export class BonusController {
  constructor(private readonly bonusService: BonusService) {}

  @Get()
  @ApiOperation({ summary: 'List all bonuses' })
  findAll(@Query() filters: BonusFiltersDto) {
    return this.bonusService.findAll(filters);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get bonus by ID' })
  findOne(@Param('id') id: string) {
    return this.bonusService.findOne(id);
  }

  @Post()
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Create bonus (admin)' })
  create(@Body() dto: CreateBonusDto) {
    return this.bonusService.createBonus(dto);
  }

  @Post('claim')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Claim bonus for player' })
  claim(@Body() dto: ClaimBonusDto) {
    return this.bonusService.claimBonus(dto);
  }

  @Get('player/:playerId')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get player bonuses' })
  getPlayerBonuses(
    @Param('playerId') playerId: string,
    @Query('status') status?: PlayerBonusStatus,
  ) {
    return this.bonusService.getPlayerBonuses(playerId, status);
  }

  @Get('player/:playerId/eligible')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get eligible bonuses for player' })
  getEligibleBonuses(
    @Param('playerId') playerId: string,
    @Query('depositAmount') depositAmount?: number,
  ) {
    return this.bonusService.findEligibleBonuses(playerId, depositAmount);
  }

  @Post('player/:playerId/forfeit/:playerBonusId')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Forfeit player bonus' })
  forfeitBonus(
    @Param('playerId') playerId: string,
    @Param('playerBonusId') playerBonusId: string,
  ) {
    return this.bonusService.forfeitBonus(playerBonusId, playerId);
  }
}
```

#### 3.2 Wagering Controller (REST)

```typescript
// src/modules/wagering/wagering.controller.ts

@ApiTags('wagering')
@Controller('wagering')
@UseGuards(ServiceAuthGuard)
export class WageringController {
  constructor(private readonly wageringService: WageringService) {}

  @Get('progress/:playerBonusId')
  @ApiOperation({ summary: 'Get wagering progress' })
  getProgress(@Param('playerBonusId') playerBonusId: string) {
    return this.wageringService.getWageringProgress(playerBonusId);
  }

  @Get('history/:playerBonusId')
  @ApiOperation({ summary: 'Get wagering history' })
  getHistory(@Param('playerBonusId') playerBonusId: string) {
    return this.wageringService.getWageringHistory(playerBonusId);
  }

  @Post('process-bet')
  @ApiOperation({ summary: 'Process bet for wagering (from casino-engine)' })
  processBet(@Body() event: ProcessBetDto) {
    return this.wageringService.processBet(event);
  }

  @Get('abuse-check/:playerId')
  @ApiOperation({ summary: 'Check for bonus abuse patterns' })
  checkAbuse(@Param('playerId') playerId: string) {
    return this.wageringService.detectAbusePatterns(playerId);
  }
}
```

#### 3.3 Loyalty Controller (REST)

```typescript
// src/modules/loyalty/loyalty.controller.ts

@ApiTags('loyalty')
@Controller('loyalty')
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Get('tiers')
  @ApiOperation({ summary: 'Get all loyalty tiers' })
  getTiers() {
    return this.loyaltyService.getAllTiers();
  }

  @Get('player/:playerId')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Get player loyalty status' })
  getPlayerLoyalty(@Param('playerId') playerId: string) {
    return this.loyaltyService.getPlayerLoyalty(playerId);
  }

  @Post('player/:playerId/points')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Award loyalty points' })
  awardPoints(
    @Param('playerId') playerId: string,
    @Body() dto: { points: number; source: string },
  ) {
    return this.loyaltyService.awardLoyaltyPoints(playerId, dto.points, dto.source);
  }

  @Post('player/:playerId/redeem-cashback')
  @UseGuards(ServiceAuthGuard)
  @ApiOperation({ summary: 'Redeem cashback' })
  redeemCashback(@Param('playerId') playerId: string) {
    return this.loyaltyService.redeemCashback(playerId);
  }
}
```

---

### Phase 4: Free Spins & Free Bets Integration (Priority: Medium)

**Goal:** Enable game-specific bonuses

#### 4.1 Free Spins Service

```typescript
// src/modules/freespins/freespins.service.ts

@Injectable()
export class FreeSpinsService {
  constructor(
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    private kafkaProducer: KafkaProducerService,
    private gammatrixClient: GammatrixCoreClient,
  ) {}

  async awardFreeSpins(
    playerId: string,
    gameId: string,
    count: number,
    spinValue: number,
    expiresAt: Date,
    metadata?: Record<string, any>,
  ): Promise<PlayerBonus> {
    const playerBonus = this.playerBonusRepo.create({
      playerId,
      bonusId: metadata?.bonusId,
      status: PlayerBonusStatus.ACTIVE,
      bonusAmount: count * spinValue,
      freeSpinsRemaining: count,
      metadata: {
        type: 'FREE_SPINS',
        gameId,
        spinValue,
        originalCount: count,
        ...metadata,
      },
      activatedAt: new Date(),
      expiresAt,
    });

    await this.playerBonusRepo.save(playerBonus);

    // Notify casino-engine about free spins
    await this.kafkaProducer.emit('freespins.awarded', {
      playerId,
      playerBonusId: playerBonus.id,
      gameId,
      count,
      spinValue,
      expiresAt: expiresAt.toISOString(),
    });

    return playerBonus;
  }

  async useFreeSpins(
    playerBonusId: string,
    count: number = 1,
  ): Promise<{ remaining: number; expired: boolean }> {
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { id: playerBonusId },
    });

    if (!playerBonus || playerBonus.status !== PlayerBonusStatus.ACTIVE) {
      throw new BadRequestException('No active free spins found');
    }

    if (new Date() > playerBonus.expiresAt) {
      playerBonus.status = PlayerBonusStatus.EXPIRED;
      await this.playerBonusRepo.save(playerBonus);
      return { remaining: 0, expired: true };
    }

    playerBonus.freeSpinsRemaining = Math.max(0, playerBonus.freeSpinsRemaining - count);

    if (playerBonus.freeSpinsRemaining === 0) {
      playerBonus.status = PlayerBonusStatus.COMPLETED;
      playerBonus.completedAt = new Date();
    }

    await this.playerBonusRepo.save(playerBonus);

    return {
      remaining: playerBonus.freeSpinsRemaining,
      expired: false,
    };
  }

  async recordFreeSpinWin(
    playerBonusId: string,
    winAmount: number,
  ): Promise<void> {
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { id: playerBonusId },
    });

    if (!playerBonus) return;

    // Add win to bonus balance (subject to wagering)
    playerBonus.bonusBalance += winAmount;
    await this.playerBonusRepo.save(playerBonus);
  }
}
```

---

### Phase 5: Scheduler Jobs (Priority: Medium)

**Goal:** Automate bonus expiry, tier reviews, leaderboard resets

#### 5.1 Scheduler Service

```typescript
// src/modules/scheduler/scheduler.service.ts

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(Campaign)
    private campaignRepo: Repository<Campaign>,
    @InjectRepository(Leaderboard)
    private leaderboardRepo: Repository<Leaderboard>,
    private loyaltyService: LoyaltyService,
    private campaignService: CampaignService,
    private kafkaProducer: KafkaProducerService,
  ) {}

  @Cron('0 */5 * * * *') // Every 5 minutes
  async expireBonuses() {
    this.logger.log('Running bonus expiry check...');

    const expiredBonuses = await this.playerBonusRepo.find({
      where: {
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
        expiresAt: LessThan(new Date()),
      },
    });

    for (const bonus of expiredBonuses) {
      bonus.status = PlayerBonusStatus.EXPIRED;
      await this.playerBonusRepo.save(bonus);

      await this.kafkaProducer.emit('bonus.expired', {
        playerId: bonus.playerId,
        playerBonusId: bonus.id,
        bonusId: bonus.bonusId,
        expiredAt: new Date().toISOString(),
      });

      this.logger.log(`Expired bonus ${bonus.id} for player ${bonus.playerId}`);
    }
  }

  @Cron('0 0 * * * *') // Every hour
  async optimizeCampaigns() {
    this.logger.log('Running campaign optimization...');

    const activeCampaigns = await this.campaignRepo.find({
      where: { status: CampaignStatus.ACTIVE, enableABTesting: true },
    });

    for (const campaign of activeCampaigns) {
      await this.campaignService.optimizeCampaign(campaign.id);
    }
  }

  @Cron('0 0 0 * * *') // Daily at midnight
  async dailyTasks() {
    this.logger.log('Running daily tasks...');

    // 1. Process daily login streaks
    // 2. Reset daily leaderboards
    await this.resetDailyLeaderboards();

    // 3. Process tier maintenance
    await this.loyaltyService.processDailyBenefits();
  }

  @Cron('0 0 0 * * 0') // Weekly on Sunday midnight
  async weeklyTasks() {
    this.logger.log('Running weekly tasks...');

    // 1. Reset weekly leaderboards
    await this.resetWeeklyLeaderboards();

    // 2. Award weekly cashback
  }

  @Cron('0 0 0 1 * *') // Monthly on 1st at midnight
  async monthlyTasks() {
    this.logger.log('Running monthly tasks...');

    // 1. Reset monthly leaderboards
    await this.resetMonthlyLeaderboards();

    // 2. Process tier reviews
    await this.processMonthlyTierReviews();
  }

  private async resetDailyLeaderboards() {
    await this.leaderboardRepo.update(
      { type: LeaderboardType.DAILY },
      { isActive: false },
    );

    // Create new daily leaderboard
    const newLeaderboard = this.leaderboardRepo.create({
      name: `Daily Leaderboard - ${dayjs().format('YYYY-MM-DD')}`,
      type: LeaderboardType.DAILY,
      metric: LeaderboardMetric.WAGERED,
      startDate: dayjs().startOf('day').toDate(),
      endDate: dayjs().endOf('day').toDate(),
      isActive: true,
    });

    await this.leaderboardRepo.save(newLeaderboard);
  }

  private async resetWeeklyLeaderboards() {
    // Similar to daily
  }

  private async resetMonthlyLeaderboards() {
    // Similar to daily
  }

  private async processMonthlyTierReviews() {
    // Check players who need tier downgrade due to inactivity
  }
}
```

---

### Phase 6: Admin API (Priority: Medium)

**Goal:** Provide admin endpoints for bonus management

```typescript
// src/modules/admin/admin.controller.ts

@ApiTags('admin')
@Controller('admin')
@UseGuards(ServiceAuthGuard)
export class AdminController {
  constructor(
    private readonly bonusService: BonusService,
    private readonly campaignService: CampaignService,
    private readonly loyaltyService: LoyaltyService,
    private readonly gamificationService: GamificationService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard stats' })
  async getDashboard() {
    return {
      bonuses: {
        active: await this.bonusService.countByStatus(BonusStatus.ACTIVE),
        totalClaimed: await this.bonusService.getTotalClaimedCount(),
        totalValue: await this.bonusService.getTotalClaimedValue(),
      },
      campaigns: {
        active: await this.campaignService.countActive(),
        topPerforming: await this.campaignService.getTopPerforming(5),
      },
      loyalty: {
        tierDistribution: await this.loyaltyService.getTierDistribution(),
        totalPointsAwarded: await this.loyaltyService.getTotalPointsAwarded(),
      },
    };
  }

  @Get('bonuses/analytics')
  @ApiOperation({ summary: 'Get bonus analytics' })
  async getBonusAnalytics(@Query() query: AnalyticsQueryDto) {
    return this.bonusService.getAnalytics(query);
  }

  @Get('campaigns/:id/analytics')
  @ApiOperation({ summary: 'Get campaign analytics' })
  async getCampaignAnalytics(@Param('id') id: string) {
    return this.campaignService.getCampaignAnalytics(id);
  }

  @Post('bonuses/:bonusId/award')
  @ApiOperation({ summary: 'Manually award bonus to player' })
  async awardBonus(
    @Param('bonusId') bonusId: string,
    @Body() dto: { playerId: string; reason: string },
  ) {
    return this.bonusService.manualAward(bonusId, dto.playerId, dto.reason);
  }

  @Post('players/:playerId/loyalty/adjust')
  @ApiOperation({ summary: 'Adjust player loyalty points' })
  async adjustLoyalty(
    @Param('playerId') playerId: string,
    @Body() dto: { points: number; reason: string },
  ) {
    return this.loyaltyService.awardLoyaltyPoints(playerId, dto.points, dto.reason);
  }
}
```

---

### Phase 7: Production Deployment (Priority: High)

#### 7.1 Dockerfile

```dockerfile
# agents/bonus-engine/Dockerfile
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

#### 7.2 Kubernetes Deployment

```yaml
# k8s/bonus-engine-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: bonus-engine
  namespace: applications
spec:
  replicas: 2
  selector:
    matchLabels:
      app: bonus-engine
  template:
    metadata:
      labels:
        app: bonus-engine
    spec:
      containers:
        - name: bonus-engine
          image: nexusgamesstaging.azurecr.io/bonus-engine:staging-latest
          ports:
            - containerPort: 3000
          env:
            - name: NODE_ENV
              value: "production"
            - name: DB_HOST
              value: "postgres-bonus.databases"
            - name: DB_PORT
              value: "5432"
            - name: DB_NAME
              value: "bonus_engine"
            - name: DB_USER
              valueFrom:
                secretKeyRef:
                  name: bonus-engine-db-credentials
                  key: username
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: bonus-engine-db-credentials
                  key: password
            - name: KAFKA_ENABLED
              value: "true"
            - name: KAFKA_BROKERS
              value: "kafka.messaging:9092"
            - name: GAMMATRIX_CORE_URL
              value: "http://gammatrix-core.applications:3000"
            - name: GAMMATRIX_API_KEY
              valueFrom:
                secretKeyRef:
                  name: bonus-engine-secrets
                  key: GAMMATRIX_API_KEY
          livenessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 30
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /health
              port: 3000
            initialDelaySeconds: 5
            periodSeconds: 5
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
  name: bonus-engine
  namespace: applications
spec:
  selector:
    app: bonus-engine
  ports:
    - port: 3000
      targetPort: 3000
  type: ClusterIP
```

---

## API Reference Summary

### GraphQL Endpoints (Player-facing)

| Query/Mutation | Description |
|----------------|-------------|
| `bonuses` | List available bonuses |
| `bonus(id)` | Get bonus details |
| `playerBonuses(status)` | Get my bonuses |
| `claimBonus(bonusId, code?)` | Claim a bonus |
| `forfeitBonus(playerBonusId)` | Forfeit active bonus |
| `myLoyalty` | Get my loyalty status |
| `leaderboard(id, limit)` | Get leaderboard entries |
| `myAchievements` | Get my achievements |

### REST Endpoints (Service-to-service)

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/bonuses` | GET | List all bonuses |
| `/bonuses/:id` | GET | Get bonus by ID |
| `/bonuses` | POST | Create bonus (admin) |
| `/bonuses/claim` | POST | Claim bonus for player |
| `/bonuses/player/:playerId` | GET | Get player bonuses |
| `/wagering/progress/:id` | GET | Get wagering progress |
| `/wagering/process-bet` | POST | Process bet |
| `/loyalty/player/:playerId` | GET | Get player loyalty |
| `/loyalty/player/:playerId/points` | POST | Award points |
| `/admin/dashboard` | GET | Admin dashboard |

---

## Environment Variables

```env
# Database
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=secret
DB_NAME=bonus_engine
DB_SSL=false

# Kafka
KAFKA_ENABLED=true
KAFKA_BROKERS=localhost:9092
KAFKA_CLIENT_ID=bonus-engine
KAFKA_GROUP_ID=bonus-engine-group

# Gammatrix Integration
GAMMATRIX_CORE_URL=http://gammatrix-core:3000
GAMMATRIX_API_KEY=your-api-key

# Redis (for caching/Bull queues)
REDIS_HOST=localhost
REDIS_PORT=6379

# App Config
NODE_ENV=development
PORT=3000
MAX_ACTIVE_BONUSES_PER_PLAYER=5
POINTS_PER_LEVEL=1000
```

---

## Testing Checklist

- [ ] Bonus creation and claiming
- [ ] Wagering progress calculation with game contributions
- [ ] Wagering completion and bonus conversion
- [ ] Bonus expiry scheduler
- [ ] Deposit bonus auto-claim via Kafka
- [ ] Welcome bonus on registration
- [ ] Loyalty point accumulation
- [ ] Tier upgrade triggers
- [ ] Cashback calculation and redemption
- [ ] Achievement unlocking
- [ ] Leaderboard updates
- [ ] Campaign A/B testing variant selection
- [ ] Free spins awarding and usage
- [ ] Abuse detection patterns

---

## Success Criteria

1. **Functional:** All bonus types work end-to-end (deposit, no-deposit, free spins, cashback)
2. **Integrated:** Kafka events flowing between services
3. **Scalable:** Handles 1000+ concurrent players
4. **Observable:** Proper logging and metrics
5. **Deployed:** Running in staging with health checks passing
