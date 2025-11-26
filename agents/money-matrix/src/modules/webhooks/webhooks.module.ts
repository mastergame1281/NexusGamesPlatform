import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WebhooksController } from './webhooks.controller';
import { WebhookVerifierService } from './services/webhook-verifier.service';
import { WebhookProcessorService } from './services/webhook-processor.service';
import { WebhookLog } from './entities/webhook-log.entity';
import { TransactionsModule } from '../transactions/transactions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WebhookLog]),
    TransactionsModule,
  ],
  controllers: [WebhooksController],
  providers: [WebhookVerifierService, WebhookProcessorService],
  exports: [WebhookVerifierService],
})
export class WebhooksModule {}
