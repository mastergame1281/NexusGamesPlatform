import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BaseProviderAdapter, ProviderAuthConfig } from './adapters/base.adapter';
import { GscAdapter } from './adapters/gsc.adapter';
import { StripeAdapter } from './adapters/stripe.adapter';
import { CustomPaymentAdapter } from './adapters/custom-payment.adapter';

export type ProviderType = 'gsc' | 'stripe' | 'custom-payment';

/**
 * Provider Registry
 * Manages and provides access to provider authentication adapters
 */
@Injectable()
export class ProviderRegistry {
  private readonly logger = new Logger(ProviderRegistry.name);
  private readonly adapters = new Map<string, BaseProviderAdapter>();

  constructor(private readonly configService: ConfigService) {
    this.initializeAdapters();
  }

  /**
   * Initialize all configured provider adapters
   */
  private initializeAdapters(): void {
    // GSC Adapter
    const gscOperatorCode = this.configService.get<string>('GSC_OPERATOR_CODE');
    const gscSecretKey = this.configService.get<string>('GSC_SECRET_KEY');

    if (gscOperatorCode && gscSecretKey) {
      const gscConfig: ProviderAuthConfig = {
        secretKey: gscSecretKey,
        operatorCode: gscOperatorCode,
        ipWhitelist: this.configService
          .get<string>('GSC_IP_WHITELIST', '')
          .split(',')
          .filter((ip) => ip.trim()),
        timestampWindow: this.configService.get<number>('GSC_TIMESTAMP_WINDOW', 300),
      };

      this.adapters.set('gsc', new GscAdapter(gscConfig));
      this.logger.log('GSC adapter initialized');
    }

    // Stripe Adapter
    const stripeSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');

    if (stripeSecret) {
      const stripeConfig: ProviderAuthConfig = {
        secretKey: stripeSecret,
        timestampWindow: 300, // 5 minutes
      };

      this.adapters.set('stripe', new StripeAdapter(stripeConfig));
      this.logger.log('Stripe adapter initialized');
    }

    // Custom Payment Adapter
    const customPaymentSecret = this.configService.get<string>('CUSTOM_PAYMENT_SECRET_KEY');

    if (customPaymentSecret) {
      const customPaymentConfig: ProviderAuthConfig = {
        secretKey: customPaymentSecret,
        operatorCode: this.configService.get<string>('CUSTOM_PAYMENT_MERCHANT_ID'),
        ipWhitelist: this.configService
          .get<string>('CUSTOM_PAYMENT_IP_WHITELIST', '')
          .split(',')
          .filter((ip) => ip.trim()),
        timestampWindow: 300,
        hashAlgorithm: this.configService.get<'md5' | 'sha256' | 'sha512'>(
          'CUSTOM_PAYMENT_HASH_ALGORITHM',
          'md5',
        ),
        signatureFields: this.configService
          .get<string>('CUSTOM_PAYMENT_SIGNATURE_FIELDS', 'merchant_id,timestamp,amount')
          .split(','),
      };

      this.adapters.set('custom-payment', new CustomPaymentAdapter(customPaymentConfig));
      this.logger.log('Custom payment adapter initialized');
    }

    this.logger.log(`Initialized ${this.adapters.size} provider adapter(s)`);
  }

  /**
   * Get provider adapter by type
   */
  getAdapter(providerType: string): BaseProviderAdapter | undefined {
    return this.adapters.get(providerType);
  }

  /**
   * Check if provider is registered
   */
  hasProvider(providerType: string): boolean {
    return this.adapters.has(providerType);
  }

  /**
   * Get all registered provider types
   */
  getRegisteredProviders(): string[] {
    return Array.from(this.adapters.keys());
  }
}
