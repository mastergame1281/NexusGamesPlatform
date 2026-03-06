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
    return this.config.baseUrl;
  }

  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'apikey': this.config.apiKey,
    };
  }

  private getMerchantId(): string {
    return this.config.merchantId;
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
      amount: parseFloat(transaction.amount),
      currency: transaction.currency || 'BDT',
      merchant_id: this.getMerchantId(),
      return_url: this.config.returnUrl,
      custom_user_id: transaction.userId,
      custom_transaction_id: customTransactionId,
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
      merchant_id: this.getMerchantId(),
      payment_system: paymentDetails.paymentSystem,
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
                merchant_id: this.getMerchantId(),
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

  private handleErrorResponse(data: any): NativePayProviderResponse {
    const errorCode = data.code?.toString() || 'UNKNOWN_ERROR';
    const errorMessage = data.message || 'Unknown error occurred';

    this.logger.error(`NativePay error: ${errorCode} - ${errorMessage}`);

    return {
      success: false,
      errorCode,
      errorMessage,
    };
  }

  private handleException(error: any): NativePayProviderResponse {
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
    if (!payload) return false;

    const hasRequiredFields =
      payload.order_id || payload.custom_transaction_id || payload.status;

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
    this.logger.log('NativePay circuit breaker reset');
  }
}
