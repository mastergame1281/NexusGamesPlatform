import { Module, forwardRef } from '@nestjs/common';

import { KafkaConsumerService } from './kafka-consumer.service';
import { PlayerEventsHandler } from './handlers/player-events.handler';
import { TransactionEventsHandler } from './handlers/transaction-events.handler';
import { RGEventsHandler } from './handlers/rg-events.handler';
import { SmsEventsHandler } from './handlers/sms-events.handler';

import { NotificationsModule } from '../notifications/notifications.module';
import { RGMessagingModule } from '../responsible-gaming/rg-messaging.module';
import { AuditModule } from '../audit/audit.module';
import { SmsModule } from '../modules/sms/sms.module';

@Module({
  imports: [
    forwardRef(() => NotificationsModule),
    forwardRef(() => RGMessagingModule),
    AuditModule,
    SmsModule,
  ],
  providers: [
    KafkaConsumerService,
    PlayerEventsHandler,
    TransactionEventsHandler,
    RGEventsHandler,
    SmsEventsHandler,
  ],
  exports: [KafkaConsumerService],
})
export class KafkaModule {}
