import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { PaymentProvider } from './entities/provider.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { ProviderService } from './services/provider.service';
import { PaymentMethodService } from './services/payment-method.service';
import { StripeProvider } from './integrations/stripe.provider';
import { PayPalProvider } from './integrations/paypal.provider';
import { CryptoProvider } from './integrations/crypto.provider';
import { Pay2LocalProvider } from './integrations/pay2local.provider';
import { ProvidersController, PaymentMethodsController } from './providers.controller';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentProvider, PaymentMethod]),
    HttpModule.register({
      timeout: 30000,
      maxRedirects: 5,
    }),
  ],
  controllers: [ProvidersController, PaymentMethodsController],
  providers: [
    ProviderService,
    PaymentMethodService,
    StripeProvider,
    PayPalProvider,
    CryptoProvider,
    Pay2LocalProvider,
    CircuitBreakerService,
  ],
  exports: [ProviderService, PaymentMethodService, Pay2LocalProvider],
})
export class ProvidersModule {}
