import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Knock } from '@knocklabs/node';

export interface SendVerificationEmailParams {
  userId: string;
  email: string;
  otp: string;
  expiresInMinutes: number;
  tenantId?: string;
}

@Injectable()
export class KnockEmailService implements OnModuleInit {
  private readonly logger = new Logger(KnockEmailService.name);
  private client: Knock | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit(): void {
    const apiKey = this.config.get<string>('KNOCK_API_KEY');
    if (!apiKey) {
      this.logger.warn('Knock API key not configured - email verification disabled');
      return;
    }

    this.client = new Knock({ apiKey });
    this.logger.log('Knock client initialized for email verification');
  }

  isEnabled(): boolean {
    return !!this.client;
  }

  async sendVerificationEmail(params: SendVerificationEmailParams): Promise<boolean> {
    if (!this.isEnabled()) {
      this.logger.warn('Knock not enabled, skipping verification email');
      return false;
    }

    try {
      await this.client!.users.update(params.userId, {
        email: params.email,
      });

      await this.client!.workflows.trigger('email-verification', {
        recipients: [params.userId],
        data: {
          otp: params.otp,
          email: params.email,
          expiresIn: `${params.expiresInMinutes} minutes`,
        },
        tenant: params.tenantId,
      });

      this.logger.log(`Verification email sent to ${this.maskEmail(params.email)}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send verification email: ${error.message}`);
      return false;
    }
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    return `${local.slice(0, 2)}***@${domain}`;
  }
}
