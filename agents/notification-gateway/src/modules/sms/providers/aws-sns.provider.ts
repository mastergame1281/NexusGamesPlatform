import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  SmsProvider,
  SmsOptions,
  SmsResult,
  DeliveryStatus,
  SmsDeliveryStatus,
} from './sms-provider.interface';

/**
 * AWS SNS SMS Provider
 *
 * Sends SMS messages via AWS Simple Notification Service.
 * Uses the AWS SDK v3 for SNS publish operations.
 * Supports sender ID and message attributes for delivery tracking.
 *
 * Note: AWS SNS does not provide per-message delivery tracking out of the box.
 * For delivery status, configure SNS delivery status logging to CloudWatch.
 */
@Injectable()
export class AwsSnsProvider implements OnModuleInit, SmsProvider {
  private readonly logger = new Logger(AwsSnsProvider.name);
  private snsClient: any = null;
  private senderId: string = '';
  private region: string = '';

  constructor(private readonly config: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const accessKeyId = this.config.get<string>('sms.awsSns.accessKeyId');
    const secretAccessKey = this.config.get<string>('sms.awsSns.secretAccessKey');
    this.region = this.config.get<string>('sms.awsSns.region') || 'us-east-1';
    this.senderId = this.config.get<string>('sms.awsSns.senderId') || '';

    if (!accessKeyId || !secretAccessKey) {
      this.logger.warn('AWS SNS credentials not configured - AWS SNS SMS provider disabled');
      return;
    }

    try {
      // Dynamic import to avoid requiring aws-sdk when not used
      const { SNSClient } = await import('@aws-sdk/client-sns');
      this.snsClient = new SNSClient({
        region: this.region,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
      });
      this.logger.log(`AWS SNS SMS provider initialized (region: ${this.region})`);
    } catch (error) {
      this.logger.warn(`AWS SNS SDK not available: ${error.message}. Install @aws-sdk/client-sns to use this provider.`);
    }
  }

  getProviderName(): string {
    return 'aws-sns';
  }

  isConfigured(): boolean {
    return !!this.snsClient;
  }

  async sendSms(to: string, message: string, options?: SmsOptions): Promise<SmsResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        messageId: '',
        provider: this.getProviderName(),
        status: SmsDeliveryStatus.FAILED,
        error: 'AWS SNS SMS provider not configured',
      };
    }

    try {
      const { PublishCommand } = await import('@aws-sdk/client-sns');

      const messageAttributes: Record<string, any> = {
        'AWS.SNS.SMS.SMSType': {
          DataType: 'String',
          StringValue: 'Transactional',
        },
      };

      const effectiveSenderId = options?.senderId || this.senderId;
      if (effectiveSenderId) {
        messageAttributes['AWS.SNS.SMS.SenderID'] = {
          DataType: 'String',
          StringValue: effectiveSenderId,
        };
      }

      const command = new PublishCommand({
        PhoneNumber: to,
        Message: message,
        MessageAttributes: messageAttributes,
      });

      const response = await this.snsClient.send(command);
      const messageId = response.MessageId || '';

      this.logger.debug(
        `SMS sent via AWS SNS to ${this.maskPhone(to)}: ${messageId}`,
      );

      return {
        success: true,
        messageId,
        provider: this.getProviderName(),
        status: SmsDeliveryStatus.SENT,
        providerResponse: {
          messageId: response.MessageId,
          sequenceNumber: response.SequenceNumber,
        },
      };
    } catch (error) {
      this.logger.error(`AWS SNS SMS send failed to ${this.maskPhone(to)}: ${error.message}`);

      return {
        success: false,
        messageId: '',
        provider: this.getProviderName(),
        status: SmsDeliveryStatus.FAILED,
        error: error.message,
      };
    }
  }

  async getDeliveryStatus(messageId: string): Promise<DeliveryStatus> {
    // AWS SNS does not provide a direct API to check individual message delivery status.
    // Delivery status is tracked via CloudWatch Logs when SNS delivery status logging is enabled.
    // For now, return UNKNOWN - production deployments should integrate with CloudWatch.
    this.logger.debug(
      `AWS SNS delivery status check not available via API for ${messageId}. ` +
      'Configure SNS delivery status logging to CloudWatch for tracking.',
    );

    return {
      messageId,
      status: SmsDeliveryStatus.UNKNOWN,
      updatedAt: new Date(),
      errorMessage: 'AWS SNS does not provide per-message delivery status via API. Use CloudWatch Logs.',
    };
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }
}
