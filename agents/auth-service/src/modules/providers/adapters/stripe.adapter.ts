import * as crypto from 'crypto';
import { BaseProviderAdapter, ProviderAuthConfig, VerificationContext } from './base.adapter';
import { Logger } from '@nestjs/common';

/**
 * Stripe Webhook Authentication Adapter
 * Verifies Stripe webhook signatures using HMAC-SHA256
 */
export class StripeAdapter extends BaseProviderAdapter {
  private readonly logger = new Logger(StripeAdapter.name);

  constructor(config: ProviderAuthConfig) {
    super(config);
  }

  /**
   * Verify Stripe webhook signature
   * Uses Stripe's signature verification format
   */
  async verifyRequest(
    headers: Record<string, string | string[] | undefined>,
    body: any,
  ): Promise<VerificationContext> {
    const signature = headers['stripe-signature'];
    if (!signature || Array.isArray(signature)) {
      this.logger.warn('Missing Stripe signature header');
      return {
        valid: false,
        error: 'Missing signature header',
      };
    }

    // Parse Stripe signature header (format: t=timestamp,v1=signature)
    const elements = signature.split(',');
    const signatureData: Record<string, string> = {};

    for (const element of elements) {
      const [key, value] = element.split('=');
      signatureData[key] = value;
    }

    const timestamp = signatureData['t'];
    const expectedSignature = signatureData['v1'];

    if (!timestamp || !expectedSignature) {
      this.logger.warn('Invalid Stripe signature format');
      return {
        valid: false,
        error: 'Invalid signature format',
      };
    }

    // Verify timestamp (prevent replay attacks)
    const timestampNum = parseInt(timestamp, 10);
    if (!this.verifyTimestamp(timestampNum, this.config.timestampWindow || 300)) {
      this.logger.warn(`Stripe webhook timestamp expired: ${timestamp}`);
      return {
        valid: false,
        error: 'Webhook timestamp expired',
      };
    }

    // Compute expected signature
    const payload = `${timestamp}.${JSON.stringify(body)}`;
    const computedSignature = crypto
      .createHmac('sha256', this.config.secretKey)
      .update(payload, 'utf8')
      .digest('hex');

    if (computedSignature !== expectedSignature) {
      this.logger.warn('Invalid Stripe webhook signature');
      return {
        valid: false,
        error: 'Invalid signature',
      };
    }

    this.logger.log('Stripe webhook verified successfully');

    return {
      valid: true,
      providerId: 'stripe',
      metadata: {
        timestamp: timestampNum,
        eventType: body.type,
      },
    };
  }

  /**
   * Generate signature for Stripe (not typically needed for webhooks)
   */
  generateSignature(params: any): string {
    throw new Error('Stripe adapter does not generate outgoing signatures');
  }
}
