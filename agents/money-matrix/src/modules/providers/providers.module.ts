import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PaymentProvider } from './entities/provider.entity';
import { ProviderService } from './services/provider.service';
import { StripeProvider } from './integrations/stripe.provider';
import { PayPalProvider } from './integrations/paypal.provider';
import { CryptoProvider } from './integrations/crypto.provider';

@Module({
  imports: [TypeOrmModule.forFeature([PaymentProvider])],
  providers: [ProviderService, StripeProvider, PayPalProvider, CryptoProvider],
  exports: [ProviderService],
})
export class ProvidersModule {}
