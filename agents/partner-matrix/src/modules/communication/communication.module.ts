import { Module } from '@nestjs/common';
import { CommunicationService } from './communication.service';
import { MessageService } from './message.service';
import { NotificationService } from './notification.service';
import { CommunicationController } from './communication.controller';

@Module({
  controllers: [CommunicationController],
  providers: [CommunicationService, MessageService, NotificationService],
  exports: [CommunicationService, NotificationService],
})
export class CommunicationModule {}
