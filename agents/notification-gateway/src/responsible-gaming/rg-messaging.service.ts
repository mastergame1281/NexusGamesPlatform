import { Injectable, Logger } from '@nestjs/common';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { AuditService } from '../audit/audit.service';
import {
  NotificationType,
  NotificationCategory,
} from '../notifications/entities/notification.entity';

/**
 * GLI-19 Responsible Gaming Message Types
 */
export enum RGMessageType {
  SESSION_REMINDER = 'session_reminder',
  DEPOSIT_LIMIT_WARNING = 'deposit_limit_warning',
  LOSS_LIMIT_WARNING = 'loss_limit_warning',
  SELF_EXCLUSION_NOTICE = 'self_exclusion_notice',
  REALITY_CHECK = 'reality_check',
  TIME_LIMIT_WARNING = 'time_limit_warning',
  WAGER_LIMIT_WARNING = 'wager_limit_warning',
  COOL_OFF_PERIOD = 'cool_off_period',
}

/**
 * GLI-19 mandated message templates
 * These messages are regulatory requirements and cannot be disabled
 */
const RG_MESSAGE_TEMPLATES: Record<
  RGMessageType,
  { title: string; getMessage: (data: Record<string, unknown>) => string }
> = {
  [RGMessageType.SESSION_REMINDER]: {
    title: 'Session Reminder',
    getMessage: (data) =>
      `You have been playing for ${data.duration || 'a while'}. Consider taking a break.`,
  },
  [RGMessageType.DEPOSIT_LIMIT_WARNING]: {
    title: 'Deposit Limit Warning',
    getMessage: (data) =>
      `You have reached ${data.percentage || '80'}% of your ${data.period || 'daily'} deposit limit.`,
  },
  [RGMessageType.LOSS_LIMIT_WARNING]: {
    title: 'Loss Limit Warning',
    getMessage: (data) =>
      `You have reached ${data.percentage || '80'}% of your ${data.period || 'daily'} loss limit.`,
  },
  [RGMessageType.SELF_EXCLUSION_NOTICE]: {
    title: 'Self-Exclusion Active',
    getMessage: (data) =>
      `Your self-exclusion period is active until ${data.endDate || 'further notice'}. If you need support, please contact our responsible gaming team.`,
  },
  [RGMessageType.REALITY_CHECK]: {
    title: 'Reality Check',
    getMessage: (data) =>
      `Time played: ${data.timePlayed || '1 hour'}. Net position: ${data.netPosition || '$0'}. Would you like to continue?`,
  },
  [RGMessageType.TIME_LIMIT_WARNING]: {
    title: 'Time Limit Warning',
    getMessage: (data) =>
      `You have reached ${data.percentage || '80'}% of your ${data.period || 'daily'} time limit.`,
  },
  [RGMessageType.WAGER_LIMIT_WARNING]: {
    title: 'Wager Limit Warning',
    getMessage: (data) =>
      `You have reached ${data.percentage || '80'}% of your ${data.period || 'daily'} wager limit.`,
  },
  [RGMessageType.COOL_OFF_PERIOD]: {
    title: 'Cool-Off Period',
    getMessage: (data) =>
      `A ${data.duration || '24-hour'} cool-off period has been activated on your account.`,
  },
};

export interface SendRGMessageOptions {
  priority?: 'normal' | 'high' | 'urgent';
  persist?: boolean;
  requireAcknowledgement?: boolean;
}

@Injectable()
export class RGMessagingService {
  private readonly logger = new Logger(RGMessagingService.name);

  constructor(
    private readonly notificationsGateway: NotificationsGateway,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Send a responsible gaming message to a player
   * RG messages are NOT subject to quiet hours (regulatory requirement)
   * RG messages are NOT subject to marketing consent
   */
  async sendRGMessage(
    playerId: string,
    messageType: RGMessageType,
    data: Record<string, unknown> = {},
    options: SendRGMessageOptions = {},
  ): Promise<void> {
    const { priority = 'normal', persist = true, requireAcknowledgement = false } = options;

    const template = RG_MESSAGE_TEMPLATES[messageType];
    if (!template) {
      this.logger.error(`Unknown RG message type: ${messageType}`);
      return;
    }

    const notificationType = this.mapRGTypeToNotificationType(messageType);
    const title = template.title;
    const message = template.getMessage(data);

    // Create notification (persist to database)
    let notification;
    if (persist) {
      notification = await this.notificationsService.create({
        playerId,
        type: notificationType,
        category: NotificationCategory.RESPONSIBLE_GAMING,
        title,
        message,
        data: {
          ...data,
          rgMessageType: messageType,
          priority,
          requireAcknowledgement,
        },
      });
    }

    // Send via WebSocket (bypass consent and quiet hours checks)
    await this.notificationsGateway.sendToPlayer(
      playerId,
      notification || {
        type: notificationType,
        category: NotificationCategory.RESPONSIBLE_GAMING,
        title,
        message,
        data: {
          ...data,
          rgMessageType: messageType,
          priority,
          requireAcknowledgement,
        },
      },
      {
        checkConsent: false, // RG messages bypass consent
        checkQuietHours: false, // RG messages bypass quiet hours
        category: NotificationCategory.RESPONSIBLE_GAMING,
        persist: false, // Already persisted above if needed
      },
    );

    // Audit trail (required for compliance)
    await this.auditService.log({
      action: 'rg_message_sent',
      playerId,
      metadata: {
        messageType,
        title,
        priority,
        requireAcknowledgement,
        data,
      },
    });

    this.logger.log(`RG message sent to player ${playerId}: ${messageType}`);
  }

  /**
   * Send session reminder (GLI-19 requirement)
   */
  async sendSessionReminder(
    playerId: string,
    sessionDuration: string,
  ): Promise<void> {
    await this.sendRGMessage(playerId, RGMessageType.SESSION_REMINDER, {
      duration: sessionDuration,
    });
  }

  /**
   * Send deposit limit warning
   */
  async sendDepositLimitWarning(
    playerId: string,
    percentage: number,
    period: 'daily' | 'weekly' | 'monthly',
  ): Promise<void> {
    await this.sendRGMessage(
      playerId,
      RGMessageType.DEPOSIT_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );
  }

  /**
   * Send loss limit warning
   */
  async sendLossLimitWarning(
    playerId: string,
    percentage: number,
    period: 'daily' | 'weekly' | 'monthly',
  ): Promise<void> {
    await this.sendRGMessage(
      playerId,
      RGMessageType.LOSS_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );
  }

  /**
   * Send self-exclusion notice
   */
  async sendSelfExclusionNotice(
    playerId: string,
    endDate: string,
  ): Promise<void> {
    await this.sendRGMessage(
      playerId,
      RGMessageType.SELF_EXCLUSION_NOTICE,
      { endDate },
      { priority: 'urgent', requireAcknowledgement: true },
    );
  }

  /**
   * Send reality check (GLI-19 requirement)
   */
  async sendRealityCheck(
    playerId: string,
    timePlayed: string,
    netPosition: string,
  ): Promise<void> {
    await this.sendRGMessage(
      playerId,
      RGMessageType.REALITY_CHECK,
      { timePlayed, netPosition },
      { requireAcknowledgement: true },
    );
  }

  /**
   * Send cool-off period notification
   */
  async sendCoolOffNotice(playerId: string, duration: string): Promise<void> {
    await this.sendRGMessage(
      playerId,
      RGMessageType.COOL_OFF_PERIOD,
      { duration },
      { priority: 'urgent' },
    );
  }

  private mapRGTypeToNotificationType(rgType: RGMessageType): NotificationType {
    const mapping: Record<RGMessageType, NotificationType> = {
      [RGMessageType.SESSION_REMINDER]: NotificationType.SESSION_REMINDER,
      [RGMessageType.DEPOSIT_LIMIT_WARNING]: NotificationType.DEPOSIT_LIMIT_WARNING,
      [RGMessageType.LOSS_LIMIT_WARNING]: NotificationType.LOSS_LIMIT_WARNING,
      [RGMessageType.SELF_EXCLUSION_NOTICE]: NotificationType.SELF_EXCLUSION_NOTICE,
      [RGMessageType.REALITY_CHECK]: NotificationType.REALITY_CHECK,
      [RGMessageType.TIME_LIMIT_WARNING]: NotificationType.SESSION_REMINDER, // Map to existing type
      [RGMessageType.WAGER_LIMIT_WARNING]: NotificationType.DEPOSIT_LIMIT_WARNING, // Map to existing type
      [RGMessageType.COOL_OFF_PERIOD]: NotificationType.SELF_EXCLUSION_NOTICE, // Map to existing type
    };

    return mapping[rgType] || NotificationType.SESSION_REMINDER;
  }
}
