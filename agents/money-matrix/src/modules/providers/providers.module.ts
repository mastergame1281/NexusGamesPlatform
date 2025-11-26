import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentProvider } from './entities/provider.entity';
import { PaymentMethod } from './entities/payment-method.entity';
import { ProviderService } from './services/provider.service';
import { PaymentMethodService } from './services/payment-method.service';
import { StripeProvider } from './integrations/stripe.provider';
import { PayPalProvider } from './integrations/paypal.provider';
import { CryptoProvider } from './integrations/crypto.provider';
import { ProvidersController, PaymentMethodsController } from './providers.controller';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentProvider, PaymentMethod])],
  controllers: [ProvidersController, PaymentMethodsController],
  providers: [
    ProviderService,
    PaymentMethodService,
    StripeProvider,
    PayPalProvider,
    CryptoProvider,
  ],
  exports: [ProviderService, PaymentMethodService],
})
export class ProvidersModule {}
