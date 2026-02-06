import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Twilio } from 'twilio';

import {
  SmsProvider,
  SmsOptions,
  SmsResult,
  DeliveryStatus,
  SmsDeliveryStatus,
} from './sms-provider.interface';

/**
 * Twilio SMS Provider
 *
 * Sends SMS messages via Twilio Programmable Messaging API.
 * Supports delivery status tracking, sender ID configuration,
 * and message segment reporting.
 */
@Injectable()
export class TwilioSmsProvider implements OnModuleInit, SmsProvider {
  private readonly logger = new Logger(TwilioSmsProvider.name);
  private client: Twilio | null = null;
  private fromNumber: string = '';

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const accountSid = this.config.get<string>('sms.twilio.accountSid');
    const authToken = this.config.get<string>('sms.twilio.authToken');
    this.fromNumber = this.config.get<string>('sms.twilio.fromNumber') || '';

    if (!accountSid || !authToken) {
      this.logger.warn('Twilio SMS credentials not configured - Twilio SMS provider disabled');
      return;
    }

    this.client = new Twilio(accountSid, authToken);
    this.logger.log('Twilio SMS provider initialized');
  }

  getProviderName(): string {
    return 'twilio';
  }

  isConfigured(): boolean {
    return !!this.client && !!this.fromNumber;
  }

  async sendSms(to: string, message: string, options?: SmsOptions): Promise<SmsResult> {
    if (!this.isConfigured()) {
      return {
        success: false,
        messageId: '',
        provider: this.getProviderName(),
        status: SmsDeliveryStatus.FAILED,
        error: 'Twilio SMS provider not configured',
      };
    }

    try {
      const twilioMessage = await this.client!.messages.create({
        to,
        from: options?.senderId || this.fromNumber,
        body: message,
        statusCallback: options?.statusCallbackUrl,
      });

      this.logger.debug(
        `SMS sent via Twilio to ${this.maskPhone(to)}: ${twilioMessage.sid} (status: ${twilioMessage.status})`,
      );

      return {
        success: true,
        messageId: twilioMessage.sid,
        provider: this.getProviderName(),
        status: this.mapTwilioStatus(twilioMessage.status),
        segments: twilioMessage.numSegments ? parseInt(twilioMessage.numSegments, 10) : 1,
        providerResponse: {
          sid: twilioMessage.sid,
          status: twilioMessage.status,
          dateCreated: twilioMessage.dateCreated,
        },
      };
    } catch (error) {
      this.logger.error(`Twilio SMS send failed to ${this.maskPhone(to)}: ${error.message}`);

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
    if (!this.isConfigured()) {
      return {
        messageId,
        status: SmsDeliveryStatus.UNKNOWN,
        updatedAt: new Date(),
        errorMessage: 'Twilio SMS provider not configured',
      };
    }

    try {
      const message = await this.client!.messages(messageId).fetch();

      return {
        messageId: message.sid,
        status: this.mapTwilioStatus(message.status),
        updatedAt: message.dateUpdated || new Date(),
        errorCode: message.errorCode?.toString(),
        errorMessage: message.errorMessage || undefined,
        providerData: {
          sid: message.sid,
          status: message.status,
          price: message.price,
          priceUnit: message.priceUnit,
        },
      };
    } catch (error) {
      this.logger.error(`Failed to get Twilio delivery status for ${messageId}: ${error.message}`);

      return {
        messageId,
        status: SmsDeliveryStatus.UNKNOWN,
        updatedAt: new Date(),
        errorMessage: error.message,
      };
    }
  }

  private mapTwilioStatus(status: string): SmsDeliveryStatus {
    switch (status) {
      case 'queued':
      case 'accepted':
        return SmsDeliveryStatus.QUEUED;
      case 'sending':
      case 'sent':
        return SmsDeliveryStatus.SENT;
      case 'delivered':
        return SmsDeliveryStatus.DELIVERED;
      case 'undelivered':
        return SmsDeliveryStatus.UNDELIVERED;
      case 'failed':
        return SmsDeliveryStatus.FAILED;
      default:
        return SmsDeliveryStatus.UNKNOWN;
    }
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }
}
