import { Process, Processor } from '@nestjs/bull';
import { Job } from 'bull';
import { NotificationService } from './notification.service';
import { NotificationStatus } from './entities/notification-log.entity';
import { NotificationChannel } from './entities/notification-template.entity';

@Processor('notifications')
export class NotificationProcessor {
  constructor(private notificationService: NotificationService) {}

  @Process('send')
  async handleSendNotification(job: Job) {
    const { notificationId, playerId, channel, subject, content, metadata } = job.data;

    try {
      switch (channel) {
        case NotificationChannel.EMAIL:
          await this.sendEmail(playerId, subject, content);
          break;
        case NotificationChannel.SMS:
          await this.sendSMS(playerId, content);
          break;
        case NotificationChannel.PUSH:
          await this.sendPush(playerId, subject, content);
          break;
        case NotificationChannel.IN_APP:
          await this.sendInApp(playerId, content, metadata);
          break;
      }

      await this.notificationService.updateNotificationStatus(
        notificationId,
        NotificationStatus.SENT,
      );
    } catch (error) {
      await this.notificationService.updateNotificationStatus(
        notificationId,
        NotificationStatus.FAILED,
        error.message,
      );
      throw error;
    }
  }

  private async sendEmail(playerId: string, subject: string, content: string): Promise<void> {
    console.log(`[EMAIL] To: ${playerId}, Subject: ${subject}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  private async sendSMS(playerId: string, content: string): Promise<void> {
    console.log(`[SMS] To: ${playerId}, Message: ${content}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  private async sendPush(playerId: string, title: string, body: string): Promise<void> {
    console.log(`[PUSH] To: ${playerId}, Title: ${title}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  private async sendInApp(playerId: string, content: string, metadata: any): Promise<void> {
    console.log(`[IN-APP] To: ${playerId}, Content: ${content}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}
