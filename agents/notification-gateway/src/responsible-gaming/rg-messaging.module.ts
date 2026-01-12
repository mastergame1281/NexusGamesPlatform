import { Module, forwardRef } from '@nestjs/common';

import { RGMessagingService } from './rg-messaging.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [forwardRef(() => NotificationsModule), AuditModule],
  providers: [RGMessagingService],
  exports: [RGMessagingService],
})
export class RGMessagingModule {}
