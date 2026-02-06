import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Knock } from '@knocklabs/node';

export interface SendVerificationSmsParams {
  userId: string;
  phoneNumber: string;
  otp: string;
  expiresInMinutes: number;
  tenantId?: string;
}

@Injectable()
export class KnockSmsService implements OnModuleInit {
  private readonly logger = new Logger(KnockSmsService.name);
  private client: Knock | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const apiKey = this.config.get<string>('KNOCK_API_KEY');
    if (!apiKey) {
      this.logger.warn('Knock API key not configured - SMS verification via Knock disabled');
      return;
    }

    this.client = new Knock({ apiKey });
    this.logger.log('Knock client initialized for SMS verification');
  }

  isEnabled(): boolean {
    return !!this.client;
  }

  async sendVerificationSms(params: SendVerificationSmsParams): Promise<boolean> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping verification SMS');
      return false;
    }

    try {
      // Ensure user has phone_number set in Knock
      await this.client!.users.update(params.userId, {
        phone_number: params.phoneNumber,
      });

      await this.client!.workflows.trigger('sms-verification', {
        recipients: [params.userId],
        data: {
          otp: params.otp,
          phone: params.phoneNumber,
          expiresIn: `${params.expiresInMinutes} minutes`,
        },
        tenant: params.tenantId,
      });

      this.logger.log(`Verification SMS sent to ${this.maskPhone(params.phoneNumber)}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send verification SMS: ${error.message}`);
      return false;
    }
  }

  async sendLogin2faSms(params: SendVerificationSmsParams): Promise<boolean> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping 2FA SMS');
      return false;
    }

    try {
      await this.client!.users.update(params.userId, {
        phone_number: params.phoneNumber,
      });

      await this.client!.workflows.trigger('sms-login-2fa', {
        recipients: [params.userId],
        data: {
          otp: params.otp,
          phone: params.phoneNumber,
          expiresIn: `${params.expiresInMinutes} minutes`,
        },
        tenant: params.tenantId,
      });

      this.logger.log(`2FA SMS sent to ${this.maskPhone(params.phoneNumber)}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send 2FA SMS: ${error.message}`);
      return false;
    }
  }

  async sendPasswordResetSms(params: SendVerificationSmsParams): Promise<boolean> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping password reset SMS');
      return false;
    }

    try {
      await this.client!.users.update(params.userId, {
        phone_number: params.phoneNumber,
      });

      await this.client!.workflows.trigger('sms-password-reset', {
        recipients: [params.userId],
        data: {
          otp: params.otp,
          phone: params.phoneNumber,
          expiresIn: `${params.expiresInMinutes} minutes`,
        },
        tenant: params.tenantId,
      });

      this.logger.log(`Password reset SMS sent to ${this.maskPhone(params.phoneNumber)}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send password reset SMS: ${error.message}`);
      return false;
    }
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }
}
