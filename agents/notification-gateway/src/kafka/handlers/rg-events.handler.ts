import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RGMessagingService, RGMessageType } from '../../responsible-gaming/rg-messaging.service';
import { AuditService } from '../../audit/audit.service';
import { KnockWorkflowService } from '../../knock/knock-workflow.service';

export interface RGEventData {
  playerId: string;
  duration?: number;
  percentage?: number;
  period?: string;
  endDate?: string;
  timePlayed?: number;
  netPosition?: number;
  currency?: string;
  limitAmount?: number;
  currentSpend?: number;
  [key: string]: unknown;
}

/**
 * Handles responsible gaming Kafka events
 * GLI-19 compliance: These notifications bypass consent and quiet hours
 * Uses Knock for cross-channel delivery (RG notifications cannot be disabled)
 */
@Injectable()
export class RGEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(RGEventsHandler.name);

  constructor(
    private readonly rgMessagingService: RGMessagingService,
    private readonly auditService: AuditService,
    private readonly knockWorkflow: KnockWorkflowService,
  ) {}

  onModuleInit() {
    this.logger.log('RGEventsHandler initialized');
  }

  async handleSessionReminder(data: RGEventData): Promise<void> {
    const { playerId, duration } = data;
    if (!playerId) return;

    try {
      // Knock workflow for cross-channel (in-app, push, email)
      await this.knockWorkflow.notifySessionReminder(playerId, {
        sessionDuration: duration,
      });

      // Also send via local RG messaging for WebSocket
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.SESSION_REMINDER,
        { duration: String(duration) },
      );

      await this.auditService.log({
        action: 'rg_session_reminder_sent',
        playerId,
        metadata: { duration },
      });
    } catch (error) {
      this.logger.error(`Failed to send session reminder: ${error.message}`);
      // Fallback to local only
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.SESSION_REMINDER,
        { duration: String(duration) },
      );
    }
  }

  async handleDepositLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period, limitAmount, currentSpend } = data;
    if (!playerId) return;

    try {
      await this.knockWorkflow.notifyDepositLimitWarning(playerId, {
        limitAmount,
        limitPeriod: period,
        currentSpend,
      });

      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.DEPOSIT_LIMIT_WARNING,
        { percentage, period },
        { priority: 'high' },
      );

      await this.auditService.log({
        action: 'rg_deposit_limit_warning_sent',
        playerId,
        metadata: { percentage, period, limitAmount },
      });
    } catch (error) {
      this.logger.error(`Failed to send deposit limit warning: ${error.message}`);
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.DEPOSIT_LIMIT_WARNING,
        { percentage, period },
        { priority: 'high' },
      );
    }
  }

  async handleLossLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period, limitAmount, currentSpend } = data;
    if (!playerId) return;

    try {
      await this.knockWorkflow.notifyLossLimitWarning(playerId, {
        limitAmount,
        limitPeriod: period,
        currentSpend,
      });

      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.LOSS_LIMIT_WARNING,
        { percentage, period },
        { priority: 'high' },
      );

      await this.auditService.log({
        action: 'rg_loss_limit_warning_sent',
        playerId,
        metadata: { percentage, period, limitAmount },
      });
    } catch (error) {
      this.logger.error(`Failed to send loss limit warning: ${error.message}`);
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.LOSS_LIMIT_WARNING,
        { percentage, period },
        { priority: 'high' },
      );
    }
  }

  async handleSelfExclusionActivated(data: RGEventData): Promise<void> {
    const { playerId, endDate, period } = data;
    if (!playerId) return;

    try {
      await this.knockWorkflow.notifySelfExclusion(playerId, {
        period: period || 'indefinite',
        endDate: endDate || 'N/A',
      });

      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.SELF_EXCLUSION_NOTICE,
        { endDate },
        { priority: 'urgent', requireAcknowledgement: true },
      );

      await this.auditService.log({
        action: 'rg_self_exclusion_notification_sent',
        playerId,
        metadata: { endDate, period },
      });
    } catch (error) {
      this.logger.error(`Failed to send self-exclusion notice: ${error.message}`);
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.SELF_EXCLUSION_NOTICE,
        { endDate },
        { priority: 'urgent', requireAcknowledgement: true },
      );
    }
  }

  async handleRealityCheck(data: RGEventData): Promise<void> {
    const { playerId, timePlayed, netPosition, currency } = data;
    if (!playerId) return;

    try {
      await this.knockWorkflow.notifyRealityCheck(playerId, {
        sessionDuration: timePlayed,
        netPosition: netPosition || 0,
        currency: currency || 'USD',
      });

      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.REALITY_CHECK,
        { timePlayed, netPosition },
        { requireAcknowledgement: true },
      );

      await this.auditService.log({
        action: 'rg_reality_check_sent',
        playerId,
        metadata: { timePlayed, netPosition },
      });
    } catch (error) {
      this.logger.error(`Failed to send reality check: ${error.message}`);
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.REALITY_CHECK,
        { timePlayed, netPosition },
        { requireAcknowledgement: true },
      );
    }
  }

  async handleTimeLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.TIME_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );

    await this.auditService.log({
      action: 'rg_time_limit_warning_sent',
      playerId,
      metadata: { percentage, period },
    });
  }

  async handleWagerLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.WAGER_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );

    await this.auditService.log({
      action: 'rg_wager_limit_warning_sent',
      playerId,
      metadata: { percentage, period },
    });
  }

  async handleCoolOffActivated(data: RGEventData): Promise<void> {
    const { playerId, duration, endDate } = data;
    if (!playerId) return;

    try {
      await this.knockWorkflow.notifyCoolingOffReminder(playerId, {
        cooldownEndDate: endDate,
      });

      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.COOL_OFF_PERIOD,
        { duration },
        { priority: 'urgent' },
      );

      await this.auditService.log({
        action: 'rg_cool_off_notification_sent',
        playerId,
        metadata: { duration, endDate },
      });
    } catch (error) {
      this.logger.error(`Failed to send cool-off notification: ${error.message}`);
      await this.rgMessagingService.sendRGMessage(
        playerId,
        RGMessageType.COOL_OFF_PERIOD,
        { duration },
        { priority: 'urgent' },
      );
    }
  }
}
