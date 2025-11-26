# Gammatrix Core Kafka Events

## Overview

Gammatrix Core publishes events to Kafka for real-time communication with downstream services. It also consumes events from other services for bonus processing and player tracking.

**Kafka Configuration:**
```yaml
KAFKA_ENABLED=true
KAFKA_BROKERS=kafka.messaging:9092
KAFKA_CLIENT_ID=gammatrix-core
KAFKA_GROUP_ID=gammatrix-core-group
```

---

## Published Events (Producer)

### Wallet Events

#### `gammatrix.wallet.credited`
Published when funds are credited to a wallet.

**Topic:** `gammatrix.wallet.credited`

**Payload:**
```json
{
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "amount": "100.00",
  "currency": "USD",
  "type": "DEPOSIT",
  "balanceBefore": "500.00",
  "balanceAfter": "600.00",
  "transactionId": "tx-uuid",
  "metadata": {
    "source": "DEPOSIT",
    "providerCode": "stripe",
    "externalTransactionId": "pi_xxx"
  },
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

**Consumers:**
- `bonus-engine` - Trigger deposit bonuses
- `analytics` - Track deposit metrics
- `notification-service` - Send deposit confirmation

---

#### `gammatrix.wallet.debited`
Published when funds are debited from a wallet.

**Topic:** `gammatrix.wallet.debited`

**Payload:**
```json
{
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "amount": "50.00",
  "currency": "USD",
  "type": "BET",
  "balanceBefore": "600.00",
  "balanceAfter": "550.00",
  "transactionId": "round-123",
  "metadata": {
    "gameId": "book-of-ra",
    "roundId": "round-123"
  },
  "timestamp": "2024-01-15T10:35:00.000Z",
  "source": "gammatrix-core"
}
```

**Consumers:**
- `bonus-engine` - Update wagering progress
- `analytics` - Track bet metrics

---

#### `gammatrix.wallet.locked`
Published when a wallet is locked.

**Topic:** `gammatrix.wallet.locked`

**Payload:**
```json
{
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "reason": "Suspicious activity detected",
  "lockedBy": "admin-uuid",
  "timestamp": "2024-01-15T10:40:00.000Z",
  "source": "gammatrix-core"
}
```

---

#### `gammatrix.wallet.unlocked`
Published when a wallet is unlocked.

**Topic:** `gammatrix.wallet.unlocked`

---

### Transaction Events

#### `gammatrix.transaction.created`
Published when a new transaction is created.

**Topic:** `gammatrix.transaction.created`

**Payload:**
```json
{
  "transactionId": "tx-uuid",
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "type": "DEPOSIT",
  "amount": "100.00",
  "currency": "USD",
  "status": "PENDING",
  "externalId": "external-ref",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

---

#### `gammatrix.transaction.completed`
Published when a transaction is successfully completed.

**Topic:** `gammatrix.transaction.completed`

**Payload:**
```json
{
  "transactionId": "tx-uuid",
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "type": "DEPOSIT",
  "amount": "100.00",
  "currency": "USD",
  "status": "COMPLETED",
  "balanceAfter": "600.00",
  "processedAt": "2024-01-15T10:30:05.000Z",
  "timestamp": "2024-01-15T10:30:05.000Z",
  "source": "gammatrix-core"
}
```

---

#### `gammatrix.transaction.failed`
Published when a transaction fails.

**Topic:** `gammatrix.transaction.failed`

**Payload:**
```json
{
  "transactionId": "tx-uuid",
  "walletId": "wallet-uuid",
  "playerId": "player-uuid",
  "type": "WITHDRAWAL",
  "amount": "200.00",
  "currency": "USD",
  "status": "FAILED",
  "errorCode": "INSUFFICIENT_FUNDS",
  "errorMessage": "Not enough balance",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

---

### Player Events

#### `gammatrix.player.registered`
Published when a new player registers.

**Topic:** `gammatrix.player.registered`

**Payload:**
```json
{
  "playerId": "player-uuid",
  "email": "player@example.com",
  "username": "player123",
  "tenantId": "default",
  "country": "US",
  "currency": "USD",
  "registrationIp": "192.168.1.1",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

**Consumers:**
- `bonus-engine` - Award welcome bonus
- `email-service` - Send welcome email
- `analytics` - Track registration

---

#### `gammatrix.player.verified`
Published when a player completes verification (email/KYC).

**Topic:** `gammatrix.player.verified`

**Payload:**
```json
{
  "playerId": "player-uuid",
  "verificationType": "EMAIL",
  "verifiedAt": "2024-01-15T10:30:00.000Z",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

---

#### `gammatrix.player.self_excluded`
Published when a player self-excludes.

**Topic:** `gammatrix.player.self_excluded`

**Payload:**
```json
{
  "playerId": "player-uuid",
  "duration": "6_MONTHS",
  "excludedUntil": "2024-07-15T00:00:00.000Z",
  "reason": "Personal request",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

**Consumers:**
- `casino-engine` - Block game access
- `notification-service` - Send confirmation
- `compliance` - Record for audit

---

#### `gammatrix.player.frozen`
Published when a player account is frozen (compliance/fraud).

**Topic:** `gammatrix.player.frozen`

---

### Session Events

#### `gammatrix.session.started`
Published when a player session starts.

**Topic:** `gammatrix.session.started`

**Payload:**
```json
{
  "sessionId": "session-uuid",
  "playerId": "player-uuid",
  "ipAddress": "192.168.1.1",
  "userAgent": "Mozilla/5.0...",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "gammatrix-core"
}
```

---

#### `gammatrix.session.ended`
Published when a player session ends.

**Topic:** `gammatrix.session.ended`

**Payload:**
```json
{
  "sessionId": "session-uuid",
  "playerId": "player-uuid",
  "duration": 3600,
  "endReason": "LOGOUT",
  "timestamp": "2024-01-15T11:30:00.000Z",
  "source": "gammatrix-core"
}
```

---

## Consumed Events (Consumer)

Gammatrix Core consumes events from other services, primarily for bonus engine functionality.

### Subscribed Topics

| Topic | Description | Handler |
|-------|-------------|---------|
| `game.bet.placed` | Game bet placed | `WageringListener.handleBetPlaced` |
| `game.round.completed` | Game round completed | `WageringListener.handleGameRoundCompleted` |
| `transaction.deposit.completed` | Deposit completed | `WageringListener.handleDepositCompleted` |
| `player.registered` | New player registration | `WageringListener.handlePlayerRegistered` |
| `player.win.streak` | Player win streak detected | `WageringListener.handleWinStreak` |
| `player.referral.completed` | Referral completed | `WageringListener.handleReferralCompleted` |
| `player.daily.login` | Daily login event | `WageringListener.handleDailyLogin` |

### Event Handlers

#### Bet Placed Handler
Updates bonus wagering progress when player places a bet.

```typescript
// Input event: game.bet.placed
{
  "playerId": "player-uuid",
  "gameId": "book-of-ra",
  "betAmount": "5.00",
  "currency": "USD",
  "gameType": "SLOT",
  "wageringContribution": 1.0
}

// Processing:
// 1. Find active bonus for player
// 2. Calculate contribution: betAmount * wageringContribution
// 3. Update wagered amount
// 4. Check if wagering complete
```

#### Deposit Completed Handler
Triggers deposit match bonuses.

```typescript
// Input event: transaction.deposit.completed
{
  "playerId": "player-uuid",
  "amount": "100.00",
  "currency": "USD",
  "isFirstDeposit": true,
  "paymentMethod": "card"
}

// Processing:
// 1. Check active deposit campaigns
// 2. Calculate bonus amount (e.g., 100% match)
// 3. Award bonus to player's bonus wallet
```

---

## Kafka Service Implementation

### Producer Usage

```typescript
// src/modules/wallet/wallet.service.ts

import { KafkaService, KafkaTopics } from '@shared/kafka/kafka.service';

@Injectable()
export class WalletService {
  constructor(private kafkaService: KafkaService) {}

  async credit(walletId: string, amount: number, type: string, metadata: any) {
    // ... perform credit operation ...

    // Publish event
    await this.kafkaService.publish(
      KafkaTopics.WALLET_CREDITED,
      {
        walletId,
        playerId: wallet.playerId,
        amount: amount.toString(),
        currency: wallet.currency,
        type,
        balanceBefore: balanceBefore.toString(),
        balanceAfter: wallet.balance.toString(),
        transactionId: metadata.transactionId,
        metadata,
      },
      walletId, // Use walletId as message key for ordering
    );

    return wallet;
  }
}
```

### Consumer Setup

```typescript
// src/modules/bonus/listeners/kafka.consumer.ts

@Injectable()
export class KafkaConsumerService implements OnModuleInit {
  async onModuleInit() {
    await this.consumer.subscribe({
      topics: [
        'game.bet.placed',
        'game.round.completed',
        'transaction.deposit.completed',
        'player.registered',
        'player.win.streak',
        'player.referral.completed',
        'player.daily.login',
      ],
      fromBeginning: false,
    });

    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        await this.handleMessage(topic, JSON.parse(message.value.toString()));
      },
    });
  }
}
```

---

## Event Flow Diagrams

### Deposit Flow

```
┌──────────────┐      ┌───────────────┐      ┌─────────────┐      ┌──────────────┐
│ Money-Matrix │      │ Gammatrix Core │      │    Kafka    │      │ Bonus-Engine │
└──────┬───────┘      └───────┬───────┘      └──────┬──────┘      └──────┬───────┘
       │                      │                     │                    │
       │ POST /wallets/credit │                     │                    │
       │─────────────────────>│                     │                    │
       │                      │                     │                    │
       │                      │ Update balance      │                    │
       │                      │─────────┐           │                    │
       │                      │         │           │                    │
       │                      │<────────┘           │                    │
       │                      │                     │                    │
       │                      │ Publish             │                    │
       │                      │ wallet.credited     │                    │
       │                      │────────────────────>│                    │
       │                      │                     │                    │
       │ { success: true }    │                     │ Route to           │
       │<─────────────────────│                     │ bonus-engine       │
       │                      │                     │───────────────────>│
       │                      │                     │                    │
       │                      │                     │    Check deposit   │
       │                      │                     │    bonus           │
       │                      │                     │    campaigns       │
       │                      │                     │                    │
```

### Bet Processing Flow

```
┌───────────────┐      ┌─────────────┐      ┌───────────────┐      ┌──────────────┐
│ Casino-Engine │      │    Kafka    │      │ Gammatrix Core │      │ Player Wallet │
└──────┬────────┘      └──────┬──────┘      └───────┬───────┘      └──────┬───────┘
       │                      │                     │                     │
       │ Publish              │                     │                     │
       │ game.bet.placed      │                     │                     │
       │─────────────────────>│                     │                     │
       │                      │                     │                     │
       │                      │ Route to            │                     │
       │                      │ gammatrix-core      │                     │
       │                      │────────────────────>│                     │
       │                      │                     │                     │
       │                      │                     │ Find active         │
       │                      │                     │ bonus               │
       │                      │                     │─────────┐           │
       │                      │                     │         │           │
       │                      │                     │<────────┘           │
       │                      │                     │                     │
       │                      │                     │ Update wagering     │
       │                      │                     │ progress            │
       │                      │                     │                     │
       │                      │                     │ Check completion    │
       │                      │                     │─────────────────────>│
       │                      │                     │                     │
       │                      │                     │ Convert bonus       │
       │                      │                     │ (if complete)       │
       │                      │                     │                     │
```

---

## Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `KAFKA_ENABLED` | Enable/disable Kafka | `false` |
| `KAFKA_BROKERS` | Comma-separated broker list | `kafka.messaging:9092` |
| `KAFKA_CLIENT_ID` | Client identifier | `gammatrix-core` |
| `KAFKA_GROUP_ID` | Consumer group ID | `gammatrix-core-group` |

### Kubernetes ConfigMap

```yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: gammatrix-core-config
data:
  KAFKA_ENABLED: "true"
  KAFKA_BROKERS: "kafka.messaging.svc.cluster.local:9092"
  KAFKA_CLIENT_ID: "gammatrix-core"
  KAFKA_GROUP_ID: "gammatrix-core-group"
```

---

## Monitoring

### Health Check

```typescript
// KafkaService.isHealthy()
// Returns true if:
// - Kafka is disabled (graceful degradation)
// - OR producer is connected
```

### Metrics to Monitor

| Metric | Description |
|--------|-------------|
| `kafka_producer_messages_total` | Total messages published |
| `kafka_producer_errors_total` | Total publish failures |
| `kafka_consumer_messages_total` | Total messages consumed |
| `kafka_consumer_lag` | Consumer lag per partition |

---

## Error Handling

### Producer Retry

```typescript
this.kafka = new Kafka({
  retry: {
    initialRetryTime: 100,
    retries: 5,
  },
});
```

### Consumer Error Handling

```typescript
await this.consumer.run({
  eachMessage: async ({ topic, message }) => {
    try {
      await this.handleMessage(topic, message);
    } catch (error) {
      this.logger.error(`Failed to process: ${error.message}`);
      // Message not committed, will be retried
    }
  },
});
```

### Graceful Degradation

When Kafka is unavailable:
- Publish operations return `false` but don't throw
- Core operations (wallet, transactions) continue working
- Events are lost (consider dead-letter queue for production)

---

## Related Documentation

- [API Reference](./API-REFERENCE.md)
- [Authentication](./AUTHENTICATION.md)
- [Data Models](./DATA-MODELS.md)
