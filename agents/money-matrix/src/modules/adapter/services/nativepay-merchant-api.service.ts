import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { firstValueFrom } from 'rxjs';
import { timeout } from 'rxjs/operators';

/** Request timeout for all NativePay Merchant API calls (milliseconds) */
const REQUEST_TIMEOUT_MS = 10_000;

export interface RegisterWithdrawalParams {
  withdrawalId: string;
  withdrawalCode: string;
  userId: string;
  amount: string;
  currency: string;
  merchantReference: string;
}

export interface ApiResult<T = Record<string, any>> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * NativePayMerchantApiService is the HTTP client for the NativePay Merchant API.
 *
 * All outbound requests are signed with HMAC-SHA256 using the shared
 * NATIVEPAY_API_KEY as the signing secret. The signature is sent in the
 * x-signature header (lowercase hex).
 *
 * Methods follow a consistent { success, data?, error? } return pattern
 * so callers can handle failures without try/catch boilerplate.
 */
@Injectable()
export class NativePayMerchantApiService {
  private readonly logger = new Logger(NativePayMerchantApiService.name);

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {}

  // ---------------------------------------------------------------------------
  // Private helpers
  // ---------------------------------------------------------------------------

  private getBaseUrl(): string {
    return this.configService.get<string>('NATIVEPAY_BASE_URL', 'https://api.nativepay.com');
  }

  private getApiKey(): string {
    return this.configService.get<string>('NATIVEPAY_API_KEY', '');
  }

  private getWebhookSecret(): string {
    return this.configService.get<string>('NATIVEPAY_WEBHOOK_SECRET', '');
  }

  /**
   * Compute HMAC-SHA256 signature over the serialised request body.
   *
   * @param body - The request payload object (will be JSON-serialised)
   * @returns Lowercase hex digest
   */
  private signRequest(body: Record<string, any>): string {
    const secret = this.getApiKey();
    const payload = JSON.stringify(body);
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }

  /**
   * Build the standard request headers for all NativePay Merchant API calls.
   *
   * @param body - Request body used for signature computation
   * @returns Headers object ready for Axios
   */
  private getHeaders(body: Record<string, any>): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'x-api-key': this.getApiKey(),
      'x-signature': this.signRequest(body),
    };
  }

  // ---------------------------------------------------------------------------
  // Public API methods
  // ---------------------------------------------------------------------------

  /**
   * Register a MobCash withdrawal with NativePay.
   *
   * After the platform creates a withdrawal record, this call registers it
   * with NativePay so their agents can look up the code and dispense cash.
   *
   * POST ${baseUrl}/api/v1/merchant/withdrawals
   *
   * @param params - Withdrawal details to register
   * @returns ApiResult with NativePay's withdrawal record on success
   */
  async registerWithdrawal(params: RegisterWithdrawalParams): Promise<ApiResult> {
    const url = `${this.getBaseUrl()}/api/v1/merchant/withdrawals`;
    const body = {
      withdrawal_id: params.withdrawalId,
      withdrawal_code: params.withdrawalCode,
      user_id: params.userId,
      amount: params.amount,
      currency: params.currency,
      merchant_reference: params.merchantReference,
    };

    this.logger.log(
      `registerWithdrawal: POST ${url} withdrawalId=${params.withdrawalId} code=${params.withdrawalCode}`,
    );

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(url, body, { headers: this.getHeaders(body) })
          .pipe(timeout(REQUEST_TIMEOUT_MS)),
      );

      this.logger.log(
        `registerWithdrawal: success withdrawalId=${params.withdrawalId} status=${response.status}`,
      );

      return { success: true, data: response.data };
    } catch (err: any) {
      const message = err?.response?.data?.message ?? err?.message ?? 'Unknown error';
      this.logger.error(
        `registerWithdrawal: failed withdrawalId=${params.withdrawalId} — ${message}`,
      );
      return { success: false, error: message };
    }
  }

  /**
   * Confirm a deposit transaction with NativePay.
   *
   * Called after the platform has verified and credited the player's wallet
   * to acknowledge that the deposit has been fully processed.
   *
   * POST ${baseUrl}/api/v1/merchant/deposits/${depositId}/confirm
   *
   * @param depositId - NativePay deposit identifier to confirm
   * @returns ApiResult with confirmation details
   */
  async confirmDeposit(depositId: string): Promise<ApiResult> {
    const body = { deposit_id: depositId };
    const url = `${this.getBaseUrl()}/api/v1/merchant/deposits/${depositId}/confirm`;

    this.logger.log(`confirmDeposit: POST ${url} depositId=${depositId}`);

    try {
      const response = await firstValueFrom(
        this.httpService
          .post(url, body, { headers: this.getHeaders(body) })
          .pipe(timeout(REQUEST_TIMEOUT_MS)),
      );

      this.logger.log(`confirmDeposit: success depositId=${depositId} status=${response.status}`);

      return { success: true, data: response.data };
    } catch (err: any) {
      const message = err?.response?.data?.message ?? err?.message ?? 'Unknown error';
      this.logger.error(`confirmDeposit: failed depositId=${depositId} — ${message}`);
      return { success: false, error: message };
    }
  }

  /**
   * Retrieve the current status of a withdrawal from NativePay.
   *
   * Used to poll withdrawal progress or reconcile discrepancies between
   * the platform's local record and NativePay's state.
   *
   * GET ${baseUrl}/api/v1/merchant/withdrawals/${withdrawalId}
   *
   * @param withdrawalId - NativePay withdrawal identifier
   * @returns ApiResult with the withdrawal status object
   */
  async getWithdrawalStatus(withdrawalId: string): Promise<ApiResult> {
    const url = `${this.getBaseUrl()}/api/v1/merchant/withdrawals/${withdrawalId}`;

    this.logger.log(`getWithdrawalStatus: GET ${url} withdrawalId=${withdrawalId}`);

    // GET requests have no body; sign an empty object for header consistency
    const emptyBody: Record<string, any> = {};

    try {
      const response = await firstValueFrom(
        this.httpService
          .get(url, { headers: this.getHeaders(emptyBody) })
          .pipe(timeout(REQUEST_TIMEOUT_MS)),
      );

      this.logger.log(
        `getWithdrawalStatus: success withdrawalId=${withdrawalId} status=${response.status}`,
      );

      return { success: true, data: response.data };
    } catch (err: any) {
      const message = err?.response?.data?.message ?? err?.message ?? 'Unknown error';
      this.logger.error(
        `getWithdrawalStatus: failed withdrawalId=${withdrawalId} — ${message}`,
      );
      return { success: false, error: message };
    }
  }
}
