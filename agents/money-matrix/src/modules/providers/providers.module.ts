import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { PaymentProvider } from './entities/provider.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { TenantPaymentProvider } from './entities/tenant-provider.entity';
import { ProviderService } from './services/provider.service';
import { PaymentMethodService } from './services/payment-method.service';
import { TenantProviderService } from './services/tenant-provider.service';
import { PaymentProviderFactory } from './services/payment-provider.factory';
import { StripeProvider } from './integrations/stripe.provider';
import { PayPalProvider } from './integrations/paypal.provider';
import { CryptoProvider } from './integrations/crypto.provider';
import { Pay2LocalProvider } from './integrations/pay2local.provider';
import { ProvidersController, PaymentMethodsController } from './providers.controller';
import { TenantProviderController } from './controllers/tenant-provider.controller';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import { EncryptionService } from '@common/services/encryption.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentProvider, PaymentMethod, TenantPaymentProvider]),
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
    Pay2LocalProvider,
    CircuitBreakerService,
    EncryptionService,
  ],
  exports: [ProviderService, PaymentMethodService, TenantProviderService, PaymentProviderFactory, Pay2LocalProvider],
})
export class ProvidersModule {}
