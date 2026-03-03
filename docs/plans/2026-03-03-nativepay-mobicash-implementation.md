# NativePay + MobCash Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Integrate NativePay as a payment provider (standard gateway + MobCash agent-based cash-in/cash-out) and add player account numbers.

**Architecture:** NativePay is a factory-based provider in money-matrix (like APay) with per-tenant credentials. MobCash adds a new adapter module exposing inbound endpoints that NativePay's agent-cashier-service calls. Player account numbers are added to gammatrix-core's Player entity with Luhn check digits.

**Tech Stack:** NestJS, TypeORM, TypeScript, HMAC-SHA256, Kafka, PostgreSQL

**Design doc:** `docs/plans/2026-03-03-nativepay-mobicash-design.md`

---

## Task 1: Add Player Account Number to gammatrix-core

**Files:**
- Modify: `agents/gammatrix-core/src/modules/player/entities/player.entity.ts`
- Modify: `agents/gammatrix-core/src/modules/player/player.service.ts`
- Modify: `agents/gammatrix-core/src/modules/player/player.controller.ts`
- Create: `agents/gammatrix-core/src/migrations/1709500000000-AddAccountNumberToPlayer.ts`

**Step 1: Add accountNumber column to Player entity**

In `player.entity.ts`, add after the phone/phoneVerified fields (around line 68):

```typescript
@Column({ type: 'varchar', length: 8, nullable: true, name: 'account_number' })
@Index()
accountNumber: string;
```

**Step 2: Create migration for account_number column + backfill**

Create `agents/gammatrix-core/src/migrations/1709500000000-AddAccountNumberToPlayer.ts`:

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAccountNumberToPlayer1709500000000 implements MigrationInterface {
  name = 'AddAccountNumberToPlayer1709500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add column
    await queryRunner.query(`
      ALTER TABLE "players" ADD COLUMN IF NOT EXISTS "account_number" varchar(8);
    `);

    // Create unique index per tenant
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_players_account_number_tenant"
      ON "players" ("account_number", "tenant_id")
      WHERE "account_number" IS NOT NULL;
    `);

    // Backfill existing players with Luhn-checked account numbers
    // Format: 1XXXXXC (prefix 1, 5-digit sequential, 1 Luhn check digit)
    await queryRunner.query(`
      WITH numbered AS (
        SELECT id, tenant_id,
               ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at) as seq
        FROM players
        WHERE account_number IS NULL
      )
      UPDATE players p
      SET account_number = (
        SELECT lpad(('1' || lpad(n.seq::text, 5, '0'))::text, 7, '0') ||
               (
                 (10 - (
                   (
                     SELECT SUM(
                       CASE WHEN (pos % 2) = 1
                       THEN CASE WHEN digit * 2 > 9 THEN digit * 2 - 9 ELSE digit * 2 END
                       ELSE digit
                       END
                     )
                     FROM (
                       SELECT
                         ROW_NUMBER() OVER () as pos,
                         CAST(SUBSTRING(lpad(('1' || lpad(n.seq::text, 5, '0'))::text, 7, '0') FROM idx FOR 1) AS int) as digit
                       FROM generate_series(1, 7) idx
                     ) digits
                   ) % 10
                 )) % 10
               )::text
        FROM numbered n
        WHERE n.id = p.id
      )
      FROM numbered n
      WHERE n.id = p.id;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_players_account_number_tenant";`);
    await queryRunner.query(`ALTER TABLE "players" DROP COLUMN IF EXISTS "account_number";`);
  }
}
```

**Step 3: Add account number generation to PlayerService**

In `player.service.ts`, add a method for generating account numbers:

```typescript
/**
 * Generate a Luhn-checked 8-digit account number.
 * Format: 1XXXXXC (prefix 1, 5-digit sequential, 1 Luhn check digit)
 */
async generateAccountNumber(tenantId: string): Promise<string> {
  // Get next sequence number for this tenant
  const result = await this.playerRepository
    .createQueryBuilder('player')
    .select('COUNT(*)', 'count')
    .where('player.tenantId = :tenantId', { tenantId })
    .andWhere('player.accountNumber IS NOT NULL')
    .getRawOne();

  const seq = (parseInt(result.count, 10) || 0) + 1;
  const base = '1' + seq.toString().padStart(5, '0');
  const checkDigit = this.calculateLuhnCheckDigit(base);
  return base + checkDigit;
}

private calculateLuhnCheckDigit(number: string): string {
  const digits = number.split('').map(Number).reverse();
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = digits[i];
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return ((10 - (sum % 10)) % 10).toString();
}

async assignAccountNumber(playerId: string, tenantId: string): Promise<Player> {
  const accountNumber = await this.generateAccountNumber(tenantId);
  await this.playerRepository.update(playerId, { accountNumber });
  return this.findOne(playerId);
}

async findByAccountNumber(accountNumber: string, tenantId: string): Promise<Player | null> {
  return this.playerRepository.findOne({
    where: { accountNumber, tenantId },
  });
}
```

**Step 4: Expose accountNumber in player profile endpoint**

In `player.controller.ts`, update the `/me` endpoint (around line 74-86) to include `accountNumber`. The current endpoint returns JWT claims only — enhance it to fetch full player record:

```typescript
@Get('me')
async getProfile(@CurrentUser() user: any) {
  const player = await this.playerService.findOne(user.sub);
  return {
    id: user.sub,
    email: user.email,
    tenantId: user.tenantId,
    type: user.type,
    roles: user.roles,
    accountNumber: player?.accountNumber || null,
  };
}
```

**Step 5: Commit**

```bash
git add agents/gammatrix-core/src/modules/player/entities/player.entity.ts \
      agents/gammatrix-core/src/modules/player/player.service.ts \
      agents/gammatrix-core/src/modules/player/player.controller.ts \
      agents/gammatrix-core/src/migrations/1709500000000-AddAccountNumberToPlayer.ts
git commit -m "feat(gammatrix-core): add player account number with Luhn check digit"
```

---

## Task 2: Create NativePay DTOs

**Files:**
- Create: `agents/money-matrix/src/modules/providers/dto/nativepay.dto.ts`

**Step 1: Create DTO file**

Follow the `apay.dto.ts` pattern. Create `agents/money-matrix/src/modules/providers/dto/nativepay.dto.ts`:

```typescript
import { IsString, IsNumber, IsOptional, IsEnum } from 'class-validator';
import { Expose } from 'class-transformer';

// ── Enums ──

export enum NativePayTransactionStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

// ── Config ──

export interface NativePayConfig {
  apiKey: string;
  merchantId: string;
  baseUrl: string;
  returnUrl: string;
  webhookSecret?: string;
}

// ── API Request/Response Types ──

export interface NativePayCreatePaymentRequest {
  amount: number;
  currency: string;
  return_url: string;
  merchant_id: string;
  custom_transaction_id: string;
  custom_user_id: string;
  payment_system?: string;
}

export interface NativePayCreatePaymentResponse {
  success: boolean;
  order_id?: string;
  payment_page_url?: string;
  code?: number;
  message?: string;
}

export interface NativePayCreateWithdrawalRequest {
  amount: number;
  currency: string;
  payment_system: string;
  merchant_id: string;
  custom_transaction_id: string;
  custom_user_id: string;
  data: Record<string, any>;
}

export interface NativePayCreateWithdrawalResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  code?: number;
  message?: string;
}

export interface NativePayStatusResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  amount?: number;
  currency?: string;
  message?: string;
}

// ── Provider Response ──

export interface NativePayProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  status?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

export interface NativePayProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

// ── Webhook DTO ──

export class NativePayWebhookDto {
  @IsString()
  @IsOptional()
  @Expose({ name: 'order_id' })
  orderId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'custom_transaction_id' })
  customTransactionId?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsNumber()
  @IsOptional()
  amount?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'merchant_id' })
  merchantId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'transaction_id' })
  transactionId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'payment_system' })
  paymentSystem?: string;
}
```

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/providers/dto/nativepay.dto.ts
git commit -m "feat(money-matrix): add NativePay DTO types"
```

---

## Task 3: Create NativePay Provider Class

**Files:**
- Create: `agents/money-matrix/src/modules/providers/integrations/nativepay.provider.ts`

**Step 1: Create provider**

Follow the `apay.provider.ts` pattern exactly. Create `agents/money-matrix/src/modules/providers/integrations/nativepay.provider.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import {
  NativePayConfig,
  NativePayProviderResponse,
  NativePayProviderHealth,
  NativePayCreatePaymentRequest,
  NativePayCreatePaymentResponse,
  NativePayCreateWithdrawalRequest,
  NativePayCreateWithdrawalResponse,
  NativePayStatusResponse,
} from '../dto/nativepay.dto';

@Injectable()
export class NativePayProvider {
  private readonly logger = new Logger(NativePayProvider.name);
  private readonly circuitName = 'nativepay';
  private readonly timeoutMs = 30000;

  constructor(
    private readonly config: NativePayConfig,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getBaseUrl(): string {
    return this.config.baseUrl || 'https://api.nativepay.com';
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'apikey': this.config.apiKey,
    };
  }

  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<NativePayProviderResponse> {
    if (transaction.type === 'withdrawal') {
      return this.processWithdrawal(transaction, provider);
    }
    return this.processDeposit(transaction, provider);
  }

  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<NativePayProviderResponse> {
    const customTransactionId = `DEP_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    const requestBody: NativePayCreatePaymentRequest = {
      currency: transaction.currency || 'BDT',
      return_url: this.config.returnUrl,
      merchant_id: this.config.merchantId,
      custom_user_id: transaction.userId,
      custom_transaction_id: customTransactionId,
      amount: parseFloat(transaction.amount),
    };

    if (paymentDetails.paymentSystem) {
      requestBody.payment_system = paymentDetails.paymentSystem;
    }

    this.logger.log(
      `Processing NativePay deposit: ${customTransactionId}, amount: ${requestBody.amount} ${requestBody.currency}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<NativePayCreatePaymentResponse>(
                `${this.getBaseUrl()}/api/v1/payments/create`,
                requestBody,
                { headers: this.getHeaders() },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `NativePay API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.success && data.order_id && data.payment_page_url) {
            this.logger.log(
              `NativePay deposit initiated: ${data.order_id}, redirect: ${data.payment_page_url}`,
            );

            return {
              success: true,
              externalId: data.order_id,
              redirectUrl: data.payment_page_url,
              metadata: {
                provider: 'nativepay',
                customTransactionId,
                orderId: data.order_id,
                paymentPageUrl: data.payment_page_url,
                processingTime: Date.now(),
              },
            };
          } else {
            return this.handleErrorResponse(data);
          }
        } catch (error) {
          return this.handleException(error);
        }
      },
      { failureThreshold: 5, timeout: 30000 },
    );
  }

  async processWithdrawal(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<NativePayProviderResponse> {
    const customTransactionId = `WD_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    if (!paymentDetails.paymentSystem) {
      return {
        success: false,
        errorCode: 'MISSING_PAYMENT_SYSTEM',
        errorMessage: 'Payment system is required for withdrawals',
      };
    }

    if (!paymentDetails.data) {
      return {
        success: false,
        errorCode: 'MISSING_ACCOUNT_DATA',
        errorMessage: 'Account data is required for withdrawals',
      };
    }

    const requestBody: NativePayCreateWithdrawalRequest = {
      amount: parseFloat(transaction.amount),
      currency: transaction.currency || 'BDT',
      payment_system: paymentDetails.paymentSystem,
      merchant_id: this.config.merchantId,
      custom_user_id: transaction.userId,
      custom_transaction_id: customTransactionId,
      data: paymentDetails.data,
    };

    this.logger.log(
      `Processing NativePay withdrawal: ${customTransactionId}, amount: ${requestBody.amount} ${requestBody.currency}, system: ${requestBody.payment_system}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<NativePayCreateWithdrawalResponse>(
                `${this.getBaseUrl()}/api/v1/payments/withdraw`,
                requestBody,
                { headers: this.getHeaders() },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `NativePay Withdrawal API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.success && data.order_id) {
            this.logger.log(
              `NativePay withdrawal initiated: ${data.order_id}, status: ${data.status}`,
            );

            return {
              success: true,
              externalId: data.order_id,
              status: data.status,
              metadata: {
                provider: 'nativepay',
                customTransactionId,
                orderId: data.order_id,
                status: data.status,
                paymentSystem: requestBody.payment_system,
                processingTime: Date.now(),
              },
            };
          } else {
            return this.handleErrorResponse(data);
          }
        } catch (error) {
          return this.handleException(error);
        }
      },
      { failureThreshold: 5, timeout: 30000 },
    );
  }

  async checkPaymentStatus(
    orderId: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: NativePayStatusResponse;
    errorMessage?: string;
  }> {
    this.logger.log(`Checking NativePay payment status: ${orderId}`);

    try {
      const response = await firstValueFrom(
        this.httpService
          .get<NativePayStatusResponse>(
            `${this.getBaseUrl()}/api/v1/payments/status`,
            {
              headers: this.getHeaders(),
              params: {
                merchant_id: this.config.merchantId,
                order_id: orderId,
              },
            },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(
                `NativePay Status API error: ${error.message}`,
                error.response?.data,
              );
              throw error;
            }),
          ),
      );

      const data = response.data;

      if (data.success) {
        return { success: true, status: data.status, data };
      } else {
        return { success: false, errorMessage: data.message || 'Status check failed' };
      }
    } catch (error) {
      this.logger.error(`Failed to check payment status: ${error.message}`);
      return { success: false, errorMessage: error.message };
    }
  }

  private handleErrorResponse(data: any): NativePayProviderResponse {
    const errorCode = data.code?.toString() || 'UNKNOWN_ERROR';
    const errorMessage = data.message || 'Unknown error occurred';
    this.logger.error(`NativePay error: ${errorCode} - ${errorMessage}`);
    return { success: false, errorCode, errorMessage };
  }

  private handleException(error: any): NativePayProviderResponse {
    if (error.response?.data) {
      const status = error.response.status;
      const message = error.response.data?.message || error.message;
      return { success: false, errorCode: `HTTP_${status}`, errorMessage: message };
    }

    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      return { success: false, errorCode: 'TIMEOUT', errorMessage: 'Request timed out' };
    }

    return { success: false, errorCode: 'NETWORK_ERROR', errorMessage: error.message || 'Network error occurred' };
  }

  verifyWebhook(payload: any, signature?: string): boolean {
    if (!payload) return false;
    const hasRequiredFields = payload.order_id || payload.custom_transaction_id || payload.status;
    if (!hasRequiredFields) {
      this.logger.warn('NativePay webhook missing required fields');
      return false;
    }
    return true;
  }

  async getProviderStatus(): Promise<NativePayProviderHealth> {
    const startTime = Date.now();
    try {
      const circuitState = this.circuitBreaker.getState(this.circuitName);
      if (circuitState === 'OPEN') {
        return { healthy: false, lastCheck: new Date(), errorMessage: 'Circuit breaker is open' };
      }
      return { healthy: true, latency: Date.now() - startTime, lastCheck: new Date() };
    } catch (error) {
      return { healthy: false, latency: Date.now() - startTime, lastCheck: new Date(), errorMessage: error.message };
    }
  }

  getCircuitState(): string {
    return this.circuitBreaker.getState(this.circuitName);
  }

  resetCircuit(): void {
    this.circuitBreaker.reset(this.circuitName);
    this.logger.log('NativePay circuit breaker reset');
  }
}
```

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/providers/integrations/nativepay.provider.ts
git commit -m "feat(money-matrix): add NativePay provider class"
```

---

## Task 4: Create NativePay Migration + Register in Factory

**Files:**
- Create: `agents/money-matrix/src/migrations/1740000000001-AddNativePayProvider.ts`
- Modify: `agents/money-matrix/src/migrations/index.ts`
- Modify: `agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts`
- Modify: `agents/money-matrix/src/modules/providers/services/provider.service.ts`
- Modify: `agents/money-matrix/src/modules/providers/providers.module.ts`

**Step 1: Create migration**

Create `agents/money-matrix/src/migrations/1740000000001-AddNativePayProvider.ts`:

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddNativePayProvider1740000000001 implements MigrationInterface {
  name = 'AddNativePayProvider1740000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "id", "code", "name", "type",
        "supported_currencies", "supported_countries",
        "supports_deposit", "supports_withdrawal",
        "is_active", "config", "created_at", "updated_at"
      ) VALUES (
        uuid_generate_v4(), 'nativepay', 'NativePay', 'PAYMENT_GATEWAY',
        '["BDT"]', '["BD"]',
        true, true, true,
        '{"baseUrl":"https://api.nativepay.com","timeoutMs":30000,"webhookPath":"/webhooks/nativepay"}',
        NOW(), NOW()
      ) ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "config" = EXCLUDED."config",
        "updated_at" = NOW();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM "payment_providers" WHERE "code" = 'nativepay';`);
  }
}
```

**Step 2: Register migration in index.ts**

In `agents/money-matrix/src/migrations/index.ts`, add import and export for the new migration (after the JB007 migration entry).

**Step 3: Add NativePay case to PaymentProviderFactory**

In `payment-provider.factory.ts`:

1. Add import: `import { NativePayProvider } from '../integrations/nativepay.provider';`
2. Add case in switch (before `default`):
   ```typescript
   case 'nativepay':
     return this.createNativePayProvider(credentials) as T;
   ```
3. Add factory method:
   ```typescript
   private createNativePayProvider(credentials: Record<string, string>): NativePayProvider {
     const { apiKey, merchantId, baseUrl, returnUrl, webhookSecret } = credentials;

     if (!apiKey || !merchantId || !returnUrl) {
       throw new InvalidCredentialsException(
         'nativepay',
         'Missing required credentials: apiKey, merchantId, returnUrl',
       );
     }

     return new NativePayProvider(
       {
         apiKey,
         merchantId,
         baseUrl: baseUrl || process.env.NATIVEPAY_BASE_URL || 'https://api.nativepay.com',
         returnUrl,
         webhookSecret,
       },
       this.httpService,
       this.circuitBreaker,
     );
   }
   ```

**Step 4: Add NativePay routing in ProviderService**

In `provider.service.ts`:

1. Add import: `import { NativePayProvider } from '../integrations/nativepay.provider';`
2. Update factory-based provider check (around line 49-50) — add `|| provider.code === 'nativepay'` to the condition
3. Update processRefund check similarly (around line 173-174)

**Step 5: Register in ProvidersModule**

In `providers.module.ts`:

1. Add import: `import { NativePayProvider } from './integrations/nativepay.provider';`
2. Add provider factory (after JB007Provider registration):
   ```typescript
   {
     provide: NativePayProvider,
     useFactory: (httpService: HttpService, circuitBreaker: CircuitBreakerService) => {
       const placeholderConfig = {
         apiKey: '',
         merchantId: '',
         baseUrl: process.env.NATIVEPAY_BASE_URL || 'https://api.nativepay.com',
         returnUrl: process.env.NATIVEPAY_RETURN_URL || '',
         webhookSecret: process.env.NATIVEPAY_WEBHOOK_SECRET,
       };
       return new NativePayProvider(placeholderConfig, httpService, circuitBreaker);
     },
     inject: [HttpService, CircuitBreakerService],
   },
   ```
3. Add `NativePayProvider` to exports array

**Step 6: Commit**

```bash
git add agents/money-matrix/src/migrations/1740000000001-AddNativePayProvider.ts \
      agents/money-matrix/src/migrations/index.ts \
      agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts \
      agents/money-matrix/src/modules/providers/services/provider.service.ts \
      agents/money-matrix/src/modules/providers/providers.module.ts
git commit -m "feat(money-matrix): register NativePay in factory, service, and module"
```

---

## Task 5: Create NativePay Webhook Handler

**Files:**
- Create: `agents/money-matrix/src/modules/webhooks/services/handlers/nativepay-webhook.handler.ts`

**Step 1: Create webhook handler**

Follow `jb007-webhook.handler.ts` pattern. Create `agents/money-matrix/src/modules/webhooks/services/handlers/nativepay-webhook.handler.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { WebhookHelperService } from '../webhook-helper.service';
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';
import { WebhookLog } from '../../entities/webhook-log.entity';
import { NativePayProvider } from '@modules/providers/integrations/nativepay.provider';

export interface NativePayWebhookResult {
  success: boolean;
  transactionId?: string;
  status?: string;
  error?: string;
}

@Injectable()
export class NativePayWebhookHandler {
  private readonly logger = new Logger(NativePayWebhookHandler.name);

  constructor(
    private readonly helper: WebhookHelperService,
    private readonly providerFactory: PaymentProviderFactory,
  ) {}

  async process(webhookLog: WebhookLog): Promise<NativePayWebhookResult> {
    const payload = webhookLog.payload;
    this.logger.log(`Processing NativePay webhook: ${JSON.stringify(payload)}`);

    try {
      const transactionId = this.extractTransactionId(payload);
      if (!transactionId) {
        this.logger.error('NativePay webhook: could not extract transaction ID');
        return { success: false, error: 'Missing transaction ID in payload' };
      }

      const transaction = await this.helper.findTransaction(transactionId);
      if (!transaction) {
        this.logger.error(`NativePay webhook: transaction not found: ${transactionId}`);
        return { success: false, error: `Transaction not found: ${transactionId}` };
      }

      // Check if already processed
      if (transaction.status === 'SUCCESS' || transaction.status === 'FAILED') {
        this.logger.warn(`NativePay webhook: transaction already in terminal state: ${transaction.status}`);
        return { success: true, transactionId, status: transaction.status };
      }

      const status = (payload.status || '').toUpperCase();

      if (status === 'SUCCESS' || status === 'COMPLETED') {
        return this.handleDepositSuccess(transaction, payload, webhookLog);
      } else if (status === 'FAILED' || status === 'CANCELLED' || status === 'EXPIRED') {
        return this.handleDepositFailed(transaction, payload, status);
      } else {
        this.logger.log(`NativePay webhook: intermediate status ${status} for ${transactionId}`);
        return { success: true, transactionId, status };
      }
    } catch (error) {
      this.logger.error(`NativePay webhook processing error: ${error.message}`, error.stack);
      return { success: false, error: error.message };
    }
  }

  private extractTransactionId(payload: any): string | null {
    // NativePay sends custom_transaction_id as DEP_<uuid> or WD_<uuid>
    const customTxnId = payload.custom_transaction_id || payload.customTransactionId;
    if (customTxnId) {
      // Strip DEP_ or WD_ prefix to get internal transaction ID
      const match = customTxnId.match(/^(?:DEP|WD)_(.+)$/);
      return match ? match[1] : customTxnId;
    }

    // Fallback: check metadata or transaction_id fields
    return payload.transaction_id || payload.transactionId || null;
  }

  private async handleDepositSuccess(
    transaction: any,
    payload: any,
    webhookLog: WebhookLog,
  ): Promise<NativePayWebhookResult> {
    const transactionId = transaction.id;
    this.logger.log(`NativePay deposit success for transaction: ${transactionId}`);

    // Validate amount matches
    const webhookAmount = parseFloat(payload.amount);
    const txnAmount = parseFloat(transaction.amount);

    if (!isNaN(webhookAmount) && Math.abs(webhookAmount - txnAmount) > 0.01) {
      this.logger.error(
        `NativePay amount mismatch: webhook=${webhookAmount}, txn=${txnAmount}`,
      );
      return { success: false, transactionId, error: 'Amount mismatch' };
    }

    try {
      // Credit wallet and update transaction
      await this.helper.creditWalletAndComplete(transaction, {
        externalId: payload.order_id || payload.orderId,
        providerCode: 'nativepay',
        metadata: {
          nativepayOrderId: payload.order_id,
          nativepayStatus: payload.status,
          paymentSystem: payload.payment_system,
        },
      });

      // Attempt bonus claim
      try {
        await this.helper.claimDepositBonus(transaction);
      } catch (bonusError) {
        this.logger.warn(`Bonus claim failed for ${transactionId}: ${bonusError.message}`);
      }

      return { success: true, transactionId, status: 'SUCCESS' };
    } catch (error) {
      this.logger.error(`Failed to process NativePay deposit success: ${error.message}`);
      return { success: false, transactionId, error: error.message };
    }
  }

  private async handleDepositFailed(
    transaction: any,
    payload: any,
    status: string,
  ): Promise<NativePayWebhookResult> {
    const transactionId = transaction.id;
    this.logger.log(`NativePay deposit failed for transaction: ${transactionId}, status: ${status}`);

    try {
      await this.helper.markTransactionFailed(transaction, {
        reason: status,
        externalId: payload.order_id || payload.orderId,
        providerCode: 'nativepay',
      });

      return { success: true, transactionId, status: 'FAILED' };
    } catch (error) {
      this.logger.error(`Failed to process NativePay deposit failure: ${error.message}`);
      return { success: false, transactionId, error: error.message };
    }
  }
}
```

**Step 2: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/services/handlers/nativepay-webhook.handler.ts
git commit -m "feat(money-matrix): add NativePay webhook handler"
```

---

## Task 6: Wire Webhook Infrastructure

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/webhooks.controller.ts`
- Modify: `agents/money-matrix/src/modules/webhooks/webhooks.module.ts`
- Modify: `agents/money-matrix/src/modules/webhooks/services/webhook-processor.service.ts`
- Modify: `agents/money-matrix/src/modules/webhooks/services/webhook-verifier.service.ts`

**Step 1: Add NativePay endpoint to WebhooksController**

In `webhooks.controller.ts`, add after the JB007 endpoint (around line 222):

```typescript
@Post('nativepay')
@Public()
@HttpCode(HttpStatus.OK)
async handleNativePayWebhook(
  @Body() payload: any,
  @Headers() headers: Record<string, string>,
  @Req() req: RawBodyRequest<Request>,
) {
  return this.handleWebhook('nativepay', payload, headers, req);
}
```

Add cases in the private helper methods:

- `getSignature()` switch: `case 'nativepay': return headers['x-signature'] || null;`
- `getEventType()` switch: add NativePay status mapping
- `getExternalEventId()` switch: `case 'nativepay': return payload.order_id || payload.transaction_id || '';`

**Step 2: Register handler in WebhooksModule**

In `webhooks.module.ts`:

1. Add import: `import { NativePayWebhookHandler } from './services/handlers/nativepay-webhook.handler';`
2. Add `NativePayWebhookHandler` to providers array

**Step 3: Add routing in WebhookProcessorService**

In `webhook-processor.service.ts`:

1. Add import: `import { NativePayWebhookHandler } from './handlers/nativepay-webhook.handler';`
2. Add constructor injection: `private readonly nativePayHandler: NativePayWebhookHandler,`
3. Add case in `routeToHandler()` switch: `case 'nativepay': return this.nativePayHandler.process(webhookLog);`

**Step 4: Add verification in WebhookVerifierService**

In `webhook-verifier.service.ts`:

1. Add `case 'nativepay':` in the `verify()` switch that calls a new `verifyNativePay()` method
2. Add `verifyNativePay()` method — HMAC-SHA256 with sorted JSON payload, per-tenant credential lookup via merchantId, fallback to global `NATIVEPAY_WEBHOOK_SECRET`

**Step 5: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/webhooks.controller.ts \
      agents/money-matrix/src/modules/webhooks/webhooks.module.ts \
      agents/money-matrix/src/modules/webhooks/services/webhook-processor.service.ts \
      agents/money-matrix/src/modules/webhooks/services/webhook-verifier.service.ts
git commit -m "feat(money-matrix): wire NativePay webhook infrastructure"
```

---

## Task 7: Create MobCash Adapter — Entities + DTOs

**Files:**
- Create: `agents/money-matrix/src/modules/adapter/entities/mobcash-withdrawal.entity.ts`
- Create: `agents/money-matrix/src/modules/adapter/dto/adapter.dto.ts`

**Step 1: Create MobCashWithdrawal entity**

Create `agents/money-matrix/src/modules/adapter/entities/mobcash-withdrawal.entity.ts`:

```typescript
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum MobCashWithdrawalStatus {
  PENDING_REGISTRATION = 'pending_registration',
  REGISTERED = 'registered',
  AGENT_CLAIMED = 'agent_claimed',
  CASH_DISPENSED = 'cash_dispensed',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
  FAILED = 'failed',
}

@Entity('mobcash_withdrawals')
@Index(['withdrawalCode'], { unique: true })
@Index(['status', 'codeExpiresAt'])
@Index(['userId', 'createdAt'])
export class MobCashWithdrawal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'transaction_id' })
  transactionId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'withdrawal_code', type: 'varchar', length: 12 })
  withdrawalCode: string;

  @Column({ name: 'code_expires_at', type: 'timestamptz' })
  codeExpiresAt: Date;

  @Column({ name: 'nativepay_withdrawal_id', type: 'varchar', nullable: true })
  nativepayWithdrawalId: string;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  amount: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({
    type: 'enum',
    enum: MobCashWithdrawalStatus,
    default: MobCashWithdrawalStatus.PENDING_REGISTRATION,
  })
  status: MobCashWithdrawalStatus;

  @Column({ name: 'merchant_reference', type: 'varchar', nullable: true })
  merchantReference: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```

**Step 2: Create adapter DTOs**

Create `agents/money-matrix/src/modules/adapter/dto/adapter.dto.ts`:

```typescript
import { IsString, IsNumber, IsOptional, Min } from 'class-validator';

// ── Inbound DTOs (NativePay calls us) ──

export class CreditPlayerDto {
  @IsString()
  player_account_id: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  currency: string;

  @IsString()
  reference: string;
}

export class DebitPlayerDto {
  @IsString()
  player_account_id: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  currency: string;

  @IsString()
  reference: string;
}

export class NotifyWithdrawalCompleteDto {
  @IsString()
  merchant_ref: string;

  @IsString()
  agent_ref: string;
}

export class PlayerInfoQueryDto {
  @IsString()
  player_account_id: string;
}

export class PlayerBalanceQueryDto {
  @IsString()
  player_account_id: string;
}

// ── Outbound DTOs (We call NativePay) ──

export class RegisterWithdrawalDto {
  @IsString()
  player_account_id: string;

  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  currency: string;

  @IsString()
  withdrawal_code: string;

  @IsString()
  code_expires_at: string;

  @IsString()
  merchant_reference: string;
}

// ── Player-facing ──

export class PlayerMobCashWithdrawDto {
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsString()
  @IsOptional()
  currency?: string;
}
```

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/adapter/entities/mobcash-withdrawal.entity.ts \
      agents/money-matrix/src/modules/adapter/dto/adapter.dto.ts
git commit -m "feat(money-matrix): add MobCash withdrawal entity and adapter DTOs"
```

---

## Task 8: Create MobCash Adapter — HMAC Guard + Service + Controller

**Files:**
- Create: `agents/money-matrix/src/modules/adapter/guards/hmac-auth.guard.ts`
- Create: `agents/money-matrix/src/modules/adapter/adapter.service.ts`
- Create: `agents/money-matrix/src/modules/adapter/adapter.controller.ts`

**Step 1: Create HMAC auth guard**

Create `agents/money-matrix/src/modules/adapter/guards/hmac-auth.guard.ts`:

```typescript
import { Injectable, CanActivate, ExecutionContext, UnauthorizedException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class HmacAuthGuard implements CanActivate {
  private readonly logger = new Logger(HmacAuthGuard.name);

  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const signature = request.headers['x-signature'];
    const webhookSecret = this.configService.get<string>('NATIVEPAY_WEBHOOK_SECRET');

    if (!webhookSecret) {
      const isDev = this.configService.get<string>('NODE_ENV') === 'development';
      if (isDev) {
        this.logger.warn('HMAC verification skipped in development mode');
        return true;
      }
      throw new UnauthorizedException('Webhook secret not configured');
    }

    if (!signature) {
      throw new UnauthorizedException('Missing x-signature header');
    }

    const body = JSON.stringify(request.body);
    const computedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(body)
      .digest('hex');

    const valid = crypto.timingSafeEqual(
      Buffer.from(signature.toLowerCase()),
      Buffer.from(computedSignature.toLowerCase()),
    );

    if (!valid) {
      this.logger.warn('HMAC signature verification failed');
      throw new UnauthorizedException('Invalid signature');
    }

    return true;
  }
}
```

**Step 2: Create adapter service**

Create `agents/money-matrix/src/modules/adapter/adapter.service.ts`:

```typescript
import { Injectable, Logger, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MobCashWithdrawal, MobCashWithdrawalStatus } from './entities/mobcash-withdrawal.entity';
import { CreditPlayerDto, DebitPlayerDto, NotifyWithdrawalCompleteDto } from './dto/adapter.dto';

@Injectable()
export class AdapterService {
  private readonly logger = new Logger(AdapterService.name);

  constructor(
    @InjectRepository(MobCashWithdrawal)
    private readonly mobcashWithdrawalRepo: Repository<MobCashWithdrawal>,
  ) {}

  /**
   * Credit player wallet — called by NativePay when agent deposits cash
   */
  async creditPlayer(dto: CreditPlayerDto, tenantId: string): Promise<{ merchant_ref: string; status: string }> {
    this.logger.log(`CreditPlayer: account=${dto.player_account_id}, amount=${dto.amount} ${dto.currency}, ref=${dto.reference}`);

    // Idempotency check
    const existing = await this.findTransactionByReference(dto.reference);
    if (existing) {
      this.logger.warn(`Duplicate CreditPlayer request: ${dto.reference}`);
      return { merchant_ref: existing.id, status: 'credited' };
    }

    // TODO: Look up player by account number via gammatrix-core HTTP call
    // TODO: Credit player wallet via wallet service
    // TODO: Record transaction in money-matrix

    const merchantRef = `NTV_DEP_${Date.now()}`;
    return { merchant_ref: merchantRef, status: 'credited' };
  }

  /**
   * Debit player wallet — called by NativePay
   */
  async debitPlayer(dto: DebitPlayerDto, tenantId: string): Promise<{ merchant_ref: string; status: string }> {
    this.logger.log(`DebitPlayer: account=${dto.player_account_id}, amount=${dto.amount} ${dto.currency}, ref=${dto.reference}`);

    // Idempotency check
    const existing = await this.findTransactionByReference(dto.reference);
    if (existing) {
      return { merchant_ref: existing.id, status: 'debited' };
    }

    // TODO: Look up player by account number
    // TODO: Validate balance
    // TODO: Debit wallet

    const merchantRef = `NTV_WD_${Date.now()}`;
    return { merchant_ref: merchantRef, status: 'debited' };
  }

  /**
   * Get player info — called by NativePay for agent verification
   */
  async getPlayerInfo(accountId: string, tenantId: string): Promise<{
    player_account_id: string;
    name: string;
    status: string;
    currency: string;
  }> {
    this.logger.log(`GetPlayerInfo: account=${accountId}`);

    // TODO: Look up player by account number via gammatrix-core
    // Return partial name for privacy (e.g., "John D.")

    throw new NotFoundException(`Player not found: ${accountId}`);
  }

  /**
   * Get player balance — called by NativePay
   */
  async getPlayerBalance(accountId: string, tenantId: string): Promise<{
    player_account_id: string;
    available_balance: number;
    currency: string;
  }> {
    this.logger.log(`GetPlayerBalance: account=${accountId}`);

    // TODO: Look up player + wallet via gammatrix-core

    throw new NotFoundException(`Player not found: ${accountId}`);
  }

  /**
   * Notify withdrawal complete — called by NativePay after agent dispenses cash
   */
  async notifyWithdrawalComplete(dto: NotifyWithdrawalCompleteDto): Promise<{ status: string }> {
    this.logger.log(`NotifyWithdrawalComplete: merchant_ref=${dto.merchant_ref}, agent_ref=${dto.agent_ref}`);

    const withdrawal = await this.mobcashWithdrawalRepo.findOne({
      where: { merchantReference: dto.merchant_ref },
    });

    if (!withdrawal) {
      throw new NotFoundException(`Withdrawal not found: ${dto.merchant_ref}`);
    }

    if (withdrawal.status === MobCashWithdrawalStatus.COMPLETED) {
      return { status: 'acknowledged' };
    }

    withdrawal.status = MobCashWithdrawalStatus.COMPLETED;
    await this.mobcashWithdrawalRepo.save(withdrawal);

    // TODO: Finalize wallet debit if using hold pattern

    return { status: 'acknowledged' };
  }

  private async findTransactionByReference(reference: string): Promise<{ id: string } | null> {
    // TODO: Look up by NativePay reference in transaction metadata
    return null;
  }
}
```

**Step 3: Create adapter controller**

Create `agents/money-matrix/src/modules/adapter/adapter.controller.ts`:

```typescript
import { Controller, Post, Get, Body, Query, UseGuards, Logger, HttpCode, HttpStatus } from '@nestjs/common';
import { AdapterService } from './adapter.service';
import { HmacAuthGuard } from './guards/hmac-auth.guard';
import {
  CreditPlayerDto,
  DebitPlayerDto,
  NotifyWithdrawalCompleteDto,
  PlayerInfoQueryDto,
  PlayerBalanceQueryDto,
} from './dto/adapter.dto';
import { Public } from '@common/decorators/public.decorator';

@Controller('api/v1/adapter')
@UseGuards(HmacAuthGuard)
@Public()
export class AdapterController {
  private readonly logger = new Logger(AdapterController.name);

  constructor(private readonly adapterService: AdapterService) {}

  @Post('credit-player')
  @HttpCode(HttpStatus.OK)
  async creditPlayer(@Body() dto: CreditPlayerDto) {
    // TODO: Extract tenantId from request context or NativePay payload
    const tenantId = 'default';
    return this.adapterService.creditPlayer(dto, tenantId);
  }

  @Post('debit-player')
  @HttpCode(HttpStatus.OK)
  async debitPlayer(@Body() dto: DebitPlayerDto) {
    const tenantId = 'default';
    return this.adapterService.debitPlayer(dto, tenantId);
  }

  @Get('player-info')
  async getPlayerInfo(@Query() query: PlayerInfoQueryDto) {
    const tenantId = 'default';
    return this.adapterService.getPlayerInfo(query.player_account_id, tenantId);
  }

  @Get('player-balance')
  async getPlayerBalance(@Query() query: PlayerBalanceQueryDto) {
    const tenantId = 'default';
    return this.adapterService.getPlayerBalance(query.player_account_id, tenantId);
  }

  @Post('notify-withdrawal-complete')
  @HttpCode(HttpStatus.OK)
  async notifyWithdrawalComplete(@Body() dto: NotifyWithdrawalCompleteDto) {
    return this.adapterService.notifyWithdrawalComplete(dto);
  }
}
```

**Step 4: Commit**

```bash
git add agents/money-matrix/src/modules/adapter/guards/hmac-auth.guard.ts \
      agents/money-matrix/src/modules/adapter/adapter.service.ts \
      agents/money-matrix/src/modules/adapter/adapter.controller.ts
git commit -m "feat(money-matrix): add MobCash adapter guard, service, and controller"
```

---

## Task 9: Create Withdrawal Code Service + NativePay Merchant API Client

**Files:**
- Create: `agents/money-matrix/src/modules/adapter/services/withdrawal-code.service.ts`
- Create: `agents/money-matrix/src/modules/adapter/services/nativepay-merchant-api.service.ts`

**Step 1: Create withdrawal code service**

Create `agents/money-matrix/src/modules/adapter/services/withdrawal-code.service.ts`:

```typescript
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MobCashWithdrawal, MobCashWithdrawalStatus } from '../entities/mobcash-withdrawal.entity';

// Exclude ambiguous characters: 0, O, 1, I, L
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

@Injectable()
export class WithdrawalCodeService {
  private readonly logger = new Logger(WithdrawalCodeService.name);

  constructor(
    @InjectRepository(MobCashWithdrawal)
    private readonly mobcashRepo: Repository<MobCashWithdrawal>,
  ) {}

  /**
   * Generate a unique withdrawal code: MBC-XXXX-XXXX
   */
  generateCode(): string {
    let code = '';
    for (let i = 0; i < 8; i++) {
      code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    }
    return `MBC-${code.slice(0, 4)}-${code.slice(4)}`;
  }

  /**
   * Create a MobCash withdrawal record with code
   */
  async createWithdrawal(params: {
    transactionId: string;
    userId: string;
    tenantId: string;
    amount: string;
    currency: string;
  }): Promise<MobCashWithdrawal> {
    const code = this.generateCode();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24);

    const withdrawal = this.mobcashRepo.create({
      transactionId: params.transactionId,
      userId: params.userId,
      tenantId: params.tenantId,
      withdrawalCode: code,
      codeExpiresAt: expiresAt,
      amount: params.amount,
      currency: params.currency,
      status: MobCashWithdrawalStatus.PENDING_REGISTRATION,
      merchantReference: params.transactionId,
    });

    return this.mobcashRepo.save(withdrawal);
  }

  /**
   * Expire unclaimed withdrawal codes — runs every 5 minutes
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async expireUnclaimedCodes(): Promise<void> {
    const expirableStatuses = [
      MobCashWithdrawalStatus.PENDING_REGISTRATION,
      MobCashWithdrawalStatus.REGISTERED,
      MobCashWithdrawalStatus.AGENT_CLAIMED,
    ];

    const expired = await this.mobcashRepo.find({
      where: {
        status: In(expirableStatuses),
        codeExpiresAt: LessThan(new Date()),
      },
    });

    for (const withdrawal of expired) {
      this.logger.log(`Expiring MobCash withdrawal: ${withdrawal.withdrawalCode}`);
      withdrawal.status = MobCashWithdrawalStatus.EXPIRED;
      await this.mobcashRepo.save(withdrawal);

      // TODO: Refund player wallet
      // TODO: Emit expiry event via Kafka for notification-gateway
    }

    if (expired.length > 0) {
      this.logger.log(`Expired ${expired.length} MobCash withdrawal codes`);
    }
  }
}
```

**Step 2: Create NativePay Merchant API client**

Create `agents/money-matrix/src/modules/adapter/services/nativepay-merchant-api.service.ts`:

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import * as crypto from 'crypto';

@Injectable()
export class NativePayMerchantApiService {
  private readonly logger = new Logger(NativePayMerchantApiService.name);
  private readonly timeoutMs = 10000;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  private getBaseUrl(): string {
    return this.configService.get<string>('NATIVEPAY_BASE_URL') || 'https://api.nativepay.com';
  }

  private getApiKey(): string {
    return this.configService.get<string>('NATIVEPAY_API_KEY') || '';
  }

  private getWebhookSecret(): string {
    return this.configService.get<string>('NATIVEPAY_WEBHOOK_SECRET') || '';
  }

  private signRequest(body: string): string {
    return crypto
      .createHmac('sha256', this.getWebhookSecret())
      .update(body)
      .digest('hex');
  }

  private getHeaders(body: string): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-API-Key': this.getApiKey(),
      'X-Signature': this.signRequest(body),
    };
  }

  /**
   * Register a withdrawal with NativePay
   */
  async registerWithdrawal(params: {
    playerAccountId: string;
    amount: number;
    currency: string;
    withdrawalCode: string;
    codeExpiresAt: string;
    merchantReference: string;
  }): Promise<{ success: boolean; withdrawalId?: string; error?: string }> {
    const body = {
      player_account_id: params.playerAccountId,
      amount: params.amount,
      currency: params.currency,
      withdrawal_code: params.withdrawalCode,
      code_expires_at: params.codeExpiresAt,
      merchant_reference: params.merchantReference,
    };

    const bodyStr = JSON.stringify(body);

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(
            `${this.getBaseUrl()}/api/v1/merchant/withdrawals`,
            body,
            { headers: this.getHeaders(bodyStr) },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(`NativePay register withdrawal error: ${error.message}`);
              throw error;
            }),
          ),
      );

      if (response.data?.id) {
        return { success: true, withdrawalId: response.data.id };
      }
      return { success: false, error: response.data?.message || 'Unknown error' };
    } catch (error) {
      this.logger.error(`Failed to register withdrawal: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Confirm deposit acknowledgement
   */
  async confirmDeposit(depositId: string): Promise<{ success: boolean; error?: string }> {
    const body = {};
    const bodyStr = JSON.stringify(body);

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(
            `${this.getBaseUrl()}/api/v1/merchant/deposits/${depositId}/confirm`,
            body,
            { headers: this.getHeaders(bodyStr) },
          )
          .pipe(timeout(this.timeoutMs)),
      );

      return { success: true };
    } catch (error) {
      this.logger.error(`Failed to confirm deposit: ${error.message}`);
      return { success: false, error: error.message };
    }
  }

  /**
   * Check withdrawal status
   */
  async getWithdrawalStatus(withdrawalId: string): Promise<{ success: boolean; status?: string; error?: string }> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get(
            `${this.getBaseUrl()}/api/v1/merchant/withdrawals/${withdrawalId}`,
            { headers: { 'X-API-Key': this.getApiKey() } },
          )
          .pipe(timeout(this.timeoutMs)),
      );

      return { success: true, status: response.data?.status };
    } catch (error) {
      this.logger.error(`Failed to check withdrawal status: ${error.message}`);
      return { success: false, error: error.message };
    }
  }
}
```

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/adapter/services/withdrawal-code.service.ts \
      agents/money-matrix/src/modules/adapter/services/nativepay-merchant-api.service.ts
git commit -m "feat(money-matrix): add withdrawal code service and NativePay merchant API client"
```

---

## Task 10: Create Adapter Module + MobCash Withdrawal Migration

**Files:**
- Create: `agents/money-matrix/src/modules/adapter/adapter.module.ts`
- Create: `agents/money-matrix/src/migrations/1740000000002-AddMobCashWithdrawals.ts`
- Modify: `agents/money-matrix/src/migrations/index.ts`
- Modify: `agents/money-matrix/src/app.module.ts` (import AdapterModule)

**Step 1: Create adapter module**

Create `agents/money-matrix/src/modules/adapter/adapter.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AdapterController } from './adapter.controller';
import { AdapterService } from './adapter.service';
import { HmacAuthGuard } from './guards/hmac-auth.guard';
import { MobCashWithdrawal } from './entities/mobcash-withdrawal.entity';
import { WithdrawalCodeService } from './services/withdrawal-code.service';
import { NativePayMerchantApiService } from './services/nativepay-merchant-api.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([MobCashWithdrawal]),
    HttpModule.register({ timeout: 10000 }),
    ConfigModule,
    ScheduleModule.forRoot(),
  ],
  controllers: [AdapterController],
  providers: [
    AdapterService,
    HmacAuthGuard,
    WithdrawalCodeService,
    NativePayMerchantApiService,
  ],
  exports: [AdapterService, WithdrawalCodeService, NativePayMerchantApiService],
})
export class AdapterModule {}
```

**Step 2: Create migration for mobcash_withdrawals table**

Create `agents/money-matrix/src/migrations/1740000000002-AddMobCashWithdrawals.ts`:

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMobCashWithdrawals1740000000002 implements MigrationInterface {
  name = 'AddMobCashWithdrawals1740000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "mobcash_withdrawals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "transaction_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "tenant_id" uuid NOT NULL,
        "withdrawal_code" varchar(12) NOT NULL,
        "code_expires_at" timestamptz NOT NULL,
        "nativepay_withdrawal_id" varchar,
        "amount" decimal(19,4) NOT NULL,
        "currency" char(3) NOT NULL,
        "status" varchar NOT NULL DEFAULT 'pending_registration',
        "merchant_reference" varchar,
        "created_at" timestamptz NOT NULL DEFAULT NOW(),
        "updated_at" timestamptz NOT NULL DEFAULT NOW(),
        CONSTRAINT "PK_mobcash_withdrawals" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_mobcash_withdrawals_code"
      ON "mobcash_withdrawals" ("withdrawal_code");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_mobcash_withdrawals_status_expires"
      ON "mobcash_withdrawals" ("status", "code_expires_at");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_mobcash_withdrawals_user_created"
      ON "mobcash_withdrawals" ("user_id", "created_at");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "mobcash_withdrawals";`);
  }
}
```

**Step 3: Register migration in index.ts**

Add import and export for the new migration in `agents/money-matrix/src/migrations/index.ts`.

**Step 4: Import AdapterModule in AppModule**

In `agents/money-matrix/src/app.module.ts`, add:
```typescript
import { AdapterModule } from '@modules/adapter/adapter.module';
```
And add `AdapterModule` to the imports array.

**Step 5: Commit**

```bash
git add agents/money-matrix/src/modules/adapter/adapter.module.ts \
      agents/money-matrix/src/migrations/1740000000002-AddMobCashWithdrawals.ts \
      agents/money-matrix/src/migrations/index.ts \
      agents/money-matrix/src/app.module.ts
git commit -m "feat(money-matrix): add adapter module and MobCash withdrawal migration"
```

---

## Task 11: Build and Verify

**Step 1: Run TypeScript compilation**

```bash
cd agents/money-matrix && npx tsc --noEmit
```

Expected: No errors. If there are errors, fix them.

**Step 2: Run existing tests**

```bash
cd agents/money-matrix && npx jest --passWithNoTests
```

Expected: All existing tests pass.

**Step 3: Final commit if any fixes needed**

```bash
git add -A
git commit -m "fix(money-matrix): resolve build issues from NativePay integration"
```
