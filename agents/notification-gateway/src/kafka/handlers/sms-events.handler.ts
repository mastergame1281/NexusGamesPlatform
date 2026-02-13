import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { SmsService } from '../../modules/sms/sms.service';
import { SmsDeliveryStatus } from '../../modules/sms/providers/sms-provider.interface';

export interface SmsEventData {
  /** Recipient phone number */
  to: string;
  /** Message body */
  message: string;
  /** Player/user ID */
  playerId?: string;
  /** Tenant ID */
  tenantId?: string;
  /** Sender ID override */
  senderId?: string;
  /** Reference ID for correlation */
  referenceId?: string;
  /** Provider-specific message ID (for status events) */
  messageId?: string;
  /** Delivery status (for status update events) */
  status?: string;
  /** Error information (for failed events) */
  error?: string;
  /** Generic extra fields */
  [key: string]: unknown;
}

/**
 * Handles SMS-related Kafka events
 *
 * Topics:
 * - sms.send: Trigger sending an SMS
 * - sms.delivered: SMS delivery confirmed
 * - sms.failed: SMS delivery failed
 */
@Injectable()
export class SmsEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(SmsEventsHandler.name);

  constructor(
    private readonly smsService: SmsService,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    this.logger.log('SmsEventsHandler initialized');
  }

  /**
   * Handle sms.send events - send an SMS via the provider
   */
  async handleSmsSend(data: SmsEventData): Promise<void> {
    const { to, message, playerId, tenantId, senderId, referenceId } = data;

    if (!to || !message) {
      this.logger.warn('sms.send event missing required fields (to, message)');
      return;
    }

    try {
      const result = await this.smsService.sendSms({
        to,
        message,
        tenantId,
        senderId,
        referenceId,
        userId: playerId,
      });

      if (result.success) {
        this.logger.debug(
          `SMS sent via Kafka event: ${result.messageId} (provider: ${result.provider})`,
        );
      } else {
        this.logger.error(
          `SMS send via Kafka event failed: ${result.error}`,
        );
      }
    } catch (error) {
      this.logger.error(`Failed to process sms.send event: ${error.message}`);
    }
  }

  /**
   * Handle sms.delivered events - log delivery confirmation
   */
  async handleSmsDelivered(data: SmsEventData): Promise<void> {
    const { messageId, playerId, tenantId } = data;

    if (!messageId) {
      this.logger.warn('sms.delivered event missing messageId');
      return;
    }

    this.logger.debug(`SMS delivered: ${messageId}`);

    await this.auditService.log({
      action: 'SMS_DELIVERED',
      playerId,
      metadata: {
        messageId,
        tenantId,
        status: SmsDeliveryStatus.DELIVERED,
      },
    });
  }

  /**
   * Handle sms.failed events - log delivery failure
   */
  async handleSmsFailed(data: SmsEventData): Promise<void> {
    const { messageId, playerId, tenantId, error } = data;

    if (!messageId) {
      this.logger.warn('sms.failed event missing messageId');
      return;
    }

    this.logger.warn(`SMS delivery failed: ${messageId} - ${error || 'unknown error'}`);

    await this.auditService.log({
      action: 'SMS_DELIVERY_FAILED',
      playerId,
      metadata: {
        messageId,
        tenantId,
        status: SmsDeliveryStatus.FAILED,
        error,
      },
    });
  }
}
