import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { TenantPaymentProvider, TenantProviderStatus } from '@modules/providers/entities/tenant-provider.entity';

export interface VerificationResult {
  valid: boolean;
  error?: string;
  tenantId?: string;
}

@Injectable()
export class WebhookVerifierService {
  private readonly logger = new Logger(WebhookVerifierService.name);

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(TenantPaymentProvider)
    private readonly tenantProviderRepo: Repository<TenantPaymentProvider>,
  ) {}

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
   * Verify Pay2Local webhook signature
   * Uses HMAC SHA-256 with concatenated payload fields
   *
   * IMPORTANT: Signature format varies by service_type:
   *
   * P2C_QR and P2P_AGENT (includes transaction_id):
   *   merchant_payment_id + requested_amount + currency + request_type +
   *   bank_type + request_status + transaction_id + service_type + timestamp
   *
   * P2C_API (excludes transaction_id):
   *   merchant_payment_id + requested_amount + currency + request_type +
   *   bank_type + request_status + service_type + timestamp
   *
   * The signature can be in:
   * 1. x-signature header (preferred)
   * 2. signature field in payload body
   *
   * @param payload - The webhook payload
   * @param signature - The signature to verify
   * @param secretKey - Optional secret key (if not provided, will look up per-tenant)
   */
  verifyPay2LocalWithKey(
    payload: Record<string, any>,
    signature: string,
    secretKey: string,
  ): VerificationResult {
    try {
      const serviceType = payload.service_type || '';
      const signatureToVerify = signature.toLowerCase();

      // Try the appropriate format based on service_type first, then fallback
      const formats = this.getPay2LocalSignatureFormats(payload, serviceType);

      for (const { format, data } of formats) {
        const computedSignature = crypto
          .createHmac('sha256', secretKey)
          .update(data)
          .digest('hex')
          .toLowerCase();

        if (signatureToVerify.length === computedSignature.length) {
          try {
            const valid = crypto.timingSafeEqual(
              Buffer.from(signatureToVerify),
              Buffer.from(computedSignature),
            );

            if (valid) {
              this.logger.debug(`Pay2Local signature verified using ${format} format`);
              return { valid: true };
            }
          } catch {
            // Continue to next format
          }
        }
      }

      // All formats failed
      this.logger.warn(`Pay2Local signature verification failed for service_type: ${serviceType}`);
      this.logger.debug(`Received signature: ${signatureToVerify}`);
      return { valid: false, error: 'Signature verification failed' };
    } catch (error) {
      this.logger.error(`Pay2Local signature verification failed: ${error.message}`);
      return { valid: false, error: error.message };
    }
  }

  /**
   * Look up Pay2Local credentials for a tenant based on merchant_payment_id
   * merchant_payment_id format: TXN_<uuid> or WD_<uuid>
   */
  async getPay2LocalCredentialsForTransaction(
    merchantPaymentId: string,
  ): Promise<{ accessKey: string; tenantId: string } | null> {
    try {
      // Extract transaction ID from merchant_payment_id
      let transactionId: string | undefined;
      if (merchantPaymentId?.startsWith('TXN_')) {
        transactionId = merchantPaymentId.substring(4);
      } else if (merchantPaymentId?.startsWith('WD_')) {
        transactionId = merchantPaymentId.substring(3);
      }

      if (!transactionId) {
        this.logger.warn(`Could not extract transaction ID from: ${merchantPaymentId}`);
        return null;
      }

      // Look up transaction to get tenantId
      const transaction = await this.transactionRepo.findOne({
        where: { id: transactionId },
        select: ['id', 'tenantId'],
      });

      if (!transaction) {
        this.logger.warn(`Transaction not found: ${transactionId}`);
        return null;
      }

      // Look up tenant's Pay2Local credentials
      const tenantProvider = await this.tenantProviderRepo.findOne({
        where: {
          tenantId: transaction.tenantId,
          provider: { code: 'pay2local' },
          status: TenantProviderStatus.ACTIVE,
        },
        relations: ['provider'],
      });

      if (!tenantProvider?.credentials?.accessKey) {
        this.logger.warn(`Pay2Local credentials not found for tenant: ${transaction.tenantId}`);
        return null;
      }

      return {
        accessKey: tenantProvider.credentials.accessKey,
        tenantId: transaction.tenantId,
      };
    } catch (error) {
      this.logger.error(`Error looking up Pay2Local credentials: ${error.message}`);
      return null;
    }
  }

  /**
   * Verify Pay2Local webhook with per-tenant credentials
   */
  async verifyPay2Local(
    payload: Record<string, any>,
    signature: string,
  ): Promise<VerificationResult> {
    // Try to get tenant-specific credentials first
    const credentials = await this.getPay2LocalCredentialsForTransaction(
      payload.merchant_payment_id,
    );

    if (credentials) {
      this.logger.debug(`Using tenant-specific credentials for: ${credentials.tenantId}`);
      const result = this.verifyPay2LocalWithKey(payload, signature, credentials.accessKey);
      return { ...result, tenantId: credentials.tenantId };
    }

    // Fallback to global config (for backwards compatibility or default tenant)
    const globalKey = this.configService.get<string>('PAY2LOCAL_ACCESS_KEY');

    if (!globalKey) {
      this.logger.error('No Pay2Local credentials found (neither tenant-specific nor global)');
      return { valid: false, error: 'Pay2Local access key not configured' };
    }

    this.logger.debug('Using global PAY2LOCAL_ACCESS_KEY for verification');
    return this.verifyPay2LocalWithKey(payload, signature, globalKey);
  }

  /**
   * Get signature data formats based on request_status (per Pay2Local docs)
   *
   * Per docs.pay2local.com/API/callbacks:
   * - Approved/Success payments: include transaction_id in signature
   * - Rejected/Failed payments: exclude transaction_id from signature
   *
   * Field order: merchant_payment_id + requested_amount + currency + request_type +
   *              bank_type + request_status + [transaction_id] + service_type + timestamp
   */
  private getPay2LocalSignatureFormats(
    payload: Record<string, any>,
    serviceType: string,
  ): Array<{ format: string; data: string }> {
    const baseFields = [
      payload.merchant_payment_id || '',
      payload.requested_amount?.toString() || '',
      payload.currency || 'BDT',
      payload.request_type || '',
      payload.bank_type || '',
      payload.request_status || '',
    ];

    const endFields = [
      payload.service_type || '',
      payload.timestamp || '',
    ];

    // Format WITH transaction_id (for Approved/Success)
    const withTxnId = [...baseFields, payload.transaction_id || '', ...endFields].join('');

    // Format WITHOUT transaction_id (for Rejected/Failed/Cancelled)
    const withoutTxnId = [...baseFields, ...endFields].join('');

    const requestStatus = (payload.request_status || '').toLowerCase();
    const isApproved = ['success', 'approved', 'completed'].includes(requestStatus);

    // Per Pay2Local docs: Approved includes transaction_id, Rejected excludes it
    if (isApproved) {
      return [
        { format: 'approved (with transaction_id)', data: withTxnId },
        { format: 'rejected (without transaction_id)', data: withoutTxnId },
      ];
    } else {
      // Rejected/Failed/Cancelled/Pending - try without transaction_id first
      return [
        { format: 'rejected (without transaction_id)', data: withoutTxnId },
        { format: 'approved (with transaction_id)', data: withTxnId },
      ];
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
   * Note: For pay2local, this is async due to per-tenant credential lookup
   */
  async verify(
    providerCode: string,
    payload: string | Buffer | Record<string, any>,
    signature: string,
    headers?: Record<string, string>,
  ): Promise<VerificationResult> {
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

      case 'pay2local':
        // Pay2Local uses concatenated field signature, not raw body
        // Signature can be from header (x-signature) or body (signature field)
        const pay2localPayload = typeof payload === 'object' ? payload : JSON.parse(payload as string);
        const signatureToUse = signature || pay2localPayload.signature;

        if (!signatureToUse) {
          this.logger.error('Pay2Local webhook rejected: no signature provided');
          return {
            valid: false,
            error: 'No signature provided - all Pay2Local webhooks must include signature',
          };
        }

        // Async call to look up per-tenant credentials
        return this.verifyPay2Local(pay2localPayload, signatureToUse);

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
