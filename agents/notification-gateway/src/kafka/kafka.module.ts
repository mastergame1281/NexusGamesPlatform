import { Module, forwardRef } from '@nestjs/common';

import { KafkaConsumerService } from './kafka-consumer.service';
import { PlayerEventsHandler } from './handlers/player-events.handler';
import { TransactionEventsHandler } from './handlers/transaction-events.handler';
import { RGEventsHandler } from './handlers/rg-events.handler';

import { NotificationsModule } from '../notifications/notifications.module';
import { RGMessagingModule } from '../responsible-gaming/rg-messaging.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [
    forwardRef(() => NotificationsModule),
    forwardRef(() => RGMessagingModule),
    AuditModule,
  ],
  providers: [
    KafkaConsumerService,
    PlayerEventsHandler,
    TransactionEventsHandler,
    RGEventsHandler,
  ],
  exports: [KafkaConsumerService],
})
export class KafkaModule {}
