import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
// import { InjectQueue } from '@nestjs/bull';
// import { Queue } from 'bull';
import { OnEvent } from '@nestjs/event-emitter';
import { NotificationTemplate, NotificationChannel, NotificationType } from './entities/notification-template.entity';
import { NotificationLog, NotificationStatus } from './entities/notification-log.entity';

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(NotificationTemplate)
    private templateRepo: Repository<NotificationTemplate>,
    @InjectRepository(NotificationLog)
    private logRepo: Repository<NotificationLog>,
    // @InjectQueue('notifications')
    // private notificationQueue: Queue,
  ) {}

  async sendNotification(
    playerId: string,
    type: NotificationType,
    channel: NotificationChannel,
    data: Record<string, any>,
  ): Promise<void> {
    const template = await this.templateRepo.findOne({
      where: { type, channel, isActive: true },
    });

    if (!template) {
      console.warn(`No active template found for ${type} on ${channel}`);
      return;
    }

    const content = this.populateTemplate(template.template, data);
    const subject = template.subject ? this.populateTemplate(template.subject, data) : undefined;

    const log = this.logRepo.create({
      playerId,
      type,
      channel,
      subject,
      content,
      status: NotificationStatus.PENDING,
    });

    await this.logRepo.save(log);

    // Queue disabled temporarily - direct logging only
    console.log(`[Notification] ${channel} to ${playerId}: ${subject || content.substring(0, 50)}`);

    // await this.notificationQueue.add(
    //   'send',
    //   {
    //     notificationId: log.id,
    //     playerId,
    //     channel,
    //     subject,
    //     content,
    //     metadata: data,
    //   },
    //   {
    //     attempts: 3,
    //     backoff: { type: 'exponential', delay: 5000 },
    //   },
    // );
  }

  @OnEvent('bonus.claimed')
  async handleBonusClaimed(payload: any) {
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_CLAIMED,
      NotificationChannel.IN_APP,
      {
        bonusAmount: payload.amount,
        bonusId: payload.bonusId,
      },
    );

    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_CLAIMED,
      NotificationChannel.EMAIL,
      {
        bonusAmount: payload.amount,
        bonusId: payload.bonusId,
      },
    );
  }

  @OnEvent('wagering.completed')
  async handleWageringCompleted(payload: any) {
    await this.sendNotification(
      payload.playerId,
      NotificationType.WAGERING_COMPLETED,
      NotificationChannel.PUSH,
      {
        withdrawableAmount: payload.withdrawableAmount,
      },
    );
  }

  @OnEvent('achievement.unlocked')
  async handleAchievementUnlocked(payload: any) {
    await this.sendNotification(
      payload.playerId,
      NotificationType.ACHIEVEMENT_UNLOCKED,
      NotificationChannel.IN_APP,
      {
        achievementName: payload.achievementName,
        pointsAwarded: payload.pointsAwarded,
      },
    );
  }

  @OnEvent('player.levelUp')
  async handleLevelUp(payload: any) {
    await this.sendNotification(
      payload.playerId,
      NotificationType.LEVEL_UP,
      NotificationChannel.IN_APP,
      {
        newLevel: payload.newLevel,
      },
    );
  }

  @OnEvent('loyalty.tierUpgraded')
  async handleTierUpgraded(payload: any) {
    await this.sendNotification(
      payload.playerId,
      NotificationType.TIER_UPGRADED,
      NotificationChannel.EMAIL,
      {
        newTier: payload.newTier,
        newLevel: payload.newLevel,
      },
    );

    await this.sendNotification(
      payload.playerId,
      NotificationType.TIER_UPGRADED,
      NotificationChannel.PUSH,
      {
        newTier: payload.newTier,
      },
    );
  }

  @OnEvent('bonus.expiringReminder')
  async handleBonusExpiringReminder(payload: any) {
    // Send push notification for expiring bonus
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_EXPIRING,
      NotificationChannel.PUSH,
      {
        bonusName: payload.bonusName,
        expiresAt: payload.expiresAt,
        bonusBalance: payload.bonusBalance,
        wageringRemaining: payload.wageringRemaining,
      },
    );

    // Send in-app notification
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_EXPIRING,
      NotificationChannel.IN_APP,
      {
        bonusName: payload.bonusName,
        expiresAt: payload.expiresAt,
        bonusBalance: payload.bonusBalance,
        wageringRemaining: payload.wageringRemaining,
      },
    );

    // Send email for important expiry reminders
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_EXPIRING,
      NotificationChannel.EMAIL,
      {
        bonusName: payload.bonusName,
        expiresAt: payload.expiresAt,
        bonusBalance: payload.bonusBalance,
        wageringRemaining: payload.wageringRemaining,
      },
    );
  }

  @OnEvent('bonus.expired')
  async handleBonusExpired(payload: any) {
    // Send in-app notification for expired bonus
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_EXPIRED,
      NotificationChannel.IN_APP,
      {
        bonusName: payload.bonusName,
        bonusId: payload.bonusId,
      },
    );

    // Send push notification
    await this.sendNotification(
      payload.playerId,
      NotificationType.BONUS_EXPIRED,
      NotificationChannel.PUSH,
      {
        bonusName: payload.bonusName,
      },
    );
  }

  async updateNotificationStatus(
    notificationId: string,
    status: NotificationStatus,
    error?: string,
  ): Promise<void> {
    const log = await this.logRepo.findOne({ where: { id: notificationId } });
    if (!log) return;

    log.status = status;
    if (error) log.error = error;

    if (status === NotificationStatus.SENT) log.sentAt = new Date();
    if (status === NotificationStatus.DELIVERED) log.deliveredAt = new Date();
    if (status === NotificationStatus.OPENED) log.openedAt = new Date();

    await this.logRepo.save(log);
  }

  private populateTemplate(template: string, data: Record<string, any>): string {
    let result = template;

    for (const [key, value] of Object.entries(data)) {
      const regex = new RegExp(`{{${key}}}`, 'g');
      result = result.replace(regex, String(value));
    }

    return result;
  }

  async getPlayerNotifications(playerId: string, tenantId?: string) {
    const where: any = { playerId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    return this.logRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  async markAsRead(notificationId: string, tenantId?: string): Promise<void> {
    const where: any = { id: notificationId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    const notification = await this.logRepo.findOne({ where });
    if (!notification) return;
    notification.isRead = true;
    notification.readAt = new Date();
    await this.logRepo.save(notification);
  }

  async deleteNotification(notificationId: string, tenantId?: string): Promise<void> {
    const where: any = { id: notificationId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    await this.logRepo.delete(where);
  }
}
