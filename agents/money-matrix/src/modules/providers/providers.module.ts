import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule, HttpService } from '@nestjs/axios';
import { PaymentProvider } from './entities/provider.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { TenantPaymentProvider } from './entities/tenant-provider.entity';
import { APayProjectMapping } from './entities/apay-project-mapping.entity';
import { ProviderService } from './services/provider.service';
import { PaymentMethodService } from './services/payment-method.service';
import { TenantProviderService } from './services/tenant-provider.service';
import { PaymentProviderFactory } from './services/payment-provider.factory';
import { StripeProvider } from './integrations/stripe.provider';
import { PayPalProvider } from './integrations/paypal.provider';
import { CryptoProvider } from './integrations/crypto.provider';
import { Pay2LocalProvider } from './integrations/pay2local.provider';
import { APayProvider } from './integrations/apay.provider';
import { JB007Provider } from './integrations/jb007.provider';
import { NativePayProvider } from './integrations/nativepay.provider';
import { ProvidersController, PaymentMethodsController } from './providers.controller';
import { TenantProviderController } from './controllers/tenant-provider.controller';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import { EncryptionService } from '@common/services/encryption.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentProvider, PaymentMethod, TenantPaymentProvider, APayProjectMapping]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  controllers: [ProvidersController, PaymentMethodsController, TenantProviderController],
  providers: [
    ProviderService,
    PaymentMethodService,
    TenantProviderService,
    PaymentProviderFactory,
    StripeProvider,
    PayPalProvider,
    CryptoProvider,
    // Pay2LocalProvider requires config - use factory with placeholder config
    // Actual tenant-specific instances are created via PaymentProviderFactory
    {
      provide: Pay2LocalProvider,
      useFactory: (httpService: HttpService, circuitBreaker: CircuitBreakerService) => {
        // Placeholder config - real config comes from tenant-specific factory
        const placeholderConfig = {
          accessKey: '',
          publicKey: '',
          baseUrl: process.env.PAY2LOCAL_BASE_URL || 'https://api.pay2local.site',
          redirectUrl: process.env.PAY2LOCAL_REDIRECT_URL || '',
        };
        return new Pay2LocalProvider(placeholderConfig, httpService, circuitBreaker);
      },
      inject: [HttpService, CircuitBreakerService],
    },
    // APayProvider requires config - use factory with placeholder config
    // Actual tenant-specific instances are created via PaymentProviderFactory
    {
      provide: APayProvider,
      useFactory: (httpService: HttpService, circuitBreaker: CircuitBreakerService) => {
        const placeholderConfig = {
          apiKey: '',
          projectId: '',
          baseUrl: process.env.APAY_BASE_URL || 'https://api.a-pay.one',
          returnUrl: process.env.APAY_RETURN_URL || '',
          webhookSecret: process.env.APAY_WEBHOOK_SECRET,
        };
        return new APayProvider(placeholderConfig, httpService, circuitBreaker);
      },
      inject: [HttpService, CircuitBreakerService],
    },
    // JB007Provider requires config - use factory with placeholder config
    // Actual tenant-specific instances are created via PaymentProviderFactory
    {
      provide: JB007Provider,
      useFactory: (httpService: HttpService, circuitBreaker: CircuitBreakerService) => {
        const placeholderConfig = {
          apiKey: '',
          baseUrl: process.env.JB007_BASE_URL || 'https://secure.jb007.cloud',
          successUrl: process.env.JB007_SUCCESS_URL || '',
          cancelUrl: process.env.JB007_CANCEL_URL || '',
        };
        return new JB007Provider(placeholderConfig, httpService, circuitBreaker);
      },
      inject: [HttpService, CircuitBreakerService],
    },
    // NativePayProvider requires config - use factory with placeholder config
    // Actual tenant-specific instances are created via PaymentProviderFactory
    {
      provide: NativePayProvider,
      useFactory: (httpService: HttpService, circuitBreaker: CircuitBreakerService) => {
        const placeholderConfig = {
          apiKey: '',
          merchantId: '',
          baseUrl: process.env.NATIVEPAY_BASE_URL || 'https://api.nativepay.com',
          returnUrl: process.env.NATIVEPAY_RETURN_URL || '',
          webhookSecret: process.env.NATIVEPAY_WEBHOOK_SECRET,
        };
        return new NativePayProvider(placeholderConfig, httpService, circuitBreaker);
      },
      inject: [HttpService, CircuitBreakerService],
    },
    CircuitBreakerService,
    EncryptionService,
  ],
  exports: [ProviderService, PaymentMethodService, TenantProviderService, PaymentProviderFactory, Pay2LocalProvider, APayProvider, JB007Provider, NativePayProvider],
})
export class ProvidersModule {}
