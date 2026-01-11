import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { RGMessagingService, RGMessageType } from '../../responsible-gaming/rg-messaging.service';
import { AuditService } from '../../audit/audit.service';

export interface RGEventData {
  playerId: string;
  [key: string]: unknown;
}

/**
 * Handles responsible gaming Kafka events
 * GLI-19 compliance: These notifications bypass consent and quiet hours
 */
@Injectable()
export class RGEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(RGEventsHandler.name);

  constructor(
    private readonly rgMessagingService: RGMessagingService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    this.logger.log('RGEventsHandler initialized');
  }

  async handleSessionReminder(data: RGEventData): Promise<void> {
    const { playerId, duration } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.SESSION_REMINDER,
      { duration: duration as string },
    );
  }

  async handleDepositLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.DEPOSIT_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );
  }

  async handleLossLimitWarning(data: RGEventData): Promise<void> {
    const { playerId, percentage, period } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.LOSS_LIMIT_WARNING,
      { percentage, period },
      { priority: 'high' },
    );
  }

  async handleSelfExclusionActivated(data: RGEventData): Promise<void> {
    const { playerId, endDate } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.SELF_EXCLUSION_NOTICE,
      { endDate },
      { priority: 'urgent', requireAcknowledgement: true },
    );
  }

  async handleRealityCheck(data: RGEventData): Promise<void> {
    const { playerId, timePlayed, netPosition } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.REALITY_CHECK,
      { timePlayed, netPosition },
      { requireAcknowledgement: true },
    );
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
  }

  async handleCoolOffActivated(data: RGEventData): Promise<void> {
    const { playerId, duration } = data;
    if (!playerId) return;

    await this.rgMessagingService.sendRGMessage(
      playerId,
      RGMessageType.COOL_OFF_PERIOD,
      { duration },
      { priority: 'urgent' },
    );
  }
}
