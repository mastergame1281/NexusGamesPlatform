# NexusGamesPlatform - Data Flow Architecture

## Table of Contents
1. [Communication Patterns](#communication-patterns)
2. [Kafka Event Streaming](#kafka-event-streaming)
3. [HTTP/REST Communication](#httprest-communication)
4. [Message Flow Examples](#message-flow-examples)
5. [Data Flow Diagrams](#data-flow-diagrams)
6. [Service Dependencies](#service-dependencies)

---

## Communication Patterns

NexusGamesPlatform uses a hybrid communication architecture:

1. **Synchronous (HTTP/REST):** Request-response operations requiring immediate feedback
2. **Asynchronous (Kafka):** Event-driven operations for eventual consistency
3. **Caching (Redis):** Session storage, rate limiting, temporary data

### When to Use Each Pattern

**HTTP/REST:**
- User authentication (login, JWT validation)
- Real-time balance queries
- Payment processing
- Game launches
- Admin operations

**Kafka Events:**
- Player lifecycle events (registration, verification)
- Wallet transactions (credit, debit)
- Betting events (bet placed, won, settled)
- Bonus triggers (claim, complete)
- Analytics and reporting

**Redis:**
- Session storage (refresh tokens)
- Rate limiting (API throttling)
- Temporary locks (wallet operations)
- Cache-aside pattern (player profiles)

---

## Kafka Event Streaming

### Kafka Architecture

**Cluster:** 3-broker Kafka cluster in `messaging` namespace
**Zookeeper:** 3-node ensemble for coordination
**Topics:** Partitioned by tenantId or playerId for parallel processing

### Topic Naming Convention
```
<service>.<domain>.<event>
```

Examples:
- `gammatrix.player.registered`
- `bonus.wagering.completed`
- `tenant.domain.verified`

---

## Kafka Topics Catalog

### gammatrix-core (Producer)

#### Player Events
```typescript
Topic: gammatrix.player.registered
Partition Key: playerId
Schema: {
  playerId: string;
  email: string;
  tenantId: string;
  registrationIp?: string;
  metadata?: {
    firstName?: string;
    lastName?: string;
    country?: string;
    affiliateCode?: string;
    source?: string;
    medium?: string;
    campaign?: string;
  };
  timestamp: string;
}
Consumers: bonus-engine, partner-matrix, data-hub
```

```typescript
Topic: gammatrix.player.verified
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  verificationType: 'EMAIL' | 'KYC' | 'PHONE';
  timestamp: string;
}
Consumers: bonus-engine, compliance-engine
```

```typescript
Topic: gammatrix.player.self_excluded
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  exclusionType: 'SELF_EXCLUSION' | 'COOLING_OFF' | 'TIME_OUT';
  duration?: string; // ISO 8601 duration
  reason?: string;
  timestamp: string;
}
Consumers: bonus-engine (forfeit bonuses), compliance-engine
```

```typescript
Topic: gammatrix.player.frozen
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  reason: string;
  timestamp: string;
}
Consumers: bonus-engine, money-matrix
```

#### Wallet Events
```typescript
Topic: gammatrix.wallet.credited
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  transactionId: string;
  amount: number;
  currency: string;
  type: 'DEPOSIT' | 'WIN' | 'BONUS' | 'REFUND' | 'ADJUSTMENT';
  balanceAfter: number;
  metadata?: {
    paymentMethod?: string;
    provider?: string;
    bonusId?: string;
  };
  timestamp: string;
}
Consumers: partner-matrix (FTD tracking), bonus-engine (loyalty points), data-hub
```

```typescript
Topic: gammatrix.wallet.debited
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  transactionId: string;
  amount: number;
  currency: string;
  type: 'WITHDRAWAL' | 'BET' | 'FEE' | 'ADJUSTMENT';
  balanceAfter: number;
  timestamp: string;
}
Consumers: data-hub, compliance-engine (AML monitoring)
```

```typescript
Topic: gammatrix.wallet.locked
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  amount: number;
  reason: string; // 'BONUS_WAGERING' | 'WITHDRAWAL_PENDING' | 'FRAUD_REVIEW'
  timestamp: string;
}
Consumers: bonus-engine, money-matrix
```

#### Transaction Events
```typescript
Topic: gammatrix.transaction.created
Partition Key: playerId
Schema: {
  transactionId: string;
  playerId: string;
  tenantId: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'BET' | 'WIN';
  amount: number;
  currency: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  timestamp: string;
}
Consumers: data-hub
```

```typescript
Topic: gammatrix.transaction.completed
Partition Key: playerId
Schema: {
  transactionId: string;
  playerId: string;
  tenantId: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'BET' | 'WIN' | 'BONUS';
  amount: number;
  currency: string;
  finalBalance: number;
  metadata?: any;
  timestamp: string;
}
Consumers: bonus-engine (deposit bonuses), partner-matrix, data-hub
```

```typescript
Topic: gammatrix.transaction.failed
Partition Key: playerId
Schema: {
  transactionId: string;
  playerId: string;
  tenantId: string;
  type: string;
  amount: number;
  reason: string;
  errorCode?: string;
  timestamp: string;
}
Consumers: data-hub, compliance-engine
```

#### Betting Events
```typescript
Topic: gammatrix.bet.placed
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  roundId: string;
  betId: string;
  amount: number;
  currency: string;
  gameId?: string;
  gameCategory?: string; // 'slots' | 'table-games' | 'live-casino'
  provider?: string;
  timestamp: string;
}
Consumers: bonus-engine (wagering), partner-matrix (revenue), data-hub
```

```typescript
Topic: gammatrix.bet.won
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  roundId: string;
  betId: string;
  winAmount: number;
  currency: string;
  timestamp: string;
}
Consumers: bonus-engine (loyalty points), partner-matrix, data-hub
```

```typescript
Topic: gammatrix.bet.refunded
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  roundId: string;
  betId: string;
  amount: number;
  reason: string;
  timestamp: string;
}
Consumers: bonus-engine, data-hub
```

```typescript
Topic: gammatrix.round.started
Partition Key: playerId
Schema: {
  roundId: string;
  playerId: string;
  tenantId: string;
  gameId: string;
  sessionId: string;
  timestamp: string;
}
Consumers: data-hub
```

```typescript
Topic: gammatrix.round.settled
Partition Key: playerId
Schema: {
  roundId: string;
  playerId: string;
  tenantId: string;
  gameId: string;
  betAmount: number;
  winAmount: number;
  ggr: number; // Gross Gaming Revenue
  timestamp: string;
}
Consumers: partner-matrix (GGR calculation), data-hub
```

#### Responsible Gaming Events
```typescript
Topic: gammatrix.player.limit_set
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  limitType: 'DEPOSIT' | 'WAGER' | 'LOSS' | 'SESSION_TIME';
  period: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  amount?: number;
  duration?: number; // minutes for session time
  effectiveFrom: string; // ISO 8601
  timestamp: string;
}
Consumers: compliance-engine, data-hub
```

---

### bonus-engine (Producer)

```typescript
Topic: bonus.bonus.created
Partition Key: tenantId
Schema: {
  bonusId: string;
  tenantId: string;
  name: string;
  type: 'WELCOME' | 'DEPOSIT' | 'FREE_SPINS' | 'CASHBACK';
  status: 'ACTIVE' | 'DRAFT';
  timestamp: string;
}
Consumers: data-hub
```

```typescript
Topic: bonus.bonus.claimed
Partition Key: playerId
Schema: {
  playerBonusId: string;
  bonusId: string;
  playerId: string;
  tenantId: string;
  bonusAmount: number;
  wageringRequired: number;
  expiresAt: string;
  timestamp: string;
}
Consumers: gammatrix-core (wallet lock), notification-gateway, data-hub
```

```typescript
Topic: bonus.bonus.forfeited
Partition Key: playerId
Schema: {
  playerBonusId: string;
  playerId: string;
  tenantId: string;
  reason: 'PLAYER_INITIATED' | 'EXPIRED' | 'VIOLATION' | 'SELF_EXCLUSION';
  timestamp: string;
}
Consumers: gammatrix-core (unlock wallet), notification-gateway
```

```typescript
Topic: bonus.bonus.completed
Partition Key: playerId
Schema: {
  playerBonusId: string;
  playerId: string;
  tenantId: string;
  convertedAmount: number;
  totalWagered: number;
  timestamp: string;
}
Consumers: gammatrix-core (convert to real money), notification-gateway
```

```typescript
Topic: bonus.wagering.completed
Partition Key: playerId
Schema: {
  playerBonusId: string;
  playerId: string;
  tenantId: string;
  totalWagered: number;
  convertedAmount: number;
  timestamp: string;
}
Consumers: notification-gateway, data-hub
```

```typescript
Topic: bonus.loyalty.points_awarded
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  points: number;
  reason: 'bet_placed' | 'bet_win' | 'deposit' | 'manual';
  currentTotal: number;
  timestamp: string;
}
Consumers: notification-gateway, data-hub
```

```typescript
Topic: bonus.loyalty.tier_upgraded
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  oldTier: string;
  newTier: string;
  benefits: string[];
  timestamp: string;
}
Consumers: notification-gateway, data-hub
```

```typescript
Topic: bonus.achievement.unlocked
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  achievementId: string;
  achievementName: string;
  reward?: {
    type: 'BONUS' | 'FREE_SPINS' | 'LOYALTY_POINTS';
    value: number;
  };
  timestamp: string;
}
Consumers: notification-gateway, data-hub
```

```typescript
Topic: bonus.player.level_up
Partition Key: playerId
Schema: {
  playerId: string;
  tenantId: string;
  oldLevel: number;
  newLevel: number;
  xpTotal: number;
  timestamp: string;
}
Consumers: notification-gateway, data-hub
```

---

### white-label-engine (Producer)

```typescript
Topic: tenant.created
Partition Key: tenantId
Schema: {
  tenantId: string;
  name: string;
  status: 'PENDING' | 'ACTIVE';
  tier: 'STARTER' | 'PROFESSIONAL' | 'ENTERPRISE';
  createdBy: string;
  timestamp: string;
}
Consumers: All services (create tenant-specific schemas/configs)
```

```typescript
Topic: tenant.provisioned
Partition Key: tenantId
Schema: {
  tenantId: string;
  databaseSchema: string;
  apiKeys: {
    public: string;
    internal: string;
  };
  timestamp: string;
}
Consumers: api-gateway, data-hub
```

```typescript
Topic: tenant.domain.verified
Partition Key: tenantId
Schema: {
  tenantId: string;
  domain: string;
  sslCertificate: string;
  timestamp: string;
}
Consumers: api-gateway (route configuration)
```

```typescript
Topic: tenant.subscription.created
Partition Key: tenantId
Schema: {
  tenantId: string;
  plan: string;
  billingPeriod: 'MONTHLY' | 'ANNUAL';
  amount: number;
  currency: string;
  timestamp: string;
}
Consumers: data-hub, notification-gateway
```

---

### Kafka Consumer Groups

**Consumer Group:** bonus-engine-group
- Service: bonus-engine
- Topics: gammatrix.player.registered, gammatrix.bet.placed, gammatrix.bet.won, gammatrix.transaction.completed
- Partitions: Auto-assigned by Kafka
- Scaling: Add replicas to distribute partitions

**Consumer Group:** partner-matrix-group
- Service: partner-matrix
- Topics: gammatrix.player.registered, gammatrix.wallet.credited, game.bet.placed, game.round.completed
- Purpose: Track conversions, calculate commissions

**Consumer Group:** data-hub-group
- Service: data-hub
- Topics: All topics (wildcard subscription)
- Purpose: Analytics aggregation, real-time dashboards

**Consumer Group:** notification-gateway-group
- Service: notification-gateway
- Topics: bonus.*, tenant.*, gammatrix.player.*
- Purpose: Send email/SMS notifications

---

## HTTP/REST Communication

### Service-to-Service HTTP Calls

#### auth-service (Central Authentication)

All services validate JWT tokens with auth-service:

```typescript
POST /api/v1/internal/tokens/introspect
Headers:
  X-Internal-Api-Key: <internal-api-key>
  Content-Type: application/json
Body:
  {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
Response:
  {
    "active": true,
    "sub": "user-uuid",
    "email": "player@example.com",
    "type": "player",
    "tenantId": "tenant-abc",
    "roles": ["player"],
    "exp": 1640000000
  }
```

Get user profile:
```typescript
GET /api/v1/internal/users/{userId}
Headers:
  X-Internal-Api-Key: <internal-api-key>
Response:
  {
    "id": "user-uuid",
    "email": "player@example.com",
    "username": "player123",
    "type": "player",
    "status": "active",
    "emailVerified": true,
    "tenantId": "tenant-abc"
  }
```

---

#### gammatrix-core (Player & Wallet Operations)

Create player (internal - called by auth-service):
```typescript
POST /api/v1/internal/players
Headers:
  X-Internal-Api-Key: <internal-api-key>
Body:
  {
    "userId": "user-uuid",
    "email": "player@example.com",
    "username": "player123",
    "tenantId": "tenant-abc",
    "currency": "USD",
    "country": "US",
    "affiliateCode": "AFF123"
  }
Response:
  {
    "playerId": "player-uuid",
    "userId": "user-uuid",
    "walletId": "wallet-uuid",
    "balance": 0
  }
```

Credit wallet (internal - called by money-matrix):
```typescript
POST /api/v1/internal/wallets/credit
Headers:
  X-Internal-Api-Key: <internal-api-key>
Body:
  {
    "playerId": "player-uuid",
    "tenantId": "tenant-abc",
    "amount": 100.00,
    "currency": "USD",
    "type": "DEPOSIT",
    "transactionId": "txn-uuid",
    "metadata": {
      "paymentMethod": "credit_card",
      "provider": "stripe"
    }
  }
Response:
  {
    "success": true,
    "balance": 100.00,
    "transactionId": "txn-uuid"
  }
```

Debit wallet (called by casino-engine for bets):
```typescript
POST /api/v1/internal/wallets/debit
Headers:
  X-Internal-Api-Key: <internal-api-key>
Body:
  {
    "playerId": "player-uuid",
    "tenantId": "tenant-abc",
    "amount": 10.00,
    "currency": "USD",
    "type": "BET",
    "roundId": "round-uuid",
    "gameId": "game-123"
  }
Response:
  {
    "success": true,
    "balance": 90.00,
    "transactionId": "txn-uuid"
  }
```

---

#### bonus-engine (Bonus Operations)

Get player bonuses (called by gammatrix-core):
```typescript
GET /api/v1/internal/players/{playerId}/bonuses?tenantId=tenant-abc
Headers:
  X-Internal-Api-Key: <internal-api-key>
Response:
  {
    "activeBonuses": [
      {
        "playerBonusId": "pb-uuid",
        "bonusId": "bonus-uuid",
        "bonusAmount": 50.00,
        "wageringRequired": 1000.00,
        "wageringCompleted": 250.00,
        "expiresAt": "2024-12-31T23:59:59Z"
      }
    ]
  }
```

---

#### money-matrix (Payment Processing)

Process deposit (called by admin portal):
```typescript
POST /api/v1/transactions/deposit
Headers:
  Authorization: Bearer <jwt>
  X-Tenant-ID: tenant-abc
Body:
  {
    "playerId": "player-uuid",
    "amount": 100.00,
    "currency": "USD",
    "paymentMethod": "credit_card",
    "cardToken": "tok_abc123",
    "provider": "stripe"
  }
Response:
  {
    "transactionId": "txn-uuid",
    "status": "COMPLETED",
    "amount": 100.00,
    "fee": 2.50,
    "netAmount": 97.50
  }
```

---

#### partner-matrix (Affiliate Operations)

Create affiliate (internal - called by auth-service):
```typescript
POST /api/v1/internal/affiliates
Headers:
  X-Internal-Api-Key: <internal-api-key>
Body:
  {
    "userId": "user-uuid",
    "email": "affiliate@example.com",
    "tenantId": "tenant-abc",
    "companyName": "Affiliate Inc",
    "website": "https://affiliate.com"
  }
Response:
  {
    "affiliateId": "aff-uuid",
    "code": "AFF123",
    "trackingUrl": "https://platform.com/?ref=AFF123"
  }
```

---

#### casino-engine (Game Launch)

Launch game:
```typescript
POST /v1/api/launch
Headers:
  Authorization: Bearer <jwt>
  X-Tenant-ID: tenant-abc
Body:
  {
    "playerId": "player-uuid",
    "gameId": "game-123",
    "provider": "pragmatic",
    "mode": "real" // or "demo"
  }
Response:
  {
    "sessionId": "session-uuid",
    "launchUrl": "https://provider.com/launch?token=xyz&game=game-123",
    "expiresIn": 300 // seconds
  }
```

---

### Circuit Breaker Pattern

All HTTP calls use circuit breakers to prevent cascading failures:

```typescript
// From bonus-engine/auth-service.client.ts
await this.circuitBreaker.execute(
  'auth-service-validate-token',
  async () => {
    const result = await firstValueFrom(
      this.httpService.post(
        `${this.config.baseUrl}/api/v1/internal/tokens/introspect`,
        { token },
        {
          headers: { 'X-Internal-Api-Key': this.config.apiKey },
          timeout: this.config.timeout // 5000ms
        }
      )
    );
    return result.data;
  }
);
```

**Circuit Breaker States:**
- CLOSED: Normal operation, requests pass through
- OPEN: Too many failures (5 consecutive), requests fail fast
- HALF_OPEN: Test request to check if service recovered

---

## Message Flow Examples

### Example 1: Player Registration Flow

**Actors:** Player, auth-service, gammatrix-core, partner-matrix, bonus-engine

**Synchronous Flow (HTTP):**
```
1. Player -> auth-service: POST /api/v1/identity/register
   {
     "email": "player@example.com",
     "password": "SecurePass123!",
     "tenantId": "tenant-abc",
     "metadata": {
       "affiliateCode": "AFF123",
       "country": "US",
       "currency": "USD"
     }
   }

2. auth-service: Hash password with bcrypt
3. auth-service: Create user in auth_db
4. auth-service -> gammatrix-core: POST /api/v1/internal/players
   (HTTP with retry: 3 attempts, exponential backoff)
5. gammatrix-core: Create player and wallet in gammatrix_db
6. gammatrix-core -> auth-service: 200 OK { playerId, walletId }
7. auth-service: Issue JWT tokens
8. auth-service -> Player: 200 OK { accessToken, refreshToken, user }
```

**Asynchronous Flow (Kafka):**
```
9. gammatrix-core -> Kafka: Publish to 'gammatrix.player.registered'
   {
     "playerId": "player-uuid",
     "email": "player@example.com",
     "tenantId": "tenant-abc",
     "metadata": { "affiliateCode": "AFF123" }
   }

10. bonus-engine <- Kafka: Consume 'gammatrix.player.registered'
11. bonus-engine: Check for auto-claim welcome bonuses
12. bonus-engine: Create PlayerBonus record (status: ACTIVE)
13. bonus-engine -> Kafka: Publish to 'bonus.bonus.claimed'

14. partner-matrix <- Kafka: Consume 'gammatrix.player.registered'
15. partner-matrix: Resolve affiliateCode to affiliateId
16. partner-matrix: Create PlayerAttribution record
17. partner-matrix: Track conversion for affiliate

18. notification-gateway <- Kafka: Consume 'gammatrix.player.registered'
19. notification-gateway: Send welcome email
```

**Saga Compensation (if step 4 fails):**
```
4. gammatrix-core -> auth-service: 500 Internal Server Error
5. auth-service: Delete user from auth_db (compensation)
6. auth-service -> Player: 400 Bad Request { error: "Failed to create player profile" }
```

---

### Example 2: Deposit and Bonus Claim Flow

**Actors:** Player, money-matrix, gammatrix-core, bonus-engine, partner-matrix

**Synchronous Flow:**
```
1. Player -> money-matrix: POST /api/v1/transactions/deposit
   {
     "playerId": "player-uuid",
     "amount": 100.00,
     "currency": "USD",
     "paymentMethod": "credit_card",
     "cardToken": "tok_abc123"
   }

2. money-matrix: Validate with payment provider (Stripe)
3. money-matrix: Store transaction (status: PENDING)
4. money-matrix -> Stripe API: Create charge
5. Stripe -> money-matrix: 200 OK { chargeId, status: succeeded }
6. money-matrix: Update transaction (status: COMPLETED)
7. money-matrix -> gammatrix-core: POST /api/v1/internal/wallets/credit
8. gammatrix-core: Credit wallet, update balance
9. gammatrix-core -> money-matrix: 200 OK { balance: 100.00 }
10. money-matrix -> Player: 200 OK { transactionId, balance }
```

**Asynchronous Flow:**
```
11. gammatrix-core -> Kafka: Publish to 'gammatrix.wallet.credited'
    {
      "playerId": "player-uuid",
      "tenantId": "tenant-abc",
      "amount": 100.00,
      "type": "DEPOSIT",
      "metadata": { "paymentMethod": "credit_card" }
    }

12. bonus-engine <- Kafka: Consume 'gammatrix.wallet.credited'
13. bonus-engine: Check if first deposit (FTD)
14. bonus-engine: Find matching deposit bonus (100% up to $200)
15. bonus-engine: Create PlayerBonus (amount: 100.00, wagering: 2000.00)
16. bonus-engine -> Kafka: Publish to 'bonus.bonus.claimed'

17. partner-matrix <- Kafka: Consume 'gammatrix.wallet.credited'
18. partner-matrix: Check if FTD
19. partner-matrix: Update PlayerAttribution (firstDepositDate, firstDepositAmount)
20. partner-matrix: Check CPA commission rules (FTD requirement)
21. partner-matrix: Create Commission record (type: CPA, amount: $50)
22. partner-matrix: Trigger postback to affiliate network
```

---

### Example 3: Bet Placed and Wagering Flow

**Actors:** Player, casino-engine, gammatrix-core, bonus-engine, partner-matrix

**Synchronous Flow:**
```
1. Player places bet in game (via aggregator integration)
2. Aggregator -> casino-engine: POST /v1/api/callback/seamless-wallet
   {
     "action": "BET",
     "playerId": "player-uuid",
     "roundId": "round-uuid",
     "amount": 10.00,
     "gameId": "game-123"
   }

3. casino-engine -> gammatrix-core: POST /api/v1/internal/wallets/debit
4. gammatrix-core: Check balance (100.00 >= 10.00)
5. gammatrix-core: Check bonus balance first (priority: bonus -> real)
6. gammatrix-core: Debit from real balance
7. gammatrix-core: Create Transaction record (type: BET)
8. gammatrix-core -> casino-engine: 200 OK { balance: 90.00 }
9. casino-engine -> Aggregator: 200 OK { balance: 90.00 }
```

**Asynchronous Flow:**
```
10. gammatrix-core -> Kafka: Publish to 'gammatrix.bet.placed'
    {
      "playerId": "player-uuid",
      "roundId": "round-uuid",
      "betId": "bet-uuid",
      "amount": 10.00,
      "gameId": "game-123",
      "gameCategory": "slots"
    }

11. bonus-engine <- Kafka: Consume 'gammatrix.bet.placed'
12. bonus-engine: Find active PlayerBonus records
13. bonus-engine: Calculate contribution (slots = 100%)
14. bonus-engine: Update WageringTransaction (wagered: 10.00)
15. bonus-engine: Check if wagering completed (10/2000)
16. bonus-engine: Award gamification points (1 point per $1 bet)

17. partner-matrix <- Kafka: Consume 'gammatrix.bet.placed'
18. partner-matrix: Find PlayerAttribution
19. partner-matrix: Accumulate activity for commission period
20. partner-matrix: Update AffiliateActivity (bets: +10.00)
```

---

### Example 4: Game Round Settlement (Win)

**Synchronous Flow:**
```
1. Game round ends, player wins
2. Aggregator -> casino-engine: POST /v1/api/callback/seamless-wallet
   {
     "action": "WIN",
     "playerId": "player-uuid",
     "roundId": "round-uuid",
     "amount": 50.00
   }

3. casino-engine -> gammatrix-core: POST /api/v1/internal/wallets/credit
4. gammatrix-core: Credit wallet with win amount
5. gammatrix-core: Create Transaction record (type: WIN)
6. gammatrix-core -> casino-engine: 200 OK { balance: 140.00 }
7. casino-engine -> Aggregator: 200 OK { balance: 140.00 }
```

**Asynchronous Flow:**
```
8. gammatrix-core -> Kafka: Publish to 'gammatrix.bet.won'
   {
     "playerId": "player-uuid",
     "roundId": "round-uuid",
     "winAmount": 50.00
   }

9. gammatrix-core -> Kafka: Publish to 'gammatrix.round.settled'
   {
     "roundId": "round-uuid",
     "playerId": "player-uuid",
     "betAmount": 10.00,
     "winAmount": 50.00,
     "ggr": -40.00 // House lost money
   }

10. bonus-engine <- Kafka: Consume 'gammatrix.bet.won'
11. bonus-engine: Award loyalty points (50 * 0.05 = 2.5 points)
12. bonus-engine: Check achievements (big win, consecutive wins)
13. bonus-engine -> Kafka: Publish to 'bonus.loyalty.points_awarded'

14. partner-matrix <- Kafka: Consume 'gammatrix.round.settled'
15. partner-matrix: Calculate GGR for affiliate (-40.00)
16. partner-matrix: Update AffiliateActivity (ggr: -40.00)
17. partner-matrix: Note: Negative GGR, no revenue share this round
```

---

### Example 5: Wagering Completion Flow

**Asynchronous Flow:**
```
1. bonus-engine: Player reaches wagering requirement (2000/2000)
2. bonus-engine: Update PlayerBonus (status: WAGERING_COMPLETED)
3. bonus-engine: Convert bonus balance to real balance (50.00)
4. bonus-engine -> gammatrix-core: POST /api/v1/internal/wallets/convert-bonus
   {
     "playerId": "player-uuid",
     "amount": 50.00,
     "playerBonusId": "pb-uuid"
   }

5. gammatrix-core: Move 50.00 from bonus balance to real balance
6. gammatrix-core: Unlock any locked funds
7. gammatrix-core -> bonus-engine: 200 OK

8. bonus-engine -> Kafka: Publish to 'bonus.wagering.completed'
   {
     "playerBonusId": "pb-uuid",
     "playerId": "player-uuid",
     "convertedAmount": 50.00,
     "totalWagered": 2000.00
   }

9. bonus-engine -> Kafka: Publish to 'bonus.bonus.completed'
   {
     "playerBonusId": "pb-uuid",
     "playerId": "player-uuid",
     "convertedAmount": 50.00
   }

10. notification-gateway <- Kafka: Consume 'bonus.bonus.completed'
11. notification-gateway: Send congratulations email
    "Congratulations! You've completed your bonus wagering. $50 has been added to your real balance."
```

---

## Data Flow Diagrams

### High-Level Event Flow

```
┌──────────────────────────────────────────────────────────────────────┐
│                    PLAYER LIFECYCLE EVENTS                            │
└──────────────────────────────────────────────────────────────────────┘

Player Registration
───────────────────
  Player
    │
    ▼
  auth-service (HTTP)
    │
    ├─► gammatrix-core (HTTP - create player)
    │
    └─► JWT Tokens ─► Player

  gammatrix-core
    │
    └─► Kafka: player.registered
          │
          ├─► bonus-engine (auto-claim welcome bonus)
          ├─► partner-matrix (track attribution)
          ├─► notification-gateway (welcome email)
          └─► data-hub (analytics)


Deposit Flow
────────────
  Player
    │
    ▼
  money-matrix (HTTP)
    │
    ├─► Payment Provider (Stripe, PayPal)
    │
    └─► gammatrix-core (HTTP - credit wallet)

  gammatrix-core
    │
    └─► Kafka: wallet.credited
          │
          ├─► bonus-engine (deposit bonus)
          ├─► partner-matrix (FTD tracking)
          └─► data-hub (revenue analytics)


Betting Flow
────────────
  Aggregator (Game Provider)
    │
    ▼
  casino-engine (HTTP callback)
    │
    └─► gammatrix-core (HTTP - debit wallet)

  gammatrix-core
    │
    └─► Kafka: bet.placed
          │
          ├─► bonus-engine (wagering progress)
          ├─► partner-matrix (revenue tracking)
          └─► data-hub (betting analytics)

  Game round ends
    │
  gammatrix-core
    │
    └─► Kafka: bet.won, round.settled
          │
          ├─► bonus-engine (loyalty points)
          ├─► partner-matrix (GGR calculation)
          └─► data-hub (game analytics)
```

---

### Service Dependency Graph

```
                         ┌─────────────────┐
                         │  auth-service   │
                         │ (Authentication)│
                         └────────┬────────┘
                                  │
                                  │ JWT Validation
                                  │
         ┌────────────────────────┼────────────────────────┐
         │                        │                        │
         ▼                        ▼                        ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│ gammatrix-core  │    │  bonus-engine   │    │  money-matrix   │
│                 │    │                 │    │                 │
│ Publishes:      │    │ Consumes:       │    │ Calls:          │
│ • player.*      │◄───┤ • player.*      │    │ • gammatrix-core│
│ • wallet.*      │    │ • wallet.*      │    │   (credit)      │
│ • bet.*         │    │ • bet.*         │    └─────────────────┘
│ • transaction.* │    │ • transaction.* │
└────────┬────────┘    │                 │
         │             │ Publishes:      │
         │             │ • bonus.*       │
         │             │ • wagering.*    │
         │             │ • loyalty.*     │
         │             └─────────────────┘
         │
         │
         ▼
┌─────────────────┐    ┌─────────────────┐
│ partner-matrix  │    │   data-hub      │
│                 │    │                 │
│ Consumes:       │    │ Consumes:       │
│ • player.*      │    │ • ALL EVENTS    │
│ • wallet.*      │    │                 │
│ • bet.*         │    │ Aggregates:     │
│ • round.*       │    │ • Analytics     │
│                 │    │ • Dashboards    │
│ Publishes:      │    │ • Reports       │
│ • (external     │    └─────────────────┘
│    postbacks)   │
└─────────────────┘
```

---

## Service Dependencies

### auth-service
**HTTP Dependencies:**
- gammatrix-core (create player on registration)
- partner-matrix (create affiliate on registration)

**Database Dependencies:**
- PostgreSQL (auth_db)
- Redis (sessions, refresh tokens)

**No Kafka Dependencies** (producer or consumer)

---

### gammatrix-core
**HTTP Dependencies:**
- auth-service (JWT validation via circuit breaker)

**Kafka Dependencies:**
- Producer: All player, wallet, transaction, betting events
- Consumer: None (pure producer)

**Database Dependencies:**
- PostgreSQL (gammatrix_db)
- Redis (optional caching)

---

### bonus-engine
**HTTP Dependencies:**
- auth-service (JWT validation)
- gammatrix-core (player verification, bonus balance operations)

**Kafka Dependencies:**
- Producer: bonus.*, wagering.*, loyalty.*, gamification.*
- Consumer: gammatrix.player.*, gammatrix.bet.*, gammatrix.transaction.*

**Database Dependencies:**
- PostgreSQL (bonus_db)

---

### money-matrix
**HTTP Dependencies:**
- auth-service (JWT validation)
- gammatrix-core (wallet credit/debit)
- External payment providers (Stripe, PayPal, etc.)

**Kafka Dependencies:**
- Producer: payment.* (future)
- Consumer: None (currently)

**Database Dependencies:**
- PostgreSQL (payments_db)
- Redis (rate limiting, queue)

---

### partner-matrix
**HTTP Dependencies:**
- auth-service (JWT validation)
- External affiliate networks (postback URLs)

**Kafka Dependencies:**
- Producer: None
- Consumer: gammatrix.player.*, gammatrix.wallet.*, game.bet.*, game.round.*

**Database Dependencies:**
- PostgreSQL (partners_db, Prisma ORM)

---

### casino-engine
**HTTP Dependencies:**
- auth-service (JWT validation)
- gammatrix-core (wallet operations)
- game-catalog (game metadata)
- External aggregators (GSC, Relax, Softswiss)

**Kafka Dependencies:**
- Producer: None (currently)
- Consumer: None (currently)

**Database Dependencies:**
- PostgreSQL (casino_db)

---

### white-label-engine
**HTTP Dependencies:**
- auth-service (JWT validation)

**Kafka Dependencies:**
- Producer: tenant.*
- Consumer: None

**Database Dependencies:**
- PostgreSQL (tenants_db)

---

### data-hub
**HTTP Dependencies:**
- auth-service (JWT validation)

**Kafka Dependencies:**
- Producer: None
- Consumer: ALL TOPICS (wildcard subscription)

**Database Dependencies:**
- TimescaleDB (time-series analytics)
- Redis (caching)

---

## Resilience and Error Handling

### Circuit Breaker Configuration

```typescript
{
  failureThreshold: 5,        // Open circuit after 5 failures
  successThreshold: 2,        // Close circuit after 2 successes in half-open
  timeout: 60000,             // 60 seconds cooldown
  resetTimeout: 30000,        // 30 seconds to half-open
}
```

### Retry Strategies

**HTTP Calls:**
- Initial retry: 100ms delay
- Max retries: 5
- Exponential backoff: 2^attempt * 100ms

**Kafka Consumers:**
- Auto-retry via kafkajs
- Dead letter queue (DLQ) for poison messages
- Manual intervention for DLQ processing

### Timeout Configuration

**HTTP Timeouts:**
- auth-service introspection: 5000ms
- gammatrix-core wallet operations: 10000ms
- External payment providers: 30000ms
- Aggregator game launch: 15000ms

**Kafka Timeouts:**
- Producer transaction timeout: 30000ms
- Consumer session timeout: 30000ms
- Consumer heartbeat interval: 3000ms

---

## Performance Optimization

### Caching Strategy

**Redis Caching:**
- User profiles: TTL 15 minutes
- Game catalog: TTL 1 hour
- Tenant configurations: TTL 24 hours
- Session tokens: TTL = refresh token expiry

### Database Indexing

**Critical Indexes:**
```sql
-- Tenant isolation
CREATE INDEX idx_bonus_tenant ON bonuses(tenantId);
CREATE INDEX idx_player_tenant ON players(tenantId);

-- Performance queries
CREATE INDEX idx_bonus_tenant_status ON bonuses(tenantId, status);
CREATE INDEX idx_transaction_player_created ON transactions(playerId, createdAt DESC);
CREATE INDEX idx_player_bonus_player_status ON player_bonuses(playerId, status);
```

### Kafka Partitioning

**Partition Strategy:**
- Player events: Partitioned by playerId
- Tenant events: Partitioned by tenantId
- Default partitions: 12 (matches Kafka broker count * 4)

**Benefits:**
- Parallel processing across consumer instances
- Event ordering guaranteed per partition key
- Horizontal scaling via consumer groups

---

## Monitoring and Observability

### Kafka Metrics (Future)

- Message throughput (messages/sec)
- Consumer lag (messages behind)
- Producer latency (p50, p95, p99)
- Partition rebalancing events

### HTTP Metrics (Future)

- Request latency (p50, p95, p99)
- Error rates (4xx, 5xx)
- Circuit breaker state (open, closed, half-open)
- Service dependency health

### Business Metrics

- Player registration rate
- Deposit conversion rate (FTD)
- Bonus claim rate
- Wagering completion rate
- GGR per player
- Affiliate conversion rate

---

## Conclusion

NexusGamesPlatform uses a hybrid communication architecture:

1. **Synchronous HTTP** for real-time operations requiring immediate consistency
2. **Asynchronous Kafka** for event-driven workflows and eventual consistency
3. **Circuit breakers and retries** for resilience and fault tolerance
4. **Internal API security** via X-Internal-Api-Key headers
5. **Kafka consumer groups** for horizontal scaling and parallel processing

This architecture ensures:
- Low latency for critical operations (authentication, betting)
- High throughput for analytics and reporting
- Loose coupling between services
- Resilience to service failures
- Horizontal scalability

The event-driven architecture allows for complex workflows (player registration, bonus claims, commission calculations) without tight coupling, making the platform maintainable and extensible.
