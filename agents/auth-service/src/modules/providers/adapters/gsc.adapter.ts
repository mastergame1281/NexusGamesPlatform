import * as crypto from 'crypto';
import { BaseProviderAdapter, ProviderAuthConfig, VerificationContext } from './base.adapter';
import { Logger } from '@nestjs/common';

export interface GscCallbackParams {
  operator_code: string;
  request_time: number;
  action: string;
  sign: string;
  [key: string]: any;
}

/**
 * GSC (Game Service Controller) Authentication Adapter
 * Handles MD5 signature verification for GSC callbacks
 *
 * Signature format for INCOMING callbacks:
 * md5(operator_code + request_time + action + secret_key)
 *
 * Security layers:
 * 1. Operator code validation
 * 2. Timestamp window check (±5 minutes)
 * 3. IP whitelist verification
 * 4. MD5 signature verification
 */
export class GscAdapter extends BaseProviderAdapter {
  private readonly logger = new Logger(GscAdapter.name);

  constructor(config: ProviderAuthConfig) {
    super(config);
  }

  /**
   * Verify incoming GSC callback request
   */
  async verifyRequest(
    headers: Record<string, string | string[] | undefined>,
    body: GscCallbackParams,
  ): Promise<VerificationContext> {
    const { operator_code, request_time, action, sign } = body;

    // 1. Validate operator code
    if (operator_code !== this.config.operatorCode) {
      this.logger.warn(`Invalid operator code: ${operator_code}`);
      return {
        valid: false,
        error: 'Invalid operator code',
      };
    }

    // 2. Verify IP whitelist
    const clientIp = this.extractClientIp(headers);
    if (!this.verifyIpWhitelist(clientIp)) {
      this.logger.warn(`IP not whitelisted: ${clientIp}`);
      return {
        valid: false,
        error: 'IP not whitelisted',
      };
    }

    // 3. Verify timestamp window
    const timestampWindow = this.config.timestampWindow || 300; // 5 minutes
    if (!this.verifyTimestamp(request_time, timestampWindow)) {
      this.logger.warn(`Request time expired: ${request_time}`);
      return {
        valid: false,
        error: 'Request time expired',
      };
    }

    // 4. Verify signature
    const expectedSignature = this.generateCallbackSignature(
      operator_code,
      request_time,
      action,
    );

    if (expectedSignature !== sign) {
      this.logger.warn(`Invalid signature for action: ${action}`);
      return {
        valid: false,
        error: 'Invalid signature',
      };
    }

    this.logger.log(`GSC callback verified: ${action} from ${clientIp}`);

    return {
      valid: true,
      providerId: 'gsc',
      metadata: {
        operatorCode: operator_code,
        action,
        timestamp: request_time,
        ip: clientIp,
      },
    };
  }

  /**
   * Generate signature for outgoing requests to GSC
   * Format: md5(request_time + secret_key + action + operator_code)
   */
  generateSignature(params: {
    operatorCode: string;
    action: string;
    requestTime: number;
  }): string {
    const { operatorCode, action, requestTime } = params;
    const payload = `${requestTime}${this.config.secretKey}${action}${operatorCode}`;
    return crypto.createHash('md5').update(payload).digest('hex');
  }

  /**
   * Generate callback signature for verification
   * Format: md5(operator_code + request_time + action + secret_key)
   */
  private generateCallbackSignature(
    operatorCode: string,
    requestTime: number,
    action: string,
  ): string {
    const payload = `${operatorCode}${requestTime}${action}${this.config.secretKey}`;
    return crypto.createHash('md5').update(payload).digest('hex');
  }

  /**
   * Get current timestamp in seconds
   */
  static getCurrentTimestamp(): number {
    return Math.floor(Date.now() / 1000);
  }
}
