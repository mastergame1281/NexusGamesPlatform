import * as crypto from 'crypto';
import { BaseProviderAdapter, ProviderAuthConfig, VerificationContext } from './base.adapter';
import { Logger } from '@nestjs/common';

export interface CustomPaymentParams {
  merchant_id: string;
  timestamp: number;
  signature: string;
  [key: string]: any;
}

/**
 * Custom Payment Provider Adapter
 * For local payment providers using MD5/SHA signature methods
 * Similar to GSC pattern but configurable
 */
export class CustomPaymentAdapter extends BaseProviderAdapter {
  private readonly logger = new Logger(CustomPaymentAdapter.name);
  private readonly hashAlgorithm: string;
  private readonly signatureFields: string[];

  constructor(
    config: ProviderAuthConfig & {
      hashAlgorithm?: 'md5' | 'sha256' | 'sha512';
      signatureFields?: string[];
    },
  ) {
    super(config);
    this.hashAlgorithm = config.hashAlgorithm || 'md5';
    this.signatureFields = config.signatureFields || [
      'merchant_id',
      'timestamp',
      'amount',
    ];
  }

  /**
   * Verify incoming payment callback
   */
  async verifyRequest(
    headers: Record<string, string | string[] | undefined>,
    body: CustomPaymentParams,
  ): Promise<VerificationContext> {
    const { merchant_id, timestamp, signature } = body;

    // 1. Verify merchant ID
    if (merchant_id !== this.config.operatorCode) {
      this.logger.warn(`Invalid merchant ID: ${merchant_id}`);
      return {
        valid: false,
        error: 'Invalid merchant ID',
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

    // 3. Verify timestamp
    const timestampWindow = this.config.timestampWindow || 300;
    if (!this.verifyTimestamp(timestamp, timestampWindow)) {
      this.logger.warn(`Request time expired: ${timestamp}`);
      return {
        valid: false,
        error: 'Request time expired',
      };
    }

    // 4. Verify signature
    const expectedSignature = this.computeSignature(body);
    if (expectedSignature !== signature) {
      this.logger.warn('Invalid payment signature');
      return {
        valid: false,
        error: 'Invalid signature',
      };
    }

    this.logger.log(`Payment callback verified from ${clientIp}`);

    return {
      valid: true,
      providerId: 'custom-payment',
      metadata: {
        merchantId: merchant_id,
        timestamp,
        ip: clientIp,
      },
    };
  }

  /**
   * Generate signature for outgoing payment requests
   */
  generateSignature(params: Record<string, any>): string {
    return this.computeSignature(params);
  }

  /**
   * Compute signature based on configured fields and algorithm
   */
  private computeSignature(params: Record<string, any>): string {
    // Build payload from configured fields
    const values = this.signatureFields
      .map((field) => params[field])
      .filter((value) => value !== undefined);

    // Append secret key
    values.push(this.config.secretKey);

    const payload = values.join('');

    // Hash based on configured algorithm
    return crypto.createHash(this.hashAlgorithm).update(payload).digest('hex');
  }
}
