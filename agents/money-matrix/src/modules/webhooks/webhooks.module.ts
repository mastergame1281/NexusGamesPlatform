import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksController } from './webhooks.controller';
import { WebhookVerifierService } from './services/webhook-verifier.service';
import { WebhookProcessorService } from './services/webhook-processor.service';
import { WebhookHelperService } from './services/webhook-helper.service';
import { StripeWebhookHandler } from './services/handlers/stripe-webhook.handler';
import { PayPalWebhookHandler } from './services/handlers/paypal-webhook.handler';
import { Pay2LocalWebhookHandler } from './services/handlers/pay2local-webhook.handler';
import { CryptoWebhookHandler } from './services/handlers/crypto-webhook.handler';
import { WebhookLog } from './entities/webhook-log.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TenantPaymentProvider } from '../providers/entities/tenant-provider.entity';
import { TransactionsModule } from '../transactions/transactions.module';
import { WebhookIpGuard } from '@common/guards/webhook-ip.guard';

@Module({
  imports: [
    TypeOrmModule.forFeature([WebhookLog, Transaction, TenantPaymentProvider]),
    TransactionsModule,
  ],
  controllers: [WebhooksController],
  providers: [
    WebhookHelperService,
    StripeWebhookHandler,
    PayPalWebhookHandler,
    Pay2LocalWebhookHandler,
    CryptoWebhookHandler,
    WebhookVerifierService,
    WebhookProcessorService,
    WebhookIpGuard,
  ],
  exports: [WebhookVerifierService, WebhookProcessorService],
})
export class WebhooksModule {}
