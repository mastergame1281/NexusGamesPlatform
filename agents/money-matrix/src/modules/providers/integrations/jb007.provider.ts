import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, catchError, timeout } from 'rxjs';
import { AxiosError } from 'axios';
import * as https from 'https';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import {
  JB007Config,
  JB007CreatePaymentRequest,
  JB007CreatePaymentResponse,
  JB007VerifyResponse,
  JB007WithdrawalRequest,
  JB007WithdrawalResponse,
} from '../dto/jb007.dto';

export interface JB007ProviderResponse {
  success: boolean;
  externalId?: string;
  redirectUrl?: string;
  metadata?: Record<string, any>;
  errorCode?: string;
  errorMessage?: string;
}

// JB007's SSL cert for secure.jb007.cloud doesn't include the subdomain
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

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

  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<JB007ProviderResponse> {
    if (transaction.type === 'withdrawal') {
      return this.processWithdrawal(transaction);
    }
    return this.processDeposit(transaction, provider);
  }

  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<JB007ProviderResponse> {
    const merchantPaymentId = `TXN_${transaction.id}`;

    const successUrl = `${this.config.successUrl}?txn=${transaction.id}`;
    const cancelUrl = `${this.config.cancelUrl}?txn=${transaction.id}`;

    const requestBody: JB007CreatePaymentRequest = {
      amount: String(parseFloat(transaction.amount)),
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: {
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
                { headers: this.getHeaders(), httpsAgent, proxy: false },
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

          this.logger.log(
            `JB007Cloud create response: status=${data.status} (${typeof data.status}), payment_url=${data.payment_url}, message=${data.message}, raw=${JSON.stringify(data)}`,
          );

          if (Number(data.status) === 1 && data.payment_url) {
            this.logger.log(
              `JB007Cloud deposit initiated: redirect to ${data.payment_url}`,
            );

            return {
              success: true,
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

  async processWithdrawal(
    transaction: Transaction,
  ): Promise<JB007ProviderResponse> {
    const userMobile = transaction.paymentDetails?.userMobile || transaction.paymentDetails?.phone || transaction.paymentDetails?.custPhone;
    const walletName = transaction.paymentDetails?.walletName || transaction.paymentDetails?.bankType || 'bkash';

    if (!userMobile) {
      return {
        success: false,
        errorCode: 'MISSING_MOBILE',
        errorMessage: 'User mobile number is required for JB007Cloud withdrawal',
      };
    }

    const withdrawalId = `WD_${transaction.id}`;

    const formData = new URLSearchParams({
      amount: String(parseFloat(transaction.amount)),
      transaction_id: withdrawalId,
      user_id: transaction.userId,
      user_mobile: userMobile,
      wallet_name: walletName,
      domain_name: this.config.successUrl,
    });

    this.logger.log(
      `Processing JB007Cloud withdrawal: ${withdrawalId}, amount: ${transaction.amount}, wallet: ${walletName}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<JB007WithdrawalResponse>(
                `${this.config.baseUrl}/api/withdrawal`,
                formData.toString(),
                {
                  headers: {
                    'API-KEY': this.config.apiKey,
                    'Content-Type': 'application/x-www-form-urlencoded',
                  },
                  httpsAgent,
                  proxy: false,
                },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `JB007Cloud withdrawal API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.callback_url) {
            this.logger.log(
              `JB007Cloud withdrawal initiated: ${withdrawalId}, callback: ${data.callback_url}`,
            );

            return {
              success: true,
              externalId: withdrawalId,
              metadata: {
                provider: 'jb007',
                actionType: 'withdrawal_pending',
                withdrawalId,
                callbackUrl: data.callback_url,
                walletName,
                userMobile,
                processingTime: Date.now(),
              },
            };
          } else {
            this.logger.error(`JB007Cloud withdrawal error: ${data.message}`);
            return {
              success: false,
              errorCode: 'JB007_WITHDRAWAL_ERROR',
              errorMessage: data.message || 'Withdrawal request failed',
            };
          }
        } catch (error) {
          return this.handleException(error);
        }
      },
      { failureThreshold: 5, timeout: 30000 },
    );
  }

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
            { headers: this.getHeaders(), httpsAgent, proxy: false },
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
    this.logger.error(`JB007Cloud error: status=${data.status}, message=${data.message}, raw=${JSON.stringify(data)}`);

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
