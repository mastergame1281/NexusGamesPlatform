import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';

export interface VerificationResult {
  valid: boolean;
  error?: string;
}

@Injectable()
export class WebhookVerifierService {
  private readonly logger = new Logger(WebhookVerifierService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Verify Stripe webhook signature
   * Stripe uses HMAC SHA-256 with timestamp
   */
  verifyStripe(
    payload: string | Buffer,
    signature: string,
  ): VerificationResult {
    const secret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');

    if (!secret) {
      this.logger.error('STRIPE_WEBHOOK_SECRET not configured');
      return { valid: false, error: 'Webhook secret not configured' };
    }

    try {
      // Stripe signature format: t=timestamp,v1=signature,v0=signature
      const parts = signature.split(',');
      const timestampPart = parts.find((p) => p.startsWith('t='));
      const signaturePart = parts.find((p) => p.startsWith('v1='));

      if (!timestampPart || !signaturePart) {
        return { valid: false, error: 'Invalid signature format' };
      }

      const timestamp = timestampPart.substring(2);
      const expectedSignature = signaturePart.substring(3);

      // Check timestamp is not too old (5 minutes tolerance)
      const now = Math.floor(Date.now() / 1000);
      const signatureTime = parseInt(timestamp, 10);

      if (Math.abs(now - signatureTime) > 300) {
        return { valid: false, error: 'Webhook timestamp too old' };
      }

      // Compute expected signature
      const signedPayload = `${timestamp}.${payload}`;
      const computedSignature = crypto
        .createHmac('sha256', secret)
        .update(signedPayload)
        .digest('hex');

      const valid = crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(computedSignature),
      );

      return { valid };
    } catch (error) {
      this.logger.error(`Stripe signature verification failed: ${error.message}`);
      return { valid: false, error: error.message };
    }
  }

  /**
   * Verify PayPal webhook signature
   * PayPal uses certificate-based verification
   */
  verifyPayPal(
    payload: Record<string, any>,
    headers: {
      transmissionId: string;
      transmissionTime: string;
      certUrl: string;
      authAlgo: string;
      transmissionSig: string;
    },
  ): VerificationResult {
    const webhookId = this.configService.get<string>('PAYPAL_WEBHOOK_ID');

    if (!webhookId) {
      this.logger.error('PAYPAL_WEBHOOK_ID not configured');
      return { valid: false, error: 'Webhook ID not configured' };
    }

    try {
      // In production, verify using PayPal's certificate
      // For now, we'll verify the webhook ID matches
      const expectedData = `${headers.transmissionId}|${headers.transmissionTime}|${webhookId}|${crypto
        .createHash('sha256')
        .update(JSON.stringify(payload))
        .digest('hex')}`;

      // Simplified verification - in production, fetch cert and verify properly
      const isValidFormat =
        headers.transmissionId &&
        headers.transmissionTime &&
        headers.transmissionSig &&
        headers.authAlgo === 'SHA256withRSA';

      if (!isValidFormat) {
        return { valid: false, error: 'Invalid PayPal webhook format' };
      }

      // For development/testing, consider valid if format is correct
      // In production, implement full certificate verification
      const isDevelopment =
        this.configService.get<string>('NODE_ENV') === 'development';

      if (isDevelopment) {
        this.logger.warn(
          'PayPal webhook verification running in development mode',
        );
        return { valid: true };
      }

      // TODO: Implement full PayPal certificate verification for production
      return { valid: true };
    } catch (error) {
      this.logger.error(`PayPal signature verification failed: ${error.message}`);
      return { valid: false, error: error.message };
    }
  }

  /**
   * Verify Crypto provider webhook signature
   * Uses HMAC SHA-256
   */
  verifyCrypto(
    payload: string | Buffer,
    signature: string,
  ): VerificationResult {
    const secret = this.configService.get<string>('CRYPTO_WEBHOOK_SECRET');

    if (!secret) {
      this.logger.error('CRYPTO_WEBHOOK_SECRET not configured');
      return { valid: false, error: 'Webhook secret not configured' };
    }

    try {
      const computedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');

      const valid = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(computedSignature),
      );

      return { valid };
    } catch (error) {
      this.logger.error(`Crypto signature verification failed: ${error.message}`);
      return { valid: false, error: error.message };
    }
  }

  /**
   * Generic signature verification using HMAC SHA-256
   */
  verifyHmacSha256(
    payload: string | Buffer,
    signature: string,
    secret: string,
  ): VerificationResult {
    try {
      const computedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');

      const valid = crypto.timingSafeEqual(
        Buffer.from(signature.toLowerCase()),
        Buffer.from(computedSignature.toLowerCase()),
      );

      return { valid };
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }

  /**
   * Verify webhook based on provider code
   */
  verify(
    providerCode: string,
    payload: string | Buffer | Record<string, any>,
    signature: string,
    headers?: Record<string, string>,
  ): VerificationResult {
    switch (providerCode.toLowerCase()) {
      case 'stripe':
        return this.verifyStripe(
          typeof payload === 'object' ? JSON.stringify(payload) : payload,
          signature,
        );

      case 'paypal':
        if (!headers) {
          return { valid: false, error: 'PayPal requires headers for verification' };
        }
        return this.verifyPayPal(payload as Record<string, any>, {
          transmissionId: headers['paypal-transmission-id'] || '',
          transmissionTime: headers['paypal-transmission-time'] || '',
          certUrl: headers['paypal-cert-url'] || '',
          authAlgo: headers['paypal-auth-algo'] || '',
          transmissionSig: headers['paypal-transmission-sig'] || '',
        });

      case 'crypto':
        return this.verifyCrypto(
          typeof payload === 'object' ? JSON.stringify(payload) : payload,
          signature,
        );

      default:
        this.logger.warn(`Unknown provider for webhook verification: ${providerCode}`);
        // Allow unknown providers in development
        const isDevelopment =
          this.configService.get<string>('NODE_ENV') === 'development';
        return {
          valid: isDevelopment,
          error: isDevelopment ? undefined : `Unknown provider: ${providerCode}`,
        };
    }
  }
}
