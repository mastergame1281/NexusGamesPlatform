# A-Pay Payment Provider Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Integrate A-Pay as a payment provider supporting deposits and withdrawals via Payment Page redirect, with per-tenant credentials and project-based webhook routing.

**Architecture:** New provider following existing Pay2Local pattern - APayProvider class for API calls, webhook handler for callbacks, project-to-tenant mapping for multi-tenant support. Factory pattern extended to instantiate A-Pay provider.

**Tech Stack:** NestJS, TypeORM, class-validator, rxjs (HttpService), existing CircuitBreakerService

---

## Task 1: Create A-Pay DTOs

**Files:**
- Create: `agents/money-matrix/src/modules/providers/dto/apay.dto.ts`

**Step 1: Create the DTO file with enums and interfaces**

```typescript
import {
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsNotEmpty,
  IsObject,
  Min,
  IsUrl,
} from 'class-validator';
import { Expose, Transform } from 'class-transformer';

// ===== Enums =====

export enum APayTransactionStatus {
  PENDING = 'Pending',
  SUCCESS = 'Success',
  FAILED = 'Failed',
}

// ===== Config Interface =====

export interface APayConfig {
  apiKey: string;
  projectId: string;
  baseUrl: string;
  returnUrl: string;
  webhookSecret?: string;
}

// ===== API Request Interfaces =====

export interface APayCreatePaymentPageRequest {
  currency: string;
  return_url: string;
  custom_user_id: string;
  custom_transaction_id: string;
  amount?: number;
  payment_system?: string;
  language?: string;
  webhook_id?: string;
  data?: Record<string, any>;
}

export interface APayCreateDepositRequest {
  amount: number;
  currency: string;
  payment_system: string;
  custom_user_id: string;
  custom_transaction_id: string;
  data?: Record<string, any>;
}

export interface APayCreateWithdrawalRequest {
  amount: number;
  currency: string;
  payment_system: string;
  custom_user_id: string;
  custom_transaction_id: string;
  data: Record<string, any>;
}

// ===== API Response Interfaces =====

export interface APayCreatePaymentPageResponse {
  success: boolean;
  order_id?: string;
  payment_page_url?: string;
  message?: string;
  code?: number;
}

export interface APayCreateDepositResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayCreateWithdrawalResponse {
  success: boolean;
  order_id?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayDepositInfoResponse {
  success: boolean;
  order_id?: string;
  custom_transaction_id?: string;
  amount?: number;
  currency?: string;
  payment_system?: string;
  status?: string;
  message?: string;
  code?: number;
}

export interface APayPaymentSystemInfo {
  payment_system: string;
  name: string;
  currency: string;
  country: string;
  deposit_enabled: boolean;
  withdrawal_enabled: boolean;
  min_deposit?: number;
  max_deposit?: number;
  min_withdrawal?: number;
  max_withdrawal?: number;
}

// ===== Provider Response Interface =====

export interface APayProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  status?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

export interface APayProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

// ===== Webhook DTO =====

export class APayWebhookDto {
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
  @Expose({ name: 'custom_user_id' })
  customUserId?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'project_id' })
  projectId?: string;

  @IsNumber()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? parseFloat(value) : value))
  amount?: number;

  @IsString()
  @IsOptional()
  currency?: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'payment_system' })
  paymentSystem?: string;

  @IsString()
  @IsOptional()
  status?: string;

  @IsString()
  @IsOptional()
  message?: string;

  @IsString()
  @IsOptional()
  timestamp?: string;

  @IsString()
  @IsOptional()
  signature?: string;
}

// ===== Validation DTOs =====

export class APayDepositRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  currency: string;

  @IsString()
  @IsOptional()
  @Expose({ name: 'payment_system' })
  paymentSystem?: string;
}

export class APayWithdrawalRequestDto {
  @IsNumber()
  @Min(1)
  amount: number;

  @IsString()
  @IsNotEmpty()
  currency: string;

  @IsString()
  @IsNotEmpty()
  @Expose({ name: 'payment_system' })
  paymentSystem: string;

  @IsObject()
  @IsNotEmpty()
  data: Record<string, any>;
}
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/providers/dto/apay.dto.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/providers/dto/apay.dto.ts
git commit -m "feat(money-matrix): add A-Pay DTOs and interfaces"
```

---

## Task 2: Create APayProjectMapping Entity

**Files:**
- Create: `agents/money-matrix/src/modules/providers/entities/apay-project-mapping.entity.ts`

**Step 1: Create the entity file**

```typescript
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

@Entity('apay_project_mappings')
@Unique(['projectId'])
@Index(['tenantId'])
export class APayProjectMapping {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'project_id' })
  @Index()
  projectId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/providers/entities/apay-project-mapping.entity.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/providers/entities/apay-project-mapping.entity.ts
git commit -m "feat(money-matrix): add APayProjectMapping entity"
```

---

## Task 3: Create A-Pay Provider

**Files:**
- Create: `agents/money-matrix/src/modules/providers/integrations/apay.provider.ts`
- Reference: `agents/money-matrix/src/modules/providers/integrations/pay2local.provider.ts`

**Step 1: Create the provider file**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import {
  APayConfig,
  APayProviderResponse,
  APayProviderHealth,
  APayCreatePaymentPageRequest,
  APayCreatePaymentPageResponse,
  APayCreateWithdrawalRequest,
  APayCreateWithdrawalResponse,
  APayDepositInfoResponse,
} from '../dto/apay.dto';

@Injectable()
export class APayProvider {
  private readonly logger = new Logger(APayProvider.name);
  private readonly circuitName = 'apay';
  private readonly timeoutMs = 30000;

  constructor(
    private readonly config: APayConfig,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getBaseUrl(): string {
    return this.config.baseUrl || 'https://api.a-pay.one';
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'apikey': this.config.apiKey,
    };
  }

  private getProjectIdParam(): string {
    return this.config.projectId;
  }

  /**
   * Main entry point - routes to deposit or withdrawal
   */
  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<APayProviderResponse> {
    if (transaction.type === 'withdrawal') {
      return this.processWithdrawal(transaction, provider);
    }
    return this.processDeposit(transaction, provider);
  }

  /**
   * Process deposit via Payment Page redirect
   */
  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<APayProviderResponse> {
    const customTransactionId = `DEP_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    const requestBody: APayCreatePaymentPageRequest = {
      currency: transaction.currency || 'USD',
      return_url: this.config.returnUrl,
      custom_user_id: transaction.playerId,
      custom_transaction_id: customTransactionId,
      amount: parseFloat(transaction.amount),
    };

    // Add optional payment system if specified
    if (paymentDetails.paymentSystem) {
      requestBody.payment_system = paymentDetails.paymentSystem;
    }

    this.logger.log(
      `Processing A-Pay deposit: ${customTransactionId}, amount: ${requestBody.amount} ${requestBody.currency}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<APayCreatePaymentPageResponse>(
                `${this.getBaseUrl()}/Remotes/create-payment-page?project_id=${this.getProjectIdParam()}`,
                requestBody,
                { headers: this.getHeaders() },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `A-Pay API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.success && data.order_id && data.payment_page_url) {
            this.logger.log(
              `A-Pay deposit initiated: ${data.order_id}, redirect: ${data.payment_page_url}`,
            );

            return {
              success: true,
              externalId: data.order_id,
              redirectUrl: data.payment_page_url,
              metadata: {
                provider: 'apay',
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

  /**
   * Process withdrawal request
   */
  async processWithdrawal(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<APayProviderResponse> {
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

    const requestBody: APayCreateWithdrawalRequest = {
      amount: parseFloat(transaction.amount),
      currency: transaction.currency || 'USD',
      payment_system: paymentDetails.paymentSystem,
      custom_user_id: transaction.playerId,
      custom_transaction_id: customTransactionId,
      data: paymentDetails.data,
    };

    this.logger.log(
      `Processing A-Pay withdrawal: ${customTransactionId}, amount: ${requestBody.amount} ${requestBody.currency}, system: ${requestBody.payment_system}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<APayCreateWithdrawalResponse>(
                `${this.getBaseUrl()}/Remotes/create-withdrawal?project_id=${this.getProjectIdParam()}`,
                requestBody,
                { headers: this.getHeaders() },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `A-Pay Withdrawal API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.success && data.order_id) {
            this.logger.log(
              `A-Pay withdrawal initiated: ${data.order_id}, status: ${data.status}`,
            );

            return {
              success: true,
              externalId: data.order_id,
              status: data.status,
              metadata: {
                provider: 'apay',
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

  /**
   * Check deposit/transaction status
   */
  async checkPaymentStatus(
    orderId: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: APayDepositInfoResponse;
    errorMessage?: string;
  }> {
    this.logger.log(`Checking A-Pay payment status: ${orderId}`);

    try {
      const response = await firstValueFrom(
        this.httpService
          .get<APayDepositInfoResponse>(
            `${this.getBaseUrl()}/Remotes/deposit-info`,
            {
              headers: this.getHeaders(),
              params: {
                project_id: this.getProjectIdParam(),
                order_id: orderId,
              },
            },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(
                `A-Pay Status API error: ${error.message}`,
                error.response?.data,
              );
              throw error;
            }),
          ),
      );

      const data = response.data;

      if (data.success) {
        return {
          success: true,
          status: data.status,
          data,
        };
      } else {
        return {
          success: false,
          errorMessage: data.message || `Status check failed`,
        };
      }
    } catch (error) {
      this.logger.error(`Failed to check payment status: ${error.message}`);
      return {
        success: false,
        errorMessage: error.message,
      };
    }
  }

  private handleErrorResponse(data: any): APayProviderResponse {
    const errorCode = data.code?.toString() || 'UNKNOWN_ERROR';
    const errorMessage = data.message || 'Unknown error occurred';

    this.logger.error(`A-Pay error: ${errorCode} - ${errorMessage}`);

    return {
      success: false,
      errorCode,
      errorMessage,
    };
  }

  private handleException(error: any): APayProviderResponse {
    if (error.response?.data) {
      const status = error.response.status;
      const message = error.response.data?.message || error.message;

      return {
        success: false,
        errorCode: `HTTP_${status}`,
        errorMessage: message,
      };
    }

    if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
      return {
        success: false,
        errorCode: 'TIMEOUT',
        errorMessage: 'Request timed out',
      };
    }

    return {
      success: false,
      errorCode: 'NETWORK_ERROR',
      errorMessage: error.message || 'Network error occurred',
    };
  }

  /**
   * Verify webhook signature (if A-Pay provides one)
   */
  verifyWebhook(payload: any, signature?: string): boolean {
    if (!payload) return false;

    // Check required fields exist
    const hasRequiredFields =
      payload.order_id || payload.custom_transaction_id || payload.status;

    if (!hasRequiredFields) {
      this.logger.warn('A-Pay webhook missing required fields');
      return false;
    }

    // TODO: Implement signature verification if A-Pay provides HMAC
    // if (signature && this.config.webhookSecret) {
    //   const expectedSignature = crypto
    //     .createHmac('sha256', this.config.webhookSecret)
    //     .update(JSON.stringify(payload))
    //     .digest('hex');
    //   return signature === expectedSignature;
    // }

    return true;
  }

  async getProviderStatus(): Promise<APayProviderHealth> {
    const startTime = Date.now();

    try {
      const circuitState = this.circuitBreaker.getState(this.circuitName);

      if (circuitState === 'OPEN') {
        return {
          healthy: false,
          lastCheck: new Date(),
          errorMessage: 'Circuit breaker is open',
        };
      }

      return {
        healthy: true,
        latency: Date.now() - startTime,
        lastCheck: new Date(),
      };
    } catch (error) {
      return {
        healthy: false,
        latency: Date.now() - startTime,
        lastCheck: new Date(),
        errorMessage: error.message,
      };
    }
  }

  getCircuitState(): string {
    return this.circuitBreaker.getState(this.circuitName);
  }

  resetCircuit(): void {
    this.circuitBreaker.reset(this.circuitName);
    this.logger.log('A-Pay circuit breaker reset');
  }
}
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/providers/integrations/apay.provider.ts`
Expected: No errors (may need to check imports resolve)

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/providers/integrations/apay.provider.ts
git commit -m "feat(money-matrix): add APayProvider implementation"
```

---

## Task 4: Create A-Pay Webhook Handler

**Files:**
- Create: `agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.ts`
- Reference: `agents/money-matrix/src/modules/webhooks/services/handlers/pay2local-webhook.handler.ts`

**Step 1: Create the webhook handler**

```typescript
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';
import { APayProjectMapping } from '@modules/providers/entities/apay-project-mapping.entity';

/**
 * Handles A-Pay webhook events for deposits and withdrawals
 */
@Injectable()
export class APayWebhookHandler {
  private readonly logger = new Logger(APayWebhookHandler.name);

  constructor(
    private readonly helper: WebhookHelperService,
    @InjectRepository(APayProjectMapping)
    private readonly projectMappingRepo: Repository<APayProjectMapping>,
  ) {}

  /**
   * Process A-Pay webhook event
   *
   * Expected payload fields:
   * - order_id: A-Pay order ID
   * - custom_transaction_id: Our transaction ID with prefix (DEP_xxx or WD_xxx)
   * - custom_user_id: Player ID
   * - project_id: A-Pay project ID (maps to tenant)
   * - amount: Transaction amount
   * - currency: Currency code
   * - payment_system: Payment method used
   * - status: 'Success', 'Pending', 'Failed'
   * - message: Status message
   * - timestamp: ISO 8601 timestamp
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const status = payload.status;
    const projectId = payload.project_id;

    this.logger.log(
      `Processing A-Pay webhook: status=${status}, project=${projectId}, order=${payload.order_id}`,
    );

    // Verify project_id maps to a tenant
    if (projectId) {
      const mapping = await this.projectMappingRepo.findOne({
        where: { projectId },
      });

      if (!mapping) {
        this.logger.warn(`A-Pay webhook: unknown project_id ${projectId}`);
        // Return success to prevent retries, but don't process
        return { success: true, action: 'unknown_project' };
      }
    }

    // Extract transaction ID from custom_transaction_id
    const { transactionId, isWithdrawal } = this.parseTransactionId(
      payload.custom_transaction_id,
    );

    if (!transactionId) {
      this.logger.warn(
        `A-Pay webhook: could not extract transactionId from ${payload.custom_transaction_id}`,
      );
      return { success: false, error: 'Could not extract transactionId' };
    }

    // Route based on status
    if (status === 'Success') {
      return isWithdrawal
        ? this.handleWithdrawalSuccess(webhookLog, payload, transactionId)
        : this.handleDepositSuccess(webhookLog, payload, transactionId);
    }

    if (status === 'Failed') {
      return isWithdrawal
        ? this.handleWithdrawalFailed(webhookLog, payload, transactionId)
        : this.handleDepositFailed(webhookLog, payload, transactionId);
    }

    if (status === 'Pending') {
      this.logger.log(`A-Pay: transaction ${transactionId} still pending`);
      return { success: true, action: 'pending', transactionId };
    }

    this.logger.log(`A-Pay: unhandled status ${status}`);
    return { success: true, action: 'ignored', transactionId };
  }

  private parseTransactionId(
    customTransactionId: string,
  ): { transactionId?: string; isWithdrawal: boolean } {
    if (customTransactionId?.startsWith('DEP_')) {
      return { transactionId: customTransactionId.substring(4), isWithdrawal: false };
    }
    if (customTransactionId?.startsWith('WD_')) {
      return { transactionId: customTransactionId.substring(3), isWithdrawal: true };
    }
    return { transactionId: undefined, isWithdrawal: false };
  }

  private async handleDepositSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.order_id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      if (transaction.type === 'deposit') {
        await this.helper.creditWalletAfterDeposit(transaction);
      }

      this.helper.emitSuccessEvent(transaction, 'apay', transaction.externalTransactionId, {
        paymentSystem: payload.payment_system,
        amount: payload.amount,
        currency: payload.currency,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process A-Pay deposit success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleDepositFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.errorCode = 'APAY_FAILED';
      transaction.errorMessage = payload.message || 'Payment failed';
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
        paymentSystem: payload.payment_system,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay deposit failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleWithdrawalSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.order_id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      // Debit reserved funds from wallet
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        await this.helper.debitWalletAfterWithdrawal(transaction);
        this.logger.log(`Debited wallet for successful withdrawal: ${transactionId}`);
      }

      this.helper.emitSuccessEvent(transaction, 'apay', transaction.externalTransactionId, {
        paymentSystem: payload.payment_system,
        amount: payload.amount,
        currency: payload.currency,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay withdrawal success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process A-Pay withdrawal success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleWithdrawalFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.errorCode = 'APAY_WITHDRAWAL_FAILED';
      transaction.errorMessage = payload.message || 'Withdrawal failed';
      await this.helper.saveTransaction(transaction);

      // Release reserved funds
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        try {
          await this.helper.releaseFundsForWithdrawal(
            transaction.metadata.walletId,
            parseFloat(transaction.amount),
          );
          this.logger.log(`Released funds for failed withdrawal: ${transactionId}`);
        } catch (releaseError) {
          this.logger.error(`Failed to release funds for ${transactionId}: ${releaseError.message}`);
        }
      }

      this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
        paymentSystem: payload.payment_system,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay withdrawal failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/webhooks/services/handlers/apay-webhook.handler.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/services/handlers/apay-webhook.handler.ts
git commit -m "feat(money-matrix): add APayWebhookHandler"
```

---

## Task 5: Create Migration for A-Pay Provider

**Files:**
- Create: `agents/money-matrix/src/migrations/{timestamp}-AddAPayProvider.ts`

**Step 1: Create the migration file**

```typescript
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAPayProvider1736150400000 implements MigrationInterface {
  name = 'AddAPayProvider1736150400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create apay_project_mappings table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "apay_project_mappings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "project_id" character varying NOT NULL,
        "tenant_id" character varying NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_apay_project_mappings_project_id" UNIQUE ("project_id"),
        CONSTRAINT "PK_apay_project_mappings" PRIMARY KEY ("id")
      )
    `);

    // Create indexes
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_apay_project_mappings_project_id" ON "apay_project_mappings" ("project_id")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_apay_project_mappings_tenant_id" ON "apay_project_mappings" ("tenant_id")
    `);

    // Insert A-Pay provider
    await queryRunner.query(`
      INSERT INTO "payment_providers" (
        "id",
        "code",
        "name",
        "type",
        "supported_currencies",
        "supported_countries",
        "supports_deposit",
        "supports_withdrawal",
        "is_active",
        "config",
        "created_at",
        "updated_at"
      ) VALUES (
        uuid_generate_v4(),
        'apay',
        'A-Pay',
        'PAYMENT_GATEWAY',
        '["USD","BDT","INR","PKR","KES","NPR","BRL","MXN","PEN","ARS","EGP","LKR","ETB","KHR","MMK","TND"]',
        '["BD","IN","PK","KE","NP","BR","MX","PE","AR","EG","LK","ET","KH","MM","TN"]',
        true,
        true,
        true,
        '{"baseUrl":"https://api.a-pay.one","timeoutMs":30000,"webhookPath":"/webhooks/apay"}',
        NOW(),
        NOW()
      )
      ON CONFLICT ("code") DO UPDATE SET
        "name" = EXCLUDED."name",
        "supported_currencies" = EXCLUDED."supported_currencies",
        "supported_countries" = EXCLUDED."supported_countries",
        "config" = EXCLUDED."config",
        "updated_at" = NOW()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove A-Pay provider
    await queryRunner.query(`
      DELETE FROM "payment_providers" WHERE "code" = 'apay'
    `);

    // Drop indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_apay_project_mappings_tenant_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_apay_project_mappings_project_id"`);

    // Drop table
    await queryRunner.query(`DROP TABLE IF EXISTS "apay_project_mappings"`);
  }
}
```

**Step 2: Register migration in index**

Modify: `agents/money-matrix/src/migrations/index.ts`

Add import and export for the new migration.

**Step 3: Commit**

```bash
git add agents/money-matrix/src/migrations/
git commit -m "feat(money-matrix): add migration for A-Pay provider"
```

---

## Task 6: Update PaymentProviderFactory

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts`

**Step 1: Add A-Pay import and case**

Add at top of file:
```typescript
import { APayProvider } from '../integrations/apay.provider';
```

Add new case in `createProvider` switch statement (around line 92-97):
```typescript
      case 'apay':
        return this.createAPayProvider(credentials) as T;
```

Add new private method after `createPay2LocalProvider`:
```typescript
  private createAPayProvider(credentials: Record<string, string>): APayProvider {
    const { apiKey, projectId, baseUrl, returnUrl, webhookSecret } = credentials;

    if (!apiKey || !projectId || !returnUrl) {
      throw new InvalidCredentialsException(
        'apay',
        'Missing required credentials: apiKey, projectId, returnUrl',
      );
    }

    return new APayProvider(
      {
        apiKey,
        projectId,
        baseUrl: baseUrl || 'https://api.a-pay.one',
        returnUrl,
        webhookSecret,
      },
      this.httpService,
      this.circuitBreaker,
    );
  }
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/providers/services/payment-provider.factory.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/providers/services/payment-provider.factory.ts
git commit -m "feat(money-matrix): add A-Pay to PaymentProviderFactory"
```

---

## Task 7: Update Webhooks Controller

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/webhooks.controller.ts`

**Step 1: Add A-Pay webhook endpoint**

Add new endpoint after existing Pay2Local webhook endpoint:
```typescript
  @Post('apay')
  @HttpCode(200)
  async handleAPayWebhook(
    @Body() payload: any,
    @Headers('x-signature') signature?: string,
  ): Promise<{ success: boolean }> {
    this.logger.log(`Received A-Pay webhook: ${JSON.stringify(payload)}`);

    try {
      await this.webhookProcessor.processWebhook('apay', payload, signature);
      return { success: true };
    } catch (error) {
      this.logger.error(`A-Pay webhook processing error: ${error.message}`);
      // Return 200 to prevent retries, log error for investigation
      return { success: true };
    }
  }
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/webhooks/webhooks.controller.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/webhooks.controller.ts
git commit -m "feat(money-matrix): add A-Pay webhook endpoint"
```

---

## Task 8: Update Webhook Processor Service

**Files:**
- Modify: `agents/money-matrix/src/modules/webhooks/services/webhook-processor.service.ts`

**Step 1: Add A-Pay handler import and injection**

Add import:
```typescript
import { APayWebhookHandler } from './handlers/apay-webhook.handler';
```

Add to constructor:
```typescript
    private readonly apayHandler: APayWebhookHandler,
```

Add case in `processWebhook` or `routeToHandler` method:
```typescript
      case 'apay':
        return this.apayHandler.process(webhookLog);
```

**Step 2: Verify file compiles**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit src/modules/webhooks/services/webhook-processor.service.ts`
Expected: No errors

**Step 3: Commit**

```bash
git add agents/money-matrix/src/modules/webhooks/services/webhook-processor.service.ts
git commit -m "feat(money-matrix): route A-Pay webhooks to handler"
```

---

## Task 9: Update Module Registrations

**Files:**
- Modify: `agents/money-matrix/src/modules/providers/providers.module.ts`
- Modify: `agents/money-matrix/src/modules/webhooks/webhooks.module.ts`

**Step 1: Update providers.module.ts**

Add entity import:
```typescript
import { APayProjectMapping } from './entities/apay-project-mapping.entity';
```

Add to TypeOrmModule.forFeature array:
```typescript
APayProjectMapping,
```

**Step 2: Update webhooks.module.ts**

Add handler import:
```typescript
import { APayWebhookHandler } from './services/handlers/apay-webhook.handler';
```

Add entity import:
```typescript
import { APayProjectMapping } from '@modules/providers/entities/apay-project-mapping.entity';
```

Add to TypeOrmModule.forFeature array:
```typescript
APayProjectMapping,
```

Add to providers array:
```typescript
APayWebhookHandler,
```

**Step 3: Verify modules compile**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npx tsc --noEmit`
Expected: No errors

**Step 4: Commit**

```bash
git add agents/money-matrix/src/modules/providers/providers.module.ts
git add agents/money-matrix/src/modules/webhooks/webhooks.module.ts
git commit -m "feat(money-matrix): register A-Pay entities and handlers in modules"
```

---

## Task 10: Build and Verify

**Step 1: Run full build**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npm run build`
Expected: Build succeeds with no errors

**Step 2: Run existing tests**

Run: `cd G:/nexdev/NexusGamesPlatform/agents/money-matrix && npm test`
Expected: All existing tests pass

**Step 3: Final commit**

```bash
git add -A
git commit -m "feat(money-matrix): complete A-Pay payment provider integration

- Add APayProvider for deposits (Payment Page) and withdrawals
- Add APayWebhookHandler for payment callbacks
- Add APayProjectMapping for tenant identification
- Add migration to seed A-Pay provider
- Update PaymentProviderFactory with A-Pay support
- Add /webhooks/apay endpoint

Supports 60+ payment systems across 15+ countries via A-Pay API."
```

---

## Summary

| Task | Component | Status |
|------|-----------|--------|
| 1 | A-Pay DTOs | Pending |
| 2 | APayProjectMapping Entity | Pending |
| 3 | APayProvider | Pending |
| 4 | APayWebhookHandler | Pending |
| 5 | Migration | Pending |
| 6 | PaymentProviderFactory | Pending |
| 7 | Webhooks Controller | Pending |
| 8 | Webhook Processor | Pending |
| 9 | Module Registrations | Pending |
| 10 | Build & Verify | Pending |

**Total Tasks:** 10
**Estimated Time:** 2-3 hours
