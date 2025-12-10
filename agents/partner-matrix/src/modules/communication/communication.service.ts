import { Injectable } from '@nestjs/common';
import { MessageService } from './message.service';
import { NotificationService } from './notification.service';

@Injectable()
export class CommunicationService {
  constructor(
    private messageService: MessageService,
    private notificationService: NotificationService,
  ) {}

  async sendMessage(tenantId: string, data: {
    senderId?: string;
    recipientId: string;
    subject: string;
    body: string;
  }) {
    return this.messageService.send(tenantId, data);
  }

  async sendNotification(tenantId: string, data: {
    affiliateId: string;
    type: string;
    title: string;
    message: string;
    data?: any;
  }) {
    return this.notificationService.send(tenantId, data);
  }
}
