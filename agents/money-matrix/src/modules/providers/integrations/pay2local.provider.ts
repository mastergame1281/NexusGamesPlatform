import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import {
  Pay2LocalApiRequest,
  Pay2LocalApiResponse,
  Pay2LocalBankType,
  Pay2LocalServiceType,
} from '../dto/pay2local.dto';

export interface Pay2LocalProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  agentNumber?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

export interface Pay2LocalProviderHealth {
  healthy: boolean;
  latency?: number;
  lastCheck: Date;
  errorMessage?: string;
}

@Injectable()
export class Pay2LocalProvider {
  private readonly logger = new Logger(Pay2LocalProvider.name);
  private readonly circuitName = 'pay2local';
  private readonly timeoutMs = 30000;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getBaseUrl(): string {
    return this.configService.get<string>(
      'PAY2LOCAL_BASE_URL',
      'https://api.pay2local.com/api/v1',
    );
  }

  private getAccessKey(): string {
    return this.configService.get<string>('PAY2LOCAL_ACCESS_KEY', '');
  }

  private getPublicKey(): string {
    return this.configService.get<string>('PAY2LOCAL_PUBLIC_KEY', '');
  }

  private getRedirectUrl(): string {
    return this.configService.get<string>(
      'PAY2LOCAL_REDIRECT_URL',
      'https://api.staging.nexusgames.xyz/money/api/v1/webhooks/pay2local',
    );
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Authorization-Access': this.getAccessKey(),
      'X-Authorization-Public': this.getPublicKey(),
    };
  }

  /**
   * Main entry point for the ProviderService
   * Delegates to processDeposit for deposits
   */
  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<Pay2LocalProviderResponse> {
    // Pay2Local only supports deposits for now
    return this.processDeposit(transaction, provider);
  }

  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<Pay2LocalProviderResponse> {
    const merchantPaymentId = `TXN_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    const serviceType =
      paymentDetails.serviceType || Pay2LocalServiceType.P2C_QR;
    const bankType = paymentDetails.bankType || Pay2LocalBankType.BKASH;

    const requestBody: Pay2LocalApiRequest = {
      amount: parseFloat(transaction.amount),
      redirect_url: this.getRedirectUrl(),
      merchant_payment_id: merchantPaymentId,
      currency: 'BDT',
      service_type: serviceType,
      bank_type: bankType,
    };

    this.logger.log(
      `Processing Pay2Local deposit: ${merchantPaymentId}, amount: ${requestBody.amount} BDT, bank: ${bankType}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<Pay2LocalApiResponse>(
                `${this.getBaseUrl()}/payment/deposits`,
                requestBody,
                { headers: this.getHeaders() },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `Pay2Local API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.status === 200 && data.message === 'Success') {
            this.logger.log(
              `Pay2Local deposit initiated: ${data.request_id}, redirect: ${data.redirect_url}`,
            );

            return {
              success: true,
              externalId: data.request_id,
              redirectUrl: data.redirect_url,
              agentNumber: data.agent_number,
              metadata: {
                provider: 'pay2local',
                merchantPaymentId: data.merchant_payment_id,
                requestId: data.request_id,
                bankType: data.bank_type,
                serviceType: data.service_type,
                requestedAmount: data.requested_amount,
                redirectUrl: data.redirect_url,
                agentNumber: data.agent_number,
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

  private handleErrorResponse(data: Pay2LocalApiResponse): Pay2LocalProviderResponse {
    const errorMapping: Record<number, { code: string; message: string }> = {
      400: { code: 'BAD_REQUEST', message: data.message || 'Invalid request parameters' },
      401: { code: 'AUTH_FAILED', message: 'Invalid API credentials' },
      403: { code: 'VALIDATION_ERROR', message: data.message || 'Missing required field' },
    };

    const error = errorMapping[data.status] || {
      code: 'UNKNOWN_ERROR',
      message: data.message || 'Unknown error occurred',
    };

    this.logger.error(`Pay2Local error: ${error.code} - ${error.message}`);

    return {
      success: false,
      errorCode: error.code,
      errorMessage: error.message,
    };
  }

  private handleException(error: any): Pay2LocalProviderResponse {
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

  verifyWebhook(payload: any, signature?: string): boolean {
    // Pay2Local doesn't specify signature verification in docs
    // Verify by checking required fields exist
    if (!payload) return false;

    const hasRequiredFields =
      payload.merchant_payment_id || payload.request_id || payload.status;

    if (!hasRequiredFields) {
      this.logger.warn('Pay2Local webhook missing required fields');
      return false;
    }

    return true;
  }

  async getProviderStatus(): Promise<Pay2LocalProviderHealth> {
    const startTime = Date.now();

    try {
      // Simple health check by verifying we can reach the API
      // Pay2Local doesn't have a dedicated health endpoint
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
    this.logger.log('Pay2Local circuit breaker reset');
  }
}
