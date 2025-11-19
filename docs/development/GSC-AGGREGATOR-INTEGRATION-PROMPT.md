# GSC Aggregator Integration - Development Prompt

## Project Overview

Integrate GSC+ (GamingSoft Connect Plus) as a super-aggregator provider into NexusGames platform, enabling access to 4000+ games from multiple providers (Evolution, Pragmatic Play, JILI, PG Soft, etc.) through a single integration point.

**Key Principle**: Players should see games as if directly from providers (Evolution, Pragmatic, JILI), never knowing about the GSC aggregator layer.

---

## Architecture Requirements

### 1. GSC Aggregator Module

Create a dedicated aggregator module at:
```
agents/casino-engine/services/aggregator-integration/
├── src/
│   ├── aggregator/
│   │   ├── base-aggregator.adapter.ts      # Abstract base for aggregators
│   │   ├── aggregator.service.ts           # Factory & registry
│   │   └── gsc/
│   │       ├── gsc.adapter.ts              # GSC API v2.0.4 implementation
│   │       ├── gsc.config.ts               # Configuration & constants
│   │       ├── gsc.types.ts                # TypeScript interfaces
│   │       ├── gsc-signature.util.ts       # MD5 signature generation
│   │       └── gsc-game-mapper.ts          # Game type/category mapping
│   ├── callback/
│   │   ├── seamless-wallet.controller.ts   # GSC callback endpoints
│   │   ├── seamless-wallet.service.ts      # Callback business logic
│   │   └── callback-auth.guard.ts          # Signature verification
│   ├── sync/
│   │   ├── game-sync.service.ts            # Manual game catalog sync
│   │   ├── product-sync.service.ts         # Provider/product sync
│   │   └── sync.controller.ts              # Admin sync endpoints
│   ├── reconciliation/
│   │   ├── reconciliation.service.ts       # Compare GSC vs local records
│   │   └── reconciliation.scheduler.ts     # Automated reconciliation
│   └── entities/
│       ├── aggregator-provider.entity.ts   # GSC provider config
│       ├── aggregator-game-mapping.entity.ts # External to internal mapping
│       └── gsc-transaction.entity.ts       # GSC-specific transaction log
```

### 2. Single Wallet API Callbacks

GSC will call these endpoints on your system:

```typescript
// Callback Controller Endpoints
POST /v1/api/seamless/balance      // Get player balance
POST /v1/api/seamless/withdraw     // Deduct for bets/tips
POST /v1/api/seamless/deposit      // Credit winnings/bonuses
POST /v1/api/seamless/pushbetdata  // Sync bet data (no balance change)
```

**Critical**: These must integrate with existing `money-matrix` and `gammatrix-core/wallet` services.

---

## Implementation Specifications

### Phase 1: Core GSC Adapter

#### 1.1 Base Aggregator Adapter

```typescript
// base-aggregator.adapter.ts
export abstract class BaseAggregatorAdapter {
  protected httpService: HttpService;
  protected circuitBreaker: CircuitBreaker;

  abstract authenticate(): Promise<boolean>;
  abstract getProducts(): Promise<AggregatorProduct[]>;
  abstract getGames(productCode: number): Promise<AggregatorGame[]>;
  abstract launchGame(params: AggregatorLaunchParams): Promise<string>;
  abstract getWagerList(params: WagerListParams): Promise<WagerListResponse>;
  abstract getWager(wagerCode: string): Promise<Wager>;
  abstract getGameHistory(wagerCode: string): Promise<string>;
  abstract healthCheck(): Promise<boolean>;

  // FreeRound APIs
  abstract createFreeRound(params: FreeRoundParams): Promise<string>;
  abstract cancelFreeRound(bonusCode: string): Promise<void>;
  abstract getPlayerFreeRounds(playerId: string): Promise<FreeRoundBonus[]>;
  abstract getGameBetScales(gameIds: string[]): Promise<BetScale[]>;
}
```

#### 1.2 GSC Adapter Implementation

```typescript
// gsc.adapter.ts
export class GscAdapter extends BaseAggregatorAdapter {
  private config: GscConfig;

  constructor(httpService: HttpService, config: GscConfig) {
    super();
    this.config = config;
    this.circuitBreaker = new CircuitBreaker({
      failureThreshold: 5,
      successThreshold: 2,
      timeout: 30000,
      resetTimeout: 60000
    });
  }

  // Signature generation
  private generateSignature(action: string, requestTime: number): string {
    // md5(request_time + secret_key + action + operator_code)
    const payload = `${requestTime}${this.config.secretKey}${action}${this.config.operatorCode}`;
    return crypto.createHash('md5').update(payload).digest('hex');
  }

  // Implement all GSC Operator APIs:
  // - launchGame (3.1)
  // - getWagerList (3.2)
  // - getWager (3.3)
  // - getGameList (3.4)
  // - getGameHistory (3.5)
  // - getProductList (3.6)
  // - launchSuperLobby (3.7)
  // - createFreeRound (3.8)
  // - cancelFreeRound (3.9)
  // - getPlayerFRB (3.10)
  // - getGamesBetScales (3.11)
}
```

#### 1.3 GSC Configuration

```typescript
// gsc.config.ts
export interface GscConfig {
  operatorCode: string;           // From GSC (4-char alphanumeric)
  secretKey: string;              // From GSC
  operatorUrl: string;            // GSC API endpoint
  callbackUrl: string;            // Your callback base URL
  environment: 'staging' | 'production';
  defaultCurrency: string;
  supportedCurrencies: string[];
  ipWhitelist: string[];          // GSC server IPs
}

export const GSC_ENDPOINTS = {
  staging: 'https://staging.gsimw.com',
  production: 'https://api.gsimw.com'
};

export const GSC_GAME_TYPE_MAP = {
  'SLOT': 'slot',
  'LIVE_CASINO': 'live',
  'SPORT_BOOK': 'sports',
  'FISHING': 'fishing',
  'POKER': 'poker',
  'P2P': 'p2p',
  'LOTTERY': 'lottery',
  'VIRTUAL_SPORT': 'virtual',
  // ... map all GSC types to your internal types
};

export const GSC_CURRENCY_RATIOS = {
  'IDR2': 1000,  // 1:1000 ratio
  'VND2': 1000,
  'KRW2': 1000,
  // ... other ratio currencies
};
```

---

### Phase 2: Single Wallet Callback Integration

#### 2.1 Callback Controller

```typescript
// seamless-wallet.controller.ts
@Controller('v1/api/seamless')
@UseGuards(GscCallbackAuthGuard)
export class SeamlessWalletController {
  constructor(
    private walletService: SeamlessWalletService,
    private transactionService: TransactionService,
    private wageringService: WageringService
  ) {}

  @Post('balance')
  async getBalance(@Body() dto: GscBalanceRequestDto): Promise<GscBalanceResponseDto> {
    // Validate signature
    // For each batch_request:
    //   - Map member_account to internal playerId
    //   - Get wallet balance from gammatrix-core
    //   - Apply currency ratio if needed
    // Return batch response
  }

  @Post('withdraw')
  async withdraw(@Body() dto: GscWithdrawRequestDto): Promise<GscWithdrawResponseDto> {
    // Validate signature
    // For each batch_request:
    //   - Verify player exists
    //   - Check sufficient balance
    //   - Create transaction in money-matrix
    //   - Debit wallet in gammatrix-core
    //   - Track for wagering contribution
    //   - Handle duplicate transaction IDs
    // Return before_balance and new balance
  }

  @Post('deposit')
  async deposit(@Body() dto: GscDepositRequestDto): Promise<GscDepositResponseDto> {
    // Validate signature
    // For each batch_request:
    //   - Create transaction in money-matrix
    //   - Credit wallet in gammatrix-core
    //   - Handle settled deposits even without prior bet
    //   - Handle WBET special case (manual payout)
    // Return before_balance and new balance
  }

  @Post('pushbetdata')
  async pushBetData(@Body() dto: GscPushBetDataDto): Promise<GscPushBetDataResponseDto> {
    // Validate signature
    // For each wager:
    //   - Store/update wager record
    //   - Update wagering contribution for bonuses
    //   - Trigger reconciliation check
    // Return success
  }
}
```

#### 2.2 Callback Authentication Guard

```typescript
// callback-auth.guard.ts
@Injectable()
export class GscCallbackAuthGuard implements CanActivate {
  constructor(private configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const { operator_code, sign, request_time } = request.body;

    // 1. Verify operator_code matches config
    // 2. Verify request_time is within acceptable window (e.g., 5 minutes)
    // 3. Verify IP is in whitelist
    // 4. Verify signature:
    //    - Determine action from endpoint
    //    - Generate expected signature
    //    - Compare with provided signature

    const action = this.getActionFromPath(request.path);
    const expectedSign = md5(
      operator_code + request_time + action + secretKey
    );

    return sign === expectedSign;
  }
}
```

#### 2.3 Seamless Wallet Service

```typescript
// seamless-wallet.service.ts
@Injectable()
export class SeamlessWalletService {
  constructor(
    @Inject('WALLET_SERVICE') private walletService: WalletServiceClient,
    @Inject('TRANSACTION_SERVICE') private transactionService: TransactionServiceClient,
    private playerMappingService: PlayerMappingService,
    private currencyService: CurrencyService
  ) {}

  async getPlayerBalance(
    memberAccount: string,
    productCode: number,
    currency: string
  ): Promise<BalanceResult> {
    // Map GSC member_account to internal playerId
    const playerId = await this.playerMappingService.getPlayerId(memberAccount);

    // Get wallet balance
    const wallet = await this.walletService.getWallet(playerId, 'REAL_MONEY', currency);

    // Apply currency ratio
    const balance = this.currencyService.applyGscRatio(wallet.availableBalance, currency);

    return { balance, code: 0, message: '' };
  }

  async processWithdraw(
    memberAccount: string,
    productCode: number,
    transactions: GscTransaction[],
    currency: string
  ): Promise<WithdrawResult> {
    const playerId = await this.playerMappingService.getPlayerId(memberAccount);

    for (const tx of transactions) {
      // Get before balance
      const beforeBalance = await this.getBalance(playerId, currency);

      // Create transaction record
      const transaction = await this.transactionService.create({
        userId: playerId,
        type: this.mapActionToTransactionType(tx.action), // BET, TIP, etc.
        amount: tx.amount,
        currency,
        externalTransactionId: tx.id,
        metadata: {
          gsc: {
            wagerCode: tx.wager_code,
            wagerStatus: tx.wager_status,
            roundId: tx.round_id,
            gameCode: tx.game_code,
            productCode,
            channelCode: tx.channel_code,
            wagerType: tx.wager_type
          }
        }
      });

      // Debit wallet
      await this.walletService.debit(playerId, tx.amount, currency, transaction.id);

      // Track wagering if player has active bonus
      if (tx.action === 'bet') {
        await this.trackWagering(playerId, tx);
      }
    }

    // Return new balance
    const afterBalance = await this.getBalance(playerId, currency);
    return { beforeBalance, balance: afterBalance, code: 0 };
  }

  // Similar implementation for deposit and pushBetData
}
```

---

### Phase 3: Game Catalog Sync

#### 3.1 Game Sync Service

```typescript
// game-sync.service.ts
@Injectable()
export class GameSyncService {
  constructor(
    private gscAdapter: GscAdapter,
    private gameRepository: Repository<Game>,
    private providerRepository: Repository<Provider>,
    private gameMappingRepository: Repository<AggregatorGameMapping>
  ) {}

  async syncProductGames(productCode: number): Promise<SyncResult> {
    // 1. Fetch games from GSC
    const gscGames = await this.gscAdapter.getGames(productCode);

    // 2. Get or create internal provider
    const provider = await this.getOrCreateProvider(productCode);

    // 3. Process each game
    const results = { created: 0, updated: 0, errors: [] };

    for (const gscGame of gscGames) {
      try {
        // Map GSC game to internal format
        const gameData = this.mapGscGameToInternal(gscGame, provider);

        // Upsert game
        const existing = await this.gameMappingRepository.findOne({
          where: { externalId: gscGame.game_code, aggregator: 'GSC' }
        });

        if (existing) {
          await this.gameRepository.update(existing.internalGameId, gameData);
          results.updated++;
        } else {
          const game = await this.gameRepository.save(gameData);
          await this.gameMappingRepository.save({
            aggregator: 'GSC',
            externalId: gscGame.game_code,
            internalGameId: game.id,
            productCode: gscGame.product_code,
            metadata: gscGame
          });
          results.created++;
        }
      } catch (error) {
        results.errors.push({ gameCode: gscGame.game_code, error: error.message });
      }
    }

    return results;
  }

  private mapGscGameToInternal(gscGame: GscGame, provider: Provider): Partial<Game> {
    return {
      providerId: provider.id,
      externalId: gscGame.game_code,
      name: gscGame.game_name,
      slug: this.generateSlug(gscGame.game_name, provider.code),
      type: GSC_GAME_TYPE_MAP[gscGame.game_type] || 'other',
      status: gscGame.status === 'ACTIVATED' ? 'active' : 'inactive',
      isMobile: true, // Assume all GSC games support mobile
      isDemo: true,
      metadata: {
        gsc: {
          productCode: gscGame.product_code,
          supportCurrency: gscGame.support_currency,
          allowFreeRound: gscGame.allow_free_round,
          langName: gscGame.lang_name,
          langIcon: gscGame.lang_icon
        }
      }
    };
  }

  private async getOrCreateProvider(productCode: number): Promise<Provider> {
    // Map GSC product codes to real provider names
    const providerInfo = GSC_PRODUCT_CODE_MAP[productCode];

    let provider = await this.providerRepository.findOne({
      where: { code: providerInfo.code }
    });

    if (!provider) {
      provider = await this.providerRepository.save({
        name: providerInfo.name,
        code: providerInfo.code,
        status: 'active',
        integrationType: 'Aggregator-GSC',
        config: { aggregator: 'GSC', productCode }
      });
    }

    return provider;
  }
}
```

#### 3.2 Provider/Product Mapping

```typescript
// gsc-product-map.ts
export const GSC_PRODUCT_CODE_MAP: Record<number, ProviderInfo> = {
  1002: { code: 'EVOLUTION', name: 'Evolution Gaming' },
  1006: { code: 'PRAGMATIC', name: 'Pragmatic Play' },
  1007: { code: 'PGSOFT', name: 'PG Soft' },
  1009: { code: 'CQ9', name: 'CQ9 Gaming' },
  1020: { code: 'WMCASINO', name: 'WM Casino' },
  1046: { code: 'SABA', name: 'IBC-SABA Sports' },
  1079: { code: 'FACHAI', name: 'Fachai' },
  1085: { code: 'JDB', name: 'JDB' },
  1091: { code: 'JILI', name: 'JILI' },
  // ... complete mapping for all 100+ product codes
};
```

---

### Phase 4: Bonus Engine Integration

#### 4.1 GSC FreeRound Integration

```typescript
// gsc-freeround.service.ts
@Injectable()
export class GscFreeRoundService {
  constructor(
    private gscAdapter: GscAdapter,
    private bonusService: BonusService,
    private playerBonusService: PlayerBonusService
  ) {}

  async createFreeRound(
    playerId: string,
    bonusId: string,
    gameIds: string[],
    rounds: number,
    betValues: BetValue[]
  ): Promise<string> {
    // 1. Get player's GSC member_account
    const memberAccount = await this.getMemberAccount(playerId);

    // 2. Get bonus details
    const bonus = await this.bonusService.findById(bonusId);

    // 3. Create free round in GSC
    const bonusCode = await this.gscAdapter.createFreeRound({
      memberAccount,
      currency: bonus.currency,
      productCode: this.getProductCode(gameIds[0]),
      gameType: 'SLOT',
      startAt: Math.floor(Date.now() / 1000),
      endAt: Math.floor(bonus.expiresAt.getTime() / 1000),
      rounds,
      gameList: gameIds.map(gameId => ({
        gameId,
        betValues
      })),
      channelCode: 'gscp'
    });

    // 4. Store GSC bonus_code in player_bonus metadata
    await this.playerBonusService.update(playerId, bonusId, {
      metadata: { gscBonusCode: bonusCode }
    });

    return bonusCode;
  }

  async cancelFreeRound(playerId: string, bonusId: string): Promise<void> {
    const playerBonus = await this.playerBonusService.find(playerId, bonusId);
    const bonusCode = playerBonus.metadata?.gscBonusCode;

    if (bonusCode) {
      await this.gscAdapter.cancelFreeRound(bonusCode);
    }

    await this.playerBonusService.forfeit(playerId, bonusId);
  }
}
```

#### 4.2 Wagering Tracking for GSC Bets

```typescript
// Modify existing WageringService to handle GSC bets
async processGscBet(
  playerId: string,
  wager: GscWager
): Promise<void> {
  // 1. Check if player has active bonus
  const activeBonus = await this.playerBonusService.getActiveBonus(playerId);
  if (!activeBonus) return;

  // 2. Determine game category and contribution rate
  const gameCategory = this.getGameCategory(wager.game_code, wager.game_type);
  const contributionRate = this.getContributionRate(activeBonus, gameCategory);

  // 3. Calculate wagering contribution
  const contribution = wager.valid_bet_amount * (contributionRate / 100);

  // 4. Create wagering transaction
  await this.wageringTransactionRepository.save({
    playerBonusId: activeBonus.id,
    playerId,
    gameId: wager.game_code,
    gameName: wager.game_code, // Will be resolved from catalog
    gameCategory,
    betAmount: wager.bet_amount,
    winAmount: wager.prize_amount,
    contributionRate,
    wageringContribution: contribution,
    metadata: {
      gsc: {
        wagerCode: wager.wager_code,
        roundId: wager.round_id,
        productCode: wager.product_code
      }
    }
  });

  // 5. Update total wagering progress
  await this.updateWageringProgress(activeBonus.id, contribution);
}

// Default contribution rates for GSC games
private getContributionRate(bonus: PlayerBonus, category: string): number {
  // Check bonus-specific rates first
  if (bonus.gameContributions?.[category]) {
    return bonus.gameContributions[category];
  }

  // Default rates
  const defaults = {
    'slot': 100,
    'live': 10,
    'table': 10,
    'poker': 50,
    'sports': 0,  // Sports typically don't contribute
    'fishing': 100,
    'lottery': 0
  };

  return defaults[category] || 100;
}
```

---

### Phase 5: Transaction Management & Reconciliation

#### 5.1 GSC Transaction Entity

```typescript
// gsc-transaction.entity.ts
@Entity('gsc_transactions')
export class GscTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  gscTransactionId: string;  // GSC's transaction.id

  @Column()
  wagerCode: string;

  @Column()
  wagerStatus: string;  // BET, SETTLED, VOID, etc.

  @Column()
  roundId: string;

  @Column()
  action: string;  // bet, settled, rollback, etc.

  @Column()
  playerId: string;

  @Column()
  memberAccount: string;

  @Column('decimal', { precision: 18, scale: 4 })
  amount: number;

  @Column('decimal', { precision: 18, scale: 4 })
  betAmount: number;

  @Column('decimal', { precision: 18, scale: 4 })
  validBetAmount: number;

  @Column('decimal', { precision: 18, scale: 4 })
  prizeAmount: number;

  @Column('decimal', { precision: 18, scale: 4 })
  tipAmount: number;

  @Column()
  currency: string;

  @Column()
  productCode: number;

  @Column()
  gameCode: string;

  @Column()
  gameType: string;

  @Column()
  wagerType: string;  // NORMAL, FREEROUND

  @Column({ nullable: true })
  channelCode: string;

  @Column('jsonb', { nullable: true })
  payload: Record<string, any>;

  @Column({ nullable: true })
  settledAt: Date;

  @Column({ nullable: true })
  internalTransactionId: string;  // Reference to money-matrix transaction

  @Column({ default: false })
  reconciled: boolean;

  @Column({ nullable: true })
  reconciledAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
```

#### 5.2 Reconciliation Service

```typescript
// reconciliation.service.ts
@Injectable()
export class ReconciliationService {
  constructor(
    private gscAdapter: GscAdapter,
    private gscTransactionRepository: Repository<GscTransaction>,
    private transactionService: TransactionService
  ) {}

  async reconcilePeriod(startTime: number, endTime: number): Promise<ReconciliationReport> {
    const report: ReconciliationReport = {
      period: { start: startTime, end: endTime },
      gscWagers: 0,
      localTransactions: 0,
      matched: 0,
      mismatched: [],
      missing: {
        inGsc: [],
        inLocal: []
      }
    };

    // 1. Fetch wagers from GSC
    const gscWagers = await this.fetchAllGscWagers(startTime, endTime);
    report.gscWagers = gscWagers.length;

    // 2. Get local GSC transactions for period
    const localTxs = await this.gscTransactionRepository.find({
      where: {
        settledAt: Between(new Date(startTime), new Date(endTime))
      }
    });
    report.localTransactions = localTxs.length;

    // 3. Create lookup maps
    const gscMap = new Map(gscWagers.map(w => [w.code, w]));
    const localMap = new Map(localTxs.map(t => [t.wagerCode, t]));

    // 4. Compare records
    for (const [wagerCode, gscWager] of gscMap) {
      const localTx = localMap.get(wagerCode);

      if (!localTx) {
        report.missing.inLocal.push(wagerCode);
        continue;
      }

      // Compare amounts
      if (
        gscWager.bet_amount !== localTx.betAmount ||
        gscWager.prize_amount !== localTx.prizeAmount ||
        gscWager.status !== localTx.wagerStatus
      ) {
        report.mismatched.push({
          wagerCode,
          gsc: {
            betAmount: gscWager.bet_amount,
            prizeAmount: gscWager.prize_amount,
            status: gscWager.status
          },
          local: {
            betAmount: localTx.betAmount,
            prizeAmount: localTx.prizeAmount,
            status: localTx.wagerStatus
          }
        });
      } else {
        report.matched++;

        // Mark as reconciled
        await this.gscTransactionRepository.update(localTx.id, {
          reconciled: true,
          reconciledAt: new Date()
        });
      }
    }

    // 5. Find transactions in local but not in GSC
    for (const [wagerCode] of localMap) {
      if (!gscMap.has(wagerCode)) {
        report.missing.inGsc.push(wagerCode);
      }
    }

    return report;
  }

  async autoResolveDiscrepancies(report: ReconciliationReport): Promise<ResolutionResult> {
    const result: ResolutionResult = { resolved: 0, failed: 0, manual: [] };

    for (const mismatch of report.mismatched) {
      // Attempt automatic resolution
      if (mismatch.gsc.status === 'SETTLED' && mismatch.local.status === 'BET') {
        // GSC settled but local didn't receive deposit callback
        // Trigger manual review
        result.manual.push({
          wagerCode: mismatch.wagerCode,
          reason: 'Missing settlement callback',
          action: 'Verify with GSC and process deposit if confirmed'
        });
      }
      // Add more resolution rules as needed
    }

    return result;
  }
}
```

---

### Phase 6: Player Session Management

#### 6.1 GSC Player Mapping

```typescript
// player-mapping.service.ts
@Injectable()
export class PlayerMappingService {
  constructor(
    private playerRepository: Repository<Player>,
    private mappingRepository: Repository<GscPlayerMapping>
  ) {}

  async getOrCreateMemberAccount(playerId: string): Promise<string> {
    // Check existing mapping
    const existing = await this.mappingRepository.findOne({
      where: { playerId }
    });

    if (existing) {
      return existing.memberAccount;
    }

    // Create new mapping
    // Option 1: Use player ID directly
    // Option 2: Generate unique account
    const player = await this.playerRepository.findOne(playerId);
    const memberAccount = this.generateMemberAccount(player);

    await this.mappingRepository.save({
      playerId,
      memberAccount,
      createdAt: new Date()
    });

    return memberAccount;
  }

  async getPlayerId(memberAccount: string): Promise<string> {
    const mapping = await this.mappingRepository.findOne({
      where: { memberAccount }
    });

    if (!mapping) {
      throw new NotFoundException(`Player not found for member_account: ${memberAccount}`);
    }

    return mapping.playerId;
  }

  private generateMemberAccount(player: Player): string {
    // Options:
    // 1. Use player ID: player.id (UUID - might be too long)
    // 2. Use username: player.username
    // 3. Generate short ID: `${tenantPrefix}${shortId}`

    // Recommended: Use short hash of player ID (limit 50 chars per GSC spec)
    const hash = crypto.createHash('sha256')
      .update(player.id)
      .digest('hex')
      .substring(0, 16);

    return `${player.tenantId}_${hash}`;
  }
}
```

#### 6.2 Game Launch Session

```typescript
// game-launch.service.ts
@Injectable()
export class GameLaunchService {
  constructor(
    private gscAdapter: GscAdapter,
    private sessionService: SessionService,
    private playerMappingService: PlayerMappingService,
    private gameMappingService: GameMappingService
  ) {}

  async launchGame(
    playerId: string,
    gameId: string,
    options: LaunchOptions
  ): Promise<LaunchResult> {
    // 1. Get game mapping
    const gameMapping = await this.gameMappingService.findByInternalId(gameId);
    if (!gameMapping || gameMapping.aggregator !== 'GSC') {
      throw new BadRequestException('Game not available via GSC');
    }

    // 2. Get member account
    const memberAccount = await this.playerMappingService.getOrCreateMemberAccount(playerId);

    // 3. Get player details
    const player = await this.playerService.findById(playerId);

    // 4. Create session
    const session = await this.sessionService.create({
      playerId,
      gameId,
      metadata: {
        aggregator: 'GSC',
        productCode: gameMapping.productCode,
        externalGameId: gameMapping.externalId
      }
    });

    // 5. Launch game via GSC
    const gameUrl = await this.gscAdapter.launchGame({
      operatorCode: this.config.operatorCode,
      memberAccount,
      password: this.generateSessionPassword(session.id),
      nickname: player.username,
      currency: player.currency,
      gameCode: gameMapping.externalId,
      productCode: gameMapping.productCode,
      gameType: gameMapping.metadata.gsc.gameType,
      languageCode: this.mapLanguage(options.language),
      ip: options.playerIp,
      platform: this.mapPlatform(options.platform),
      operatorLobbyUrl: options.returnUrl || this.config.defaultLobbyUrl
    });

    return {
      url: gameUrl,
      sessionId: session.id
    };
  }
}
```

---

### Phase 7: Currency Handling

```typescript
// currency.service.ts
@Injectable()
export class GscCurrencyService {
  private ratios = GSC_CURRENCY_RATIOS;

  // Convert from internal amount to GSC amount
  toGscAmount(amount: number, currency: string): number {
    const ratio = this.ratios[currency] || 1;
    return amount / ratio;
  }

  // Convert from GSC amount to internal amount
  fromGscAmount(amount: number, currency: string): number {
    const ratio = this.ratios[currency] || 1;
    return amount * ratio;
  }

  // Get GSC currency code
  toGscCurrency(internalCurrency: string): string {
    // If we use IDR internally but need IDR2 for GSC
    const mapping = {
      'IDR': 'IDR2',  // 1:1000 ratio
      'VND': 'VND2',
      // ... other mappings
    };
    return mapping[internalCurrency] || internalCurrency;
  }
}
```

---

### Phase 8: Admin Portal Integration

#### 8.1 GSC Configuration Component

```typescript
// GscConfiguration.tsx
export function GscConfiguration() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>GSC Aggregator Configuration</CardTitle>
      </CardHeader>
      <CardContent>
        <form>
          <div>
            <Label>Environment</Label>
            <Select>
              <option value="staging">Staging</option>
              <option value="production">Production</option>
            </Select>
          </div>
          <div>
            <Label>Operator Code</Label>
            <Input type="text" maxLength={4} />
          </div>
          <div>
            <Label>Secret Key</Label>
            <Input type="password" />
          </div>
          <div>
            <Label>Callback URL</Label>
            <Input type="url" />
          </div>
          <div>
            <Label>IP Whitelist</Label>
            <Textarea placeholder="One IP per line" />
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
```

#### 8.2 Game Sync Component

```typescript
// GameSync.tsx
export function GameSync() {
  const [products, setProducts] = useState<Product[]>([]);
  const [syncing, setSyncing] = useState<Record<number, boolean>>({});

  const handleSync = async (productCode: number) => {
    setSyncing(prev => ({ ...prev, [productCode]: true }));

    const result = await adminApi.syncGscGames(productCode);

    toast({
      title: 'Sync Complete',
      description: `Created: ${result.created}, Updated: ${result.updated}`
    });

    setSyncing(prev => ({ ...prev, [productCode]: false }));
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Game Catalog Sync</CardTitle>
        <Button onClick={() => handleSync('all')}>Sync All Products</Button>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provider</TableHead>
              <TableHead>Product Code</TableHead>
              <TableHead>Games</TableHead>
              <TableHead>Last Sync</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map(product => (
              <TableRow key={product.code}>
                <TableCell>{product.name}</TableCell>
                <TableCell>{product.code}</TableCell>
                <TableCell>{product.gameCount}</TableCell>
                <TableCell>{product.lastSyncAt}</TableCell>
                <TableCell>
                  <Button
                    onClick={() => handleSync(product.code)}
                    disabled={syncing[product.code]}
                  >
                    {syncing[product.code] ? 'Syncing...' : 'Sync'}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
```

---

## Database Migrations

### Migration 1: GSC Tables

```sql
-- Aggregator game mapping
CREATE TABLE aggregator_game_mappings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  aggregator VARCHAR(50) NOT NULL,  -- 'GSC'
  external_id VARCHAR(255) NOT NULL,
  internal_game_id UUID NOT NULL REFERENCES games(id),
  product_code INTEGER,
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (aggregator, external_id)
);

-- GSC player mapping
CREATE TABLE gsc_player_mappings (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  player_id UUID NOT NULL REFERENCES players(id),
  member_account VARCHAR(50) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (player_id),
  UNIQUE (member_account)
);

-- GSC transactions log
CREATE TABLE gsc_transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  gsc_transaction_id VARCHAR(255) NOT NULL,
  wager_code VARCHAR(255) NOT NULL,
  wager_status VARCHAR(50),
  round_id VARCHAR(255),
  action VARCHAR(50),
  player_id UUID NOT NULL,
  member_account VARCHAR(50),
  amount DECIMAL(18, 4),
  bet_amount DECIMAL(18, 4),
  valid_bet_amount DECIMAL(18, 4),
  prize_amount DECIMAL(18, 4),
  tip_amount DECIMAL(18, 4),
  currency VARCHAR(10),
  product_code INTEGER,
  game_code VARCHAR(255),
  game_type VARCHAR(50),
  wager_type VARCHAR(50),
  channel_code VARCHAR(50),
  payload JSONB,
  settled_at TIMESTAMP,
  internal_transaction_id UUID,
  reconciled BOOLEAN DEFAULT FALSE,
  reconciled_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_gsc_tx_wager_code ON gsc_transactions(wager_code);
CREATE INDEX idx_gsc_tx_player ON gsc_transactions(player_id, created_at);
CREATE INDEX idx_gsc_tx_settled ON gsc_transactions(settled_at);
CREATE INDEX idx_gsc_tx_reconciled ON gsc_transactions(reconciled, created_at);

-- GSC sync status
CREATE TABLE gsc_sync_status (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  product_code INTEGER NOT NULL,
  product_name VARCHAR(255),
  games_total INTEGER DEFAULT 0,
  games_active INTEGER DEFAULT 0,
  last_sync_at TIMESTAMP,
  sync_status VARCHAR(50),  -- pending, in_progress, completed, failed
  error_message TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE (product_code)
);
```

---

## Environment Configuration

```env
# GSC Configuration
GSC_ENVIRONMENT=staging
GSC_OPERATOR_CODE=XXXX
GSC_SECRET_KEY=your-secret-key
GSC_CALLBACK_URL=https://api.yourdomain.com/v1/api/seamless
GSC_DEFAULT_CURRENCY=USD

# GSC IP Whitelist (comma-separated)
GSC_IP_WHITELIST=xxx.xxx.xxx.xxx,yyy.yyy.yyy.yyy

# Staging endpoint
GSC_STAGING_URL=https://staging.gsimw.com

# Production endpoint
GSC_PRODUCTION_URL=https://api.gsimw.com
```

---

## Testing Requirements

### Unit Tests
- Signature generation/verification
- Currency conversion with ratios
- Game type mapping
- Player account mapping

### Integration Tests
- Balance callback flow
- Withdraw callback flow
- Deposit callback flow
- Push bet data flow
- Game launch flow
- FreeRound creation/cancellation

### E2E Tests
- Full game session: launch → bet → win → settlement
- Bonus wagering tracking
- Reconciliation process

### Load Tests
- Callback endpoint throughput
- Concurrent balance queries
- Batch transaction processing

---

## Security Requirements

1. **Callback Authentication**
   - Verify MD5 signature on all callbacks
   - Validate request_time within 5-minute window
   - IP whitelist enforcement
   - Rate limiting per IP

2. **Data Protection**
   - Encrypt sensitive config in database
   - Secure storage of secret_key
   - Audit logging for all transactions

3. **Error Handling**
   - Never expose internal errors to GSC
   - Return appropriate GSC error codes
   - Log full error details internally

---

## Monitoring & Alerting

1. **Metrics to Track**
   - Callback response times
   - Success/failure rates per endpoint
   - Transaction volumes
   - Reconciliation discrepancies

2. **Alerts to Configure**
   - Callback failures > 1%
   - Response time > 2s
   - Signature verification failures
   - Reconciliation mismatches

---

## Deliverables

1. GSC Aggregator Module with full API implementation
2. Single Wallet callback handlers
3. Game catalog sync service
4. Bonus engine integration with wagering tracking
5. Reconciliation service with auto-resolution
6. Admin portal components for configuration and sync
7. Database migrations
8. Unit and integration tests
9. API documentation
10. Deployment guide

---

## Success Criteria

1. Players can launch any GSC game seamlessly
2. All transactions are accurately tracked and reconciled
3. Bonus wagering contributions are correctly calculated
4. Games appear under real provider names (not GSC)
5. Admin can manually sync game catalogs
6. Reconciliation reports show < 0.01% discrepancies
7. Callback response times < 500ms p99
8. System maintains integrity during GSC outages (circuit breaker)
