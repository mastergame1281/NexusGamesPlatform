import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Twilio } from 'twilio';

import { VerificationType } from './entities/verification-attempt.entity';

export interface SendVerificationResult {
  sid: string;
  status: string;
  valid: boolean;
  channel: string;
}

export interface CheckVerificationResult {
  sid: string;
  status: 'pending' | 'approved' | 'canceled' | 'max_attempts_reached' | 'deleted' | 'failed' | 'expired';
  valid: boolean;
}

@Injectable()
export class TwilioVerifyService implements OnModuleInit {
  private readonly logger = new Logger(TwilioVerifyService.name);
  private client: Twilio;
  private verifyServiceSid: string;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const accountSid = this.config.get<string>('twilio.accountSid');
    const authToken = this.config.get<string>('twilio.authToken');
    this.verifyServiceSid = this.config.get<string>('twilio.verifyServiceSid') || '';

    if (!accountSid || !authToken) {
      this.logger.warn('Twilio credentials not configured - verification will be disabled');
      return;
    }

    this.client = new Twilio(accountSid, authToken);
    this.logger.log('Twilio Verify client initialized');
  }

  isEnabled(): boolean {
    return !!this.client && !!this.verifyServiceSid;
  }

  /**
   * Send OTP verification code
   */
  async sendVerification(
    to: string,
    channel: VerificationType,
    options?: {
      locale?: string;
      customFriendlyName?: string;
      customMessage?: string;
    },
  ): Promise<SendVerificationResult> {
    if (!this.isEnabled()) {
      this.logger.warn('Twilio Verify not enabled');
      throw new Error('Verification service not configured');
    }

    const twilioChannel = this.mapChannel(channel);

    try {
      const verification = await this.client.verify.v2
        .services(this.verifyServiceSid)
        .verifications.create({
          to,
          channel: twilioChannel,
          locale: options?.locale || 'en',
          channelConfiguration: options?.customFriendlyName
            ? {
                substitutions: {
                  friendly_name: options.customFriendlyName,
                },
              }
            : undefined,
        });

      this.logger.debug(`Sent ${channel} verification to ${this.maskContact(to)}: ${verification.sid}`);

      return {
        sid: verification.sid,
        status: verification.status,
        valid: verification.status === 'pending',
        channel: verification.channel,
      };
    } catch (error) {
      this.logger.error(`Failed to send verification: ${error.message}`);
      throw error;
    }
  }

  /**
   * Verify OTP code
   */
  async checkVerification(
    to: string,
    code: string,
  ): Promise<CheckVerificationResult> {
    if (!this.isEnabled()) {
      throw new Error('Verification service not configured');
    }

    try {
      const verificationCheck = await this.client.verify.v2
        .services(this.verifyServiceSid)
        .verificationChecks.create({
          to,
          code,
        });

      this.logger.debug(
        `Verification check for ${this.maskContact(to)}: ${verificationCheck.status}`,
      );

      return {
        sid: verificationCheck.sid,
        status: verificationCheck.status as CheckVerificationResult['status'],
        valid: verificationCheck.valid,
      };
    } catch (error) {
      this.logger.error(`Failed to check verification: ${error.message}`);

      // Handle specific Twilio errors
      if (error.code === 20404) {
        return { sid: '', status: 'expired', valid: false };
      }
      if (error.code === 60202) {
        return { sid: '', status: 'max_attempts_reached', valid: false };
      }

      throw error;
    }
  }

  /**
   * Cancel a pending verification
   */
  async cancelVerification(sid: string): Promise<void> {
    if (!this.isEnabled()) return;

    try {
      await this.client.verify.v2
        .services(this.verifyServiceSid)
        .verifications(sid)
        .update({ status: 'canceled' });

      this.logger.debug(`Cancelled verification ${sid}`);
    } catch (error) {
      // Ignore 404 errors (already expired/cancelled)
      if (error.code !== 20404) {
        this.logger.error(`Failed to cancel verification: ${error.message}`);
      }
    }
  }

  /**
   * Get the rate limit status for a contact
   */
  async getRateLimitStatus(to: string): Promise<{
    canSend: boolean;
    retryAfter?: number;
  }> {
    // Twilio handles rate limiting internally
    // This is a placeholder for additional rate limiting logic
    return { canSend: true };
  }

  /**
   * Lookup a phone number for validation
   */
  async lookupPhoneNumber(phoneNumber: string): Promise<{
    valid: boolean;
    countryCode: string;
    carrier?: string;
    type?: string;
  }> {
    if (!this.client) {
      return { valid: false, countryCode: '' };
    }

    try {
      const lookup = await this.client.lookups.v2.phoneNumbers(phoneNumber).fetch();

      return {
        valid: lookup.valid,
        countryCode: lookup.countryCode,
        carrier: lookup.callerName?.caller_name,
        type: lookup.lineTypeIntelligence?.type,
      };
    } catch (error) {
      this.logger.error(`Phone lookup failed: ${error.message}`);
      return { valid: false, countryCode: '' };
    }
  }

  private mapChannel(type: VerificationType): 'sms' | 'email' | 'whatsapp' {
    switch (type) {
      case VerificationType.EMAIL:
        return 'email';
      case VerificationType.WHATSAPP:
        return 'whatsapp';
      case VerificationType.SMS:
      default:
        return 'sms';
    }
  }

  private maskContact(contact: string): string {
    if (contact.includes('@')) {
      // Email
      const [local, domain] = contact.split('@');
      return `${local.slice(0, 2)}***@${domain}`;
    }
    // Phone
    return `${contact.slice(0, 4)}****${contact.slice(-2)}`;
  }
}
