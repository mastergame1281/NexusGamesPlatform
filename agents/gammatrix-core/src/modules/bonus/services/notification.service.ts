import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  Notification,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
} from '../entities/notification.entity';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private notificationRepo: Repository<Notification>,
  ) {}

  async createNotification(data: Partial<Notification>): Promise<Notification> {
    const notification = this.notificationRepo.create(data);
    return this.notificationRepo.save(notification);
  }

  async sendBonusAwardedNotification(playerId: string, bonus: any): Promise<void> {
    const channels: NotificationChannel[] = [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
    ];

    for (const channel of channels) {
      await this.createNotification({
        tenantId: bonus.tenantId || 'default',
        playerId,
        channel,
        notificationType: NotificationType.BONUS_AWARDED,
        subject: 'Bonus Awarded!',
        message: `You've received a ${bonus.bonusAmount} ${bonus.currency} bonus!`,
        data: {
          bonusId: bonus.id,
          amount: bonus.bonusAmount,
          currency: bonus.currency,
          wageringRequired: bonus.wageringRequirement,
        },
        relatedEntityId: bonus.id,
        relatedEntityType: 'PlayerBonus',
        priority: 1,
      });
    }
  }

  async sendBonusExpiringNotification(
    playerId: string,
    bonusId: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.createNotification({
      tenantId: 'default',
      playerId,
      channel: NotificationChannel.IN_APP,
      notificationType: NotificationType.BONUS_EXPIRING,
      subject: 'Bonus Expiring Soon',
      message: `Your bonus expires in 24 hours. Complete your wagering requirement now!`,
      data: { bonusId, expiresAt },
      relatedEntityId: bonusId,
      relatedEntityType: 'PlayerBonus',
      priority: 2,
    });
  }

  async sendWageringProgressNotification(
    playerId: string,
    bonusId: string,
    progressPercent: number,
  ): Promise<void> {
    await this.createNotification({
      tenantId: 'default',
      playerId,
      channel: NotificationChannel.IN_APP,
      notificationType: NotificationType.WAGERING_PROGRESS,
      subject: 'Wagering Progress Update',
      message: `You're ${progressPercent}% of the way to completing your bonus!`,
      data: { bonusId, progressPercent },
      relatedEntityId: bonusId,
      relatedEntityType: 'PlayerBonus',
      priority: 3,
    });
  }

  async sendBonusCompletedNotification(
    playerId: string,
    bonusId: string,
    convertedAmount: number,
  ): Promise<void> {
    const channels: NotificationChannel[] = [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
    ];

    for (const channel of channels) {
      await this.createNotification({
        tenantId: 'default',
        playerId,
        channel,
        notificationType: NotificationType.WAGERING_PROGRESS,
        subject: 'Bonus Completed!',
        message: `Congratulations! You've converted ${convertedAmount} to real money!`,
        data: { bonusId, convertedAmount },
        relatedEntityId: bonusId,
        relatedEntityType: 'PlayerBonus',
        priority: 1,
      });
    }
  }

  async sendAchievementUnlockedNotification(
    playerId: string,
    achievement: any,
  ): Promise<void> {
    const channels: NotificationChannel[] = [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
    ];

    for (const channel of channels) {
      await this.createNotification({
        tenantId: achievement.tenantId || 'default',
        playerId,
        channel,
        notificationType: NotificationType.ACHIEVEMENT_UNLOCKED,
        subject: 'Achievement Unlocked!',
        message: `You've unlocked the "${achievement.name}" achievement!`,
        data: {
          achievementId: achievement.id,
          name: achievement.name,
          rewards: achievement.rewards,
        },
        relatedEntityId: achievement.id,
        relatedEntityType: 'Achievement',
        priority: 2,
      });
    }
  }

  async sendLevelUpNotification(playerId: string, tier: any): Promise<void> {
    const channels: NotificationChannel[] = [
      NotificationChannel.IN_APP,
      NotificationChannel.PUSH,
      NotificationChannel.EMAIL,
    ];

    for (const channel of channels) {
      await this.createNotification({
        tenantId: tier.tenantId || 'default',
        playerId,
        channel,
        notificationType: NotificationType.LEVEL_UP,
        subject: 'VIP Level Upgraded!',
        message: `Congratulations! You've reached ${tier.name} status!`,
        data: {
          tierId: tier.id,
          tierName: tier.name,
          level: tier.level,
          benefits: tier.benefits,
        },
        relatedEntityId: tier.id,
        relatedEntityType: 'LoyaltyTier',
        priority: 1,
      });
    }
  }

  async sendMissionAvailableNotification(playerId: string, mission: any): Promise<void> {
    await this.createNotification({
      tenantId: mission.tenantId || 'default',
      playerId,
      channel: NotificationChannel.IN_APP,
      notificationType: NotificationType.MISSION_AVAILABLE,
      subject: 'New Mission Available!',
      message: `New ${mission.missionType} mission: ${mission.name}`,
      data: {
        missionId: mission.id,
        name: mission.name,
        rewards: mission.rewards,
      },
      relatedEntityId: mission.id,
      relatedEntityType: 'Mission',
      priority: 3,
    });
  }

  async sendMissionCompletedNotification(playerId: string, mission: any): Promise<void> {
    await this.createNotification({
      tenantId: mission.tenantId || 'default',
      playerId,
      channel: NotificationChannel.IN_APP,
      notificationType: NotificationType.MISSION_COMPLETED,
      subject: 'Mission Completed!',
      message: `You've completed "${mission.name}"! Claim your rewards now.`,
      data: {
        missionId: mission.id,
        name: mission.name,
        rewards: mission.rewards,
      },
      relatedEntityId: mission.id,
      relatedEntityType: 'Mission',
      priority: 2,
    });
  }

  async sendCampaignNotification(
    playerId: string,
    campaign: any,
    variant?: any,
  ): Promise<void> {
    const config = campaign.notificationConfig;
    if (!config?.channels?.length) return;

    for (const channel of config.channels) {
      let channelEnum: NotificationChannel;
      switch (channel) {
        case 'email':
          channelEnum = NotificationChannel.EMAIL;
          break;
        case 'sms':
          channelEnum = NotificationChannel.SMS;
          break;
        case 'push':
          channelEnum = NotificationChannel.PUSH;
          break;
        case 'in_app':
          channelEnum = NotificationChannel.IN_APP;
          break;
        default:
          continue;
      }

      await this.createNotification({
        tenantId: campaign.tenantId || 'default',
        playerId,
        channel: channelEnum,
        notificationType: NotificationType.CAMPAIGN,
        subject: campaign.name,
        message: campaign.description || campaign.name,
        data: {
          campaignId: campaign.id,
          variantId: variant?.id,
        },
        campaignId: campaign.id,
        relatedEntityId: campaign.id,
        relatedEntityType: 'Campaign',
        templateId: config.template,
        scheduledFor: config.scheduleType === 'scheduled'
          ? new Date(config.scheduledTime)
          : undefined,
        priority: 2,
      });
    }
  }

  async getPlayerNotifications(
    playerId: string,
    limit = 50,
    unreadOnly = false,
  ): Promise<Notification[]> {
    const where: any = { playerId };
    if (unreadOnly) {
      where.status = NotificationStatus.SENT;
    }

    return this.notificationRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async markAsRead(notificationId: string): Promise<void> {
    await this.notificationRepo.update(notificationId, {
      status: NotificationStatus.READ,
      readAt: new Date(),
    });
  }

  async markAllAsRead(playerId: string): Promise<void> {
    await this.notificationRepo.update(
      { playerId, status: NotificationStatus.SENT },
      { status: NotificationStatus.READ, readAt: new Date() },
    );
  }

  async processPendingNotifications(): Promise<void> {
    const now = new Date();
    const pending = await this.notificationRepo.find({
      where: [
        { status: NotificationStatus.PENDING, scheduledFor: null as any },
        { status: NotificationStatus.PENDING, scheduledFor: now as any },
      ],
      take: 100,
    });

    for (const notification of pending) {
      await this.sendNotification(notification);
    }
  }

  private async sendNotification(notification: Notification): Promise<void> {
    try {
      // Implement actual sending logic based on channel
      switch (notification.channel) {
        case NotificationChannel.EMAIL:
          await this.sendEmail(notification);
          break;
        case NotificationChannel.SMS:
          await this.sendSMS(notification);
          break;
        case NotificationChannel.PUSH:
          await this.sendPush(notification);
          break;
        case NotificationChannel.IN_APP:
          // In-app notifications are stored only, no external sending
          break;
      }

      await this.notificationRepo.update(notification.id, {
        status: NotificationStatus.SENT,
        sentAt: new Date(),
      });
    } catch (error) {
      await this.notificationRepo.update(notification.id, {
        status: NotificationStatus.FAILED,
        errorMessage: error.message,
        retryCount: notification.retryCount + 1,
      });
    }
  }

  private async sendEmail(notification: Notification): Promise<void> {
    // Implement email sending (e.g., via SendGrid, AWS SES, etc.)
    console.log('Sending email:', notification);
  }

  private async sendSMS(notification: Notification): Promise<void> {
    // Implement SMS sending (e.g., via Twilio, AWS SNS, etc.)
    console.log('Sending SMS:', notification);
  }

  private async sendPush(notification: Notification): Promise<void> {
    // Implement push notification sending (e.g., via Firebase, OneSignal, etc.)
    console.log('Sending push:', notification);
  }
}
