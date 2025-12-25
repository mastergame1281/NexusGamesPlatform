# Gammatrix Core Integration Guide

## Overview

This guide explains how to integrate with Gammatrix Core from other microservices in the Nexus Games platform.

---

## Quick Start

### 1. Service Discovery

**Kubernetes Internal URL:**
```
http://gammatrix-core.applications.svc.cluster.local:3000
```

**Environment Variable:**
```yaml
GAMMATRIX_CORE_URL=http://gammatrix-core.applications.svc.cluster.local:3000
```

### 2. Authentication Setup

Configure service-to-service authentication:

```yaml
# Kubernetes Secret
apiVersion: v1
kind: Secret
metadata:
  name: gammatrix-core-credentials
type: Opaque
data:
  GAMMATRIX_API_KEY: <base64-encoded-api-key>
```

```yaml
# Deployment environment
env:
  - name: GAMMATRIX_API_KEY
    valueFrom:
      secretKeyRef:
        name: gammatrix-core-credentials
        key: GAMMATRIX_API_KEY
```

### 3. HTTP Client Setup

```typescript
// NestJS HttpService example
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GammatrixCoreClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = config.get('GAMMATRIX_CORE_URL');
    this.apiKey = config.get('GAMMATRIX_API_KEY');
  }

  private getHeaders(): Record<string, string> {
    return {
      'X-Internal-Api-Key': this.apiKey,
      'X-Service-Name': 'your-service-name',
      'Content-Type': 'application/json',
    };
  }
}
```

---

## Common Integration Patterns

### Pattern 1: Credit Wallet (Deposit/Win)

Use this when crediting funds to a player's wallet.

```typescript
async creditWallet(
  walletId: string,
  amount: number,
  type: 'DEPOSIT' | 'WIN' | 'BONUS_AWARD',
  metadata: {
    transactionId: string;
    source: string;
    description?: string;
    [key: string]: any;
  },
): Promise<WalletOperationResponse> {
  const response = await this.httpService.axiosRef.post(
    `${this.baseUrl}/wallets/${walletId}/credit`,
    {
      amount,
      type,
      transactionId: metadata.transactionId,
      description: metadata.description || `${type} from ${metadata.source}`,
      metadata,
    },
    { headers: this.getHeaders() },
  );

  return response.data;
}
```

**Response:**
```json
{
  "success": true,
  "wallet": {
    "id": "wallet-uuid",
    "balance": "1100.00",
    "availableBalance": "1100.00",
    "reservedBalance": "0.00"
  },
  "transactionId": "tx-123",
  "message": "Credited 100 USD"
}
```

---

### Pattern 2: Debit Wallet (Bet/Withdrawal)

Use this when debiting funds from a player's wallet.

```typescript
async debitWallet(
  walletId: string,
  amount: number,
  type: 'BET' | 'WITHDRAWAL' | 'FEE',
  metadata: {
    transactionId: string;
    source: string;
    description?: string;
    [key: string]: any;
  },
): Promise<WalletOperationResponse> {
  try {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/debit`,
      {
        amount,
        type,
        transactionId: metadata.transactionId,
        description: metadata.description,
        metadata,
      },
      { headers: this.getHeaders() },
    );

    return response.data;
  } catch (error) {
    if (error.response?.status === 400) {
      // Insufficient balance
      throw new InsufficientBalanceError(error.response.data.message);
    }
    throw error;
  }
}
```

**Error Response (Insufficient Balance):**
```json
{
  "statusCode": 400,
  "message": "Insufficient balance. Available: 50.00 USD",
  "error": "Bad Request"
}
```

---

### Pattern 3: Get Player Wallets

Retrieve all wallets for a player.

```typescript
async getPlayerWallets(playerId: string): Promise<Wallet[]> {
  const response = await this.httpService.axiosRef.get(
    `${this.baseUrl}/wallets/player/${playerId}`,
    { headers: this.getHeaders() },
  );

  return response.data;
}
```

**Response:**
```json
[
  {
    "id": "wallet-1-uuid",
    "playerId": "player-uuid",
    "walletType": "REAL_MONEY",
    "currency": "USD",
    "balance": "1000.00",
    "reservedBalance": "0.00",
    "availableBalance": "1000.00",
    "status": "ACTIVE"
  },
  {
    "id": "wallet-2-uuid",
    "playerId": "player-uuid",
    "walletType": "BONUS",
    "currency": "USD",
    "balance": "50.00",
    "reservedBalance": "0.00",
    "availableBalance": "50.00",
    "status": "ACTIVE"
  }
]
```

---

### Pattern 4: Reserve Funds (Pre-Authorization)

Reserve funds for pending operations like withdrawals.

```typescript
async reserveFunds(walletId: string, amount: number): Promise<void> {
  await this.httpService.axiosRef.post(
    `${this.baseUrl}/wallets/${walletId}/reserve`,
    { amount },
    { headers: this.getHeaders() },
  );
}

async releaseFunds(walletId: string, amount: number): Promise<void> {
  await this.httpService.axiosRef.post(
    `${this.baseUrl}/wallets/${walletId}/release`,
    { amount },
    { headers: this.getHeaders() },
  );
}
```

---

### Pattern 5: Check Deposit Limits

Check if a deposit amount is within player's responsible gaming limits.

```typescript
async checkDepositLimit(
  playerId: string,
  amount: number,
): Promise<DepositLimitCheck> {
  const response = await this.httpService.axiosRef.post(
    `${this.baseUrl}/players/${playerId}/check-deposit-limit`,
    { amount },
    { headers: this.getHeaders() },
  );

  return response.data;
}
```

**Response:**
```json
{
  "allowed": true,
  "remainingDaily": 400,
  "remainingWeekly": 1900,
  "remainingMonthly": 4900
}
```

---

## Service-Specific Integration

### Money-Matrix Integration

The Money-Matrix payment service integrates with Gammatrix Core for:
- Crediting wallets after successful deposits
- Checking/reserving balances for withdrawals
- Verifying deposit limits

**Full Client Example:**

```typescript
// agents/money-matrix/src/clients/gammatrix-core.client.ts

import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GammatrixCoreClient {
  private readonly logger = new Logger(GammatrixCoreClient.name);
  private readonly baseUrl: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {
    this.baseUrl = config.get('GAMMATRIX_CORE_URL',
      'http://gammatrix-core.applications.svc.cluster.local:3000');
  }

  private getHeaders(): Record<string, string> {
    return {
      'X-Internal-Api-Key': this.config.get('GAMMATRIX_API_KEY'),
      'X-Service-Name': 'money-matrix',
      'Content-Type': 'application/json',
    };
  }

  async getPlayerWallets(playerId: string): Promise<Wallet[]> {
    try {
      const response = await this.httpService.axiosRef.get(
        `${this.baseUrl}/players/${playerId}/wallets`,
        { headers: this.getHeaders() },
      );
      return response.data;
    } catch (error) {
      this.logger.error(`Failed to get wallets for player ${playerId}: ${error.message}`);
      throw error;
    }
  }

  async creditWallet(
    walletId: string,
    amount: number,
    metadata: Record<string, any>,
  ): Promise<any> {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/credit`,
      {
        amount,
        type: 'DEPOSIT',
        transactionId: metadata.transactionId,
        description: metadata.description,
        metadata,
      },
      { headers: this.getHeaders() },
    );
    return response.data;
  }

  async debitWallet(
    walletId: string,
    amount: number,
    metadata: Record<string, any>,
  ): Promise<any> {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/debit`,
      {
        amount,
        type: metadata.type || 'WITHDRAWAL',
        transactionId: metadata.transactionId,
        description: metadata.description,
        metadata,
      },
      { headers: this.getHeaders() },
    );
    return response.data;
  }

  async reserveFunds(walletId: string, amount: number): Promise<void> {
    await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/reserve`,
      { amount },
      { headers: this.getHeaders() },
    );
  }

  async releaseFunds(walletId: string, amount: number): Promise<void> {
    await this.httpService.axiosRef.post(
      `${this.baseUrl}/wallets/${walletId}/release`,
      { amount },
      { headers: this.getHeaders() },
    );
  }

  async checkDepositLimit(playerId: string, amount: number): Promise<any> {
    const response = await this.httpService.axiosRef.post(
      `${this.baseUrl}/players/${playerId}/check-deposit-limit`,
      { amount },
      { headers: this.getHeaders() },
    );
    return response.data;
  }
}
```

---

### Casino-Engine Integration

The Casino-Engine integrates with Gammatrix Core for:
- Debiting wallets for game bets
- Crediting wallets for game wins
- Session tracking

**Bet/Win Flow:**

```typescript
// Casino-Engine game round processing

async processGameRound(
  playerId: string,
  betAmount: number,
  winAmount: number,
  roundId: string,
  gameId: string,
): Promise<GameRoundResult> {
  // 1. Get player's real money wallet
  const wallets = await this.gammatrixClient.getPlayerWallets(playerId);
  const wallet = wallets.find(w => w.walletType === 'REAL_MONEY');

  if (!wallet) {
    throw new Error('Player has no real money wallet');
  }

  // 2. Debit bet amount
  const betResult = await this.gammatrixClient.debitWallet(
    wallet.id,
    betAmount,
    {
      transactionId: `${roundId}_bet`,
      type: 'BET',
      source: 'casino-engine',
      description: `Bet on ${gameId}`,
      metadata: {
        gameId,
        roundId,
        gameType: 'SLOT',
      },
    },
  );

  // 3. Credit win amount (if any)
  if (winAmount > 0) {
    await this.gammatrixClient.creditWallet(
      wallet.id,
      winAmount,
      {
        transactionId: `${roundId}_win`,
        type: 'WIN',
        source: 'casino-engine',
        description: `Win from ${gameId}`,
        metadata: {
          gameId,
          roundId,
          relatedTransactionId: `${roundId}_bet`,
        },
      },
    );
  }

  return {
    success: true,
    roundId,
    balanceAfter: betResult.wallet.balance,
  };
}
```

---

## Error Handling

### Common Error Codes

| HTTP Status | Error Code | Description |
|-------------|------------|-------------|
| 400 | `INSUFFICIENT_BALANCE` | Not enough funds |
| 400 | `WALLET_LOCKED` | Wallet is locked |
| 400 | `PLAYER_SUSPENDED` | Player account suspended |
| 400 | `LIMIT_EXCEEDED` | Deposit/session limit exceeded |
| 401 | `UNAUTHORIZED` | Invalid API key |
| 404 | `WALLET_NOT_FOUND` | Wallet doesn't exist |
| 404 | `PLAYER_NOT_FOUND` | Player doesn't exist |
| 409 | `DUPLICATE_TRANSACTION` | Transaction already processed |
| 500 | `INTERNAL_ERROR` | Server error |

### Retry Strategy

```typescript
import { retry, catchError } from 'rxjs/operators';

async callWithRetry<T>(request: () => Promise<T>): Promise<T> {
  const maxRetries = 3;
  const retryDelay = 1000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await request();
    } catch (error) {
      const status = error.response?.status;

      // Don't retry client errors (4xx)
      if (status >= 400 && status < 500) {
        throw error;
      }

      // Retry on server errors (5xx) and network errors
      if (attempt === maxRetries) {
        throw error;
      }

      await new Promise(resolve => setTimeout(resolve, retryDelay * attempt));
    }
  }

  throw new Error('Max retries exceeded');
}
```

---

## Idempotency

All wallet operations support idempotency via the `transactionId` field.

**How it works:**
1. Include a unique `transactionId` in your request
2. If the same `transactionId` is sent again, the original transaction is returned
3. No duplicate credits/debits will occur

**Best Practice:**
```typescript
// Generate idempotent transaction ID
const transactionId = `${serviceName}_${operationType}_${externalRef}_${Date.now()}`;

// Example: money-matrix_deposit_stripe_pi_123456_1705312000000
```

---

## Health Check

Before making requests, verify Gammatrix Core is healthy:

```typescript
async isHealthy(): Promise<boolean> {
  try {
    const response = await this.httpService.axiosRef.get(
      `${this.baseUrl}/health`,
      { timeout: 5000 },
    );
    return response.data.status === 'ok';
  } catch {
    return false;
  }
}
```

---

## Testing

### Mock Client for Unit Tests

```typescript
export const mockGammatrixClient = {
  getPlayerWallets: jest.fn().mockResolvedValue([
    {
      id: 'wallet-uuid',
      playerId: 'player-uuid',
      walletType: 'REAL_MONEY',
      currency: 'USD',
      balance: '1000.00',
      availableBalance: '1000.00',
    },
  ]),

  creditWallet: jest.fn().mockResolvedValue({
    success: true,
    wallet: { id: 'wallet-uuid', balance: '1100.00' },
  }),

  debitWallet: jest.fn().mockResolvedValue({
    success: true,
    wallet: { id: 'wallet-uuid', balance: '900.00' },
  }),
};
```

### Integration Test Setup

```typescript
describe('GammatrixCoreClient Integration', () => {
  let client: GammatrixCoreClient;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [HttpModule, ConfigModule],
      providers: [GammatrixCoreClient],
    }).compile();

    client = module.get(GammatrixCoreClient);
  });

  it('should credit wallet', async () => {
    const result = await client.creditWallet('wallet-id', 100, {
      transactionId: `test_${Date.now()}`,
      source: 'test',
    });

    expect(result.success).toBe(true);
    expect(result.wallet.balance).toBeDefined();
  });
});
```

---

## Monitoring

### Metrics to Track

| Metric | Description |
|--------|-------------|
| `gammatrix_client_requests_total` | Total requests by endpoint |
| `gammatrix_client_errors_total` | Total errors by endpoint |
| `gammatrix_client_latency_ms` | Request latency histogram |

### Logging

```typescript
// Log all gammatrix calls
this.logger.log({
  message: 'Gammatrix API call',
  endpoint: '/wallets/:id/credit',
  walletId,
  amount,
  transactionId: metadata.transactionId,
  duration: `${Date.now() - startTime}ms`,
});
```

---

## Related Documentation

- [API Reference](./API-REFERENCE.md)
- [Authentication](./AUTHENTICATION.md)
- [Kafka Events](./KAFKA-EVENTS.md)
- [Data Models](./DATA-MODELS.md)
