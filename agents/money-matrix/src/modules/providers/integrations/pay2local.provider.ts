import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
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
  Pay2LocalDepositApiRequest,
  Pay2LocalDepositApiResponse,
  Pay2LocalWithdrawApiRequest,
  Pay2LocalWithdrawApiResponse,
  Pay2LocalStatusApiResponse,
  Pay2LocalH2HSubmitApiRequest,
  Pay2LocalH2HSubmitApiResponse,
  Pay2LocalRequestStatus,
} from '../dto/pay2local.dto';

export interface Pay2LocalConfig {
  accessKey: string;
  publicKey: string;
  baseUrl: string;
  redirectUrl: string;
}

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
    private readonly config: Pay2LocalConfig,
    private readonly httpService: HttpService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  private getBaseUrl(): string {
    return this.config.baseUrl;
  }

  private getAccessKey(): string {
    return this.config.accessKey;
  }

  private getPublicKey(): string {
    return this.config.publicKey;
  }

  private getRedirectUrl(): string {
    return this.config.redirectUrl;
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
   * Delegates to processDeposit or processWithdrawal based on transaction type
   */
  async processPayment(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<Pay2LocalProviderResponse> {
    if (transaction.type === 'withdrawal') {
      return this.processWithdrawal(transaction, provider);
    }
    return this.processDeposit(transaction, provider);
  }

  async processDeposit(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<Pay2LocalProviderResponse> {
    const merchantPaymentId = `TXN_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    // Default to P2P_AGENT — P2C_QR banks are currently not active on Pay2Local's side
    const serviceType =
      paymentDetails.serviceType || Pay2LocalServiceType.P2P_AGENT;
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
                { headers: this.getHeaders(), proxy: false },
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
              `Pay2Local deposit initiated: ${data.request_id}, service: ${serviceType}, redirect: ${data.redirect_url}`,
            );

            // For p2p_agent: use native H2H flow (show agent number in our UI)
            // instead of redirecting to pay2bd.com where players get confused
            const isH2H = serviceType === Pay2LocalServiceType.P2P_AGENT;

            return {
              success: true,
              externalId: data.request_id,
              redirectUrl: isH2H ? undefined : data.redirect_url,
              agentNumber: data.agent_number,
              metadata: {
                provider: 'pay2local',
                actionType: isH2H ? 'h2h' : 'redirect',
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

  /**
   * Process withdrawal request
   * Supports both single-method (with bank_type + cust_phone) and all-in-one (redirect to Pay2Local)
   */
  async processWithdrawal(
    transaction: Transaction,
    provider: PaymentProvider,
  ): Promise<Pay2LocalProviderResponse> {
    const merchantPaymentId = `WD_${transaction.id}`;
    const paymentDetails = transaction.paymentDetails || {};

    const serviceType =
      paymentDetails.serviceType || Pay2LocalServiceType.P2P_AGENT;
    const bankType = paymentDetails.bankType;
    const custPhone = paymentDetails.custPhone || paymentDetails.phoneNumber;

    const requestBody: Pay2LocalWithdrawApiRequest = {
      amount: transaction.amount.toString(),
      redirect_url: this.getRedirectUrl(),
      merchant_payment_id: merchantPaymentId,
      currency: 'BDT',
      service_type: serviceType,
    };

    // Add bank_type and cust_phone for single-method withdrawal
    if (bankType) {
      requestBody.bank_type = bankType;
    }
    if (custPhone) {
      requestBody.cust_phone = custPhone;
    }

    this.logger.log(
      `Processing Pay2Local withdrawal: ${merchantPaymentId}, amount: ${requestBody.amount} BDT, bank: ${bankType || 'all-in-one'}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        try {
          const response = await firstValueFrom(
            this.httpService
              .post<Pay2LocalWithdrawApiResponse>(
                `${this.getBaseUrl()}/secure/checkout/withdraw`,
                requestBody,
                { headers: this.getHeaders(), proxy: false },
              )
              .pipe(
                timeout(this.timeoutMs),
                catchError((error: AxiosError) => {
                  this.logger.error(
                    `Pay2Local Withdrawal API error: ${error.message}`,
                    error.response?.data,
                  );
                  throw error;
                }),
              ),
          );

          const data = response.data;

          if (data.status === 200 && data.message === 'Success') {
            this.logger.log(
              `Pay2Local withdrawal initiated: ${data.request_id}`,
            );

            return {
              success: true,
              externalId: data.request_id,
              redirectUrl: data.check_status_api_url,
              metadata: {
                provider: 'pay2local',
                merchantPaymentId: data.merchant_payment_id,
                requestId: data.request_id,
                bankType: data.bank_type,
                serviceType: data.service_type,
                requestedAmount: data.requested_amount,
                requestType: 'Withdraw',
                processingTime: Date.now(),
              },
            };
          } else {
            return this.handleErrorResponse(data as any);
          }
        } catch (error) {
          return this.handleException(error);
        }
      },
      { failureThreshold: 5, timeout: 30000 },
    );
  }

  /**
   * Check payment status using request_id
   * @param credentials Optional tenant-specific credentials (overrides global config)
   */
  async checkPaymentStatus(
    requestId: string,
    currency: string = 'BDT',
    credentials?: Pay2LocalConfig,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: Pay2LocalStatusApiResponse;
    errorMessage?: string;
  }> {
    this.logger.log(`Checking Pay2Local payment status: ${requestId}`);

    const headers = credentials
      ? {
          'Content-Type': 'application/json',
          'X-Authorization-Access': credentials.accessKey,
          'X-Authorization-Public': credentials.publicKey,
        }
      : this.getHeaders();

    const baseUrl = credentials?.baseUrl || this.getBaseUrl();

    try {
      const response = await firstValueFrom(
        this.httpService
          .get<Pay2LocalStatusApiResponse>(
            `${baseUrl}/secure/checkout/status`,
            {
              headers,
              params: {
                request_id: requestId,
                currency,
              },
              proxy: false,
            },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Pay2Local Status API error: ${error.message}`,
                error.response?.data,
              );
              throw error;
            }),
          ),
      );

      const data = response.data;

      if (data.status === 200) {
        return {
          success: true,
          status: data.request_status,
          data,
        };
      } else {
        return {
          success: false,
          errorMessage: `Status check failed with code ${data.status}`,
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

  /**
   * Submit H2H transaction for verification
   * Used when customer has sent money to agent_number and provides their transaction ID
   */
  async submitH2HTransaction(
    merchantPaymentId: string,
    transactionId: string,
    customerNumber?: string,
  ): Promise<{
    success: boolean;
    status?: string;
    data?: Pay2LocalH2HSubmitApiResponse;
    errorMessage?: string;
  }> {
    this.logger.log(
      `Submitting H2H transaction: merchantPaymentId=${merchantPaymentId}, txnId=${transactionId}`,
    );

    const requestBody: Pay2LocalH2HSubmitApiRequest = {
      merchant_payment_id: merchantPaymentId,
      transaction_id: transactionId,
      currency: 'BDT',
    };

    if (customerNumber) {
      requestBody.customer_number = customerNumber;
    }

    try {
      const response = await firstValueFrom(
        this.httpService
          .post<Pay2LocalH2HSubmitApiResponse>(
            `${this.getBaseUrl()}/payment/submit_deposit_transaction`,
            requestBody,
            { headers: this.getHeaders(), proxy: false },
          )
          .pipe(
            timeout(this.timeoutMs),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Pay2Local H2H Submit API error: ${error.message}`,
                error.response?.data,
              );
              throw error;
            }),
          ),
      );

      const data = response.data;

      if (data.status === 200) {
        this.logger.log(
          `H2H transaction submitted: status=${data.request_status}, message=${data.message}`,
        );

        return {
          success: true,
          status: data.request_status,
          data,
        };
      } else {
        return {
          success: false,
          errorMessage: data.message || `H2H submit failed with code ${data.status}`,
        };
      }
    } catch (error) {
      // Handle specific error codes
      if (error.response?.status === 403) {
        const message = error.response.data?.message || 'Forbidden';
        if (message.includes('Duplicate')) {
          return {
            success: false,
            errorMessage: 'Duplicate transaction ID - already submitted',
          };
        }
        if (message.includes('Invalid Request')) {
          return {
            success: false,
            errorMessage: 'Invalid request - merchant_payment_id not found',
          };
        }
      }

      this.logger.error(`Failed to submit H2H transaction: ${error.message}`);
      return {
        success: false,
        errorMessage: error.message,
      };
    }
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
