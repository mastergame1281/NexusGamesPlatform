import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import {
  JB007Config,
  JB007CreatePaymentRequest,
  JB007CreatePaymentResponse,
  JB007VerifyResponse,
} from '../dto/jb007.dto';

export interface JB007ProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

@Injectable()
export class JB007Provider {
  private readonly logger = new Logger(JB007Provider.name);
  private readonly circuitName = 'jb007';
  private readonly timeoutMs = 30000;

  constructor(
    private readonly config: JB007Config,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'API-KEY': this.config.apiKey,
    };
  }

  /**
   * Main entry point for the ProviderService
   * Delegates to processDeposit or processWithdrawal based on transaction type
   */
  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<JB007ProviderResponse> {
    if (transaction.type === 'withdrawal') {
      return this.processWithdrawal(transaction, provider);
    }
    return this.processDeposit(transaction, provider);
  }

  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<JB007ProviderResponse> {
    const merchantPaymentId = `TXN_${transaction.id}`;
    const metadata = (transaction.metadata as Record<string, any>) || {};

    const cusName = metadata.playerName || metadata.cusName || 'Player';
    const cusEmail = metadata.playerEmail || metadata.cusEmail || 'player@nexus.com';

    // Include our transactionId in success/cancel URLs for correlation on redirect back
    const successUrl = `${this.config.successUrl}?txn=${transaction.id}`;
    const cancelUrl = `${this.config.cancelUrl}?txn=${transaction.id}`;

    const requestBody: JB007CreatePaymentRequest = {
      cus_name: cusName,
      cus_email: cusEmail,
      amount: parseFloat(transaction.amount),
      success_url: successUrl,
      cancel_url: cancelUrl,
      meta_data: {
        transactionId: merchantPaymentId,
        tenantId: transaction.tenantId,
      },
    };

    this.logger.log(
      `Processing JB007 deposit: ${merchantPaymentId}, amount: ${requestBody.amount}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<JB007CreatePaymentResponse>(
                `${this.config.baseUrl}/api/payment/create`,
                requestBody,
                { headers: this.getHeaders(), proxy: false },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `JB007 API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.status && data.payment_url) {
            this.logger.log(
              `JB007 deposit initiated: redirect to ${data.payment_url}`,
            );

            return {
              success: true,
              externalId: undefined, // JB007 doesn't return an ID at creation — we get it on verify
              redirectUrl: data.payment_url,
              metadata: {
                provider: 'jb007',
                actionType: 'redirect',
                merchantPaymentId,
                paymentUrl: data.payment_url,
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
   * JB007 does not support withdrawals
   */
  async processWithdrawal(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<JB007ProviderResponse> {
    return {
      success: false,
      errorCode: 'NOT_SUPPORTED',
      errorMessage: 'JB007 does not support withdrawals',
    };
  }

  /**
   * Verify payment with JB007 server-to-server
   * POST https://secure.jb007.cloud/api/payment/verify
   * Headers: API-KEY
   * Body: { transaction_id }
   */
  async verifyPayment(
    jb007TransactionId: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: JB007VerifyResponse;
    errorMessage?: string;
  }> {
    this.logger.log(`Verifying JB007 payment: ${jb007TransactionId}`);

    try {
      const response = await firstValueFrom(
        this.httpService
          .post<JB007VerifyResponse>(
            `${this.config.baseUrl}/api/payment/verify`,
            { transaction_id: jb007TransactionId },
            { headers: this.getHeaders(), proxy: false },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(
                `JB007 Verify API error: ${error.message}`,
                error.response?.data,
              );
              throw error;
            }),
          ),
      );

      const data = response.data;

      this.logger.log(
        `JB007 verify result: status=${data.status}, amount=${data.amount}, txn=${data.transaction_id}`,
      );

      return {
        success: true,
        status: data.status,
        data,
      };
    } catch (error) {
      this.logger.error(`Failed to verify JB007 payment: ${error.message}`);
      return {
        success: false,
        errorMessage: error.message,
      };
    }
  }

  /**
   * Alias for verifyPayment — used by generic provider interface
   */
  async checkPaymentStatus(
    jb007TransactionId: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: JB007VerifyResponse;
    errorMessage?: string;
  }> {
    return this.verifyPayment(jb007TransactionId);
  }

  private handleErrorResponse(data: JB007CreatePaymentResponse): JB007ProviderResponse {
    this.logger.error(`JB007 error: ${data.message}`);

    return {
      success: false,
      errorCode: 'JB007_ERROR',
      errorMessage: data.message || 'Payment creation failed',
    };
  }

  private handleException(error: any): JB007ProviderResponse {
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

  getCircuitState(): string {
    return this.circuitBreaker.getState(this.circuitName);
  }

  resetCircuit(): void {
    this.circuitBreaker.reset(this.circuitName);
    this.logger.log('JB007 circuit breaker reset');
  }
}
