import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotificationsGateway } from '../../notifications/notifications.gateway';
import { AuditService } from '../../audit/audit.service';
import {
  NotificationType,
  NotificationCategory,
} from '../../notifications/entities/notification.entity';

export interface PlayerEventData {
  playerId: string;
  tenantId?: string;
  [key: string]: unknown;
}

/**
 * Handles player-related Kafka events
 */
@Injectable()
export class PlayerEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(PlayerEventsHandler.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    this.logger.log('PlayerEventsHandler initialized');
  }

  async handleBonusClaimed(data: PlayerEventData): Promise<void> {
    const { playerId, amount } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.BONUS_CLAIMED,
      title: 'Bonus Claimed!',
      message: `You claimed a bonus${amount ? ` of ${amount}` : ''}`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleBonusCompleted(data: PlayerEventData): Promise<void> {
    const { playerId, convertedAmount } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.BONUS_COMPLETED,
      title: 'Bonus Completed!',
      message: `Your bonus is complete${convertedAmount ? `. ${convertedAmount} available` : ''}`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleBonusExpired(data: PlayerEventData): Promise<void> {
    const { playerId } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.BONUS_EXPIRED,
      title: 'Bonus Expired',
      message: 'Your bonus has expired',
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleWageringCompleted(data: PlayerEventData): Promise<void> {
    const { playerId, convertedAmount } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.WAGERING_COMPLETED,
      title: 'Wagering Complete!',
      message: `Wagering done${convertedAmount ? `. ${convertedAmount} withdrawable` : ''}`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleTierUpgraded(data: PlayerEventData): Promise<void> {
    const { playerId, newTier } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.TIER_UPGRADED,
      title: 'Tier Upgraded!',
      message: `You're now ${newTier} tier`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleCashbackRedeemed(data: PlayerEventData): Promise<void> {
    const { playerId, amount } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.CASHBACK_AVAILABLE,
      title: 'Cashback Credited!',
      message: `Cashback of ${amount || ''} credited`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleLevelUp(data: PlayerEventData): Promise<void> {
    const { playerId, newLevel } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.LEVEL_UP,
      title: 'Level Up!',
      message: `You reached level ${newLevel}`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleAchievementUnlocked(data: PlayerEventData): Promise<void> {
    const { playerId, achievementName } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.ACHIEVEMENT_UNLOCKED,
      title: 'Achievement Unlocked!',
      message: `Unlocked "${achievementName}"`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }

  async handleAccountVerified(data: PlayerEventData): Promise<void> {
    const { playerId } = data;
    if (!playerId) return;

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.ACCOUNT_VERIFIED,
      title: 'Account Verified!',
      message: 'Your account has been verified',
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
    });
  }
}
