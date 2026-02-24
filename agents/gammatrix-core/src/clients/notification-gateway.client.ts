import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

export interface NotificationGatewayConfig {
  baseUrl: string;
  apiKey: string;
  timeout: number;
}

export interface SendOtpResponse {
  success: boolean;
  message: string;
  expiresAt?: string;
  error?: string;
}

export interface VerifyOtpResponse {
  success: boolean;
  message: string;
  attemptsRemaining?: number;
  error?: string;
}

@Injectable()
export class NotificationGatewayClient {
  private readonly logger = new Logger(NotificationGatewayClient.name);
  private readonly config: NotificationGatewayConfig;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {
    this.config = {
      baseUrl:
        this.configService.get<string>('NOTIFICATION_GATEWAY_URL') ||
        'http://notification-gateway-nexusgames-service.applications.svc.cluster.local:3000',
      apiKey:
        this.configService.get<string>('INTERNAL_API_KEY') ||
        this.configService.get<string>('NOTIFICATION_GATEWAY_API_KEY') ||
        '',
      timeout: this.configService.get<number>('NOTIFICATION_GATEWAY_TIMEOUT') || 10000,
    };

    this.logger.log(
      `Notification Gateway Client initialized: ${this.config.baseUrl}`,
    );
  }

  /**
   * Send email OTP
   */
  async sendEmailOtp(
    email: string,
    purpose: 'registration' | 'email_change' | 'login_2fa' | 'password_reset' = 'registration',
    userId?: string,
    tenantId?: string,
  ): Promise<SendOtpResponse> {
    try {
      const response = await this.circuitBreaker.execute<SendOtpResponse>(
        'notification-gateway-send-email-otp',
        async () => {
          const headers: Record<string, string> = {
            'X-Internal-Api-Key': this.config.apiKey,
            'Content-Type': 'application/json',
          };
          if (tenantId) {
            headers['X-Tenant-ID'] = tenantId;
          }
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/verification/send`,
              {
                contact: email,
                type: 'email',
                purpose,
                userId,
              },
              {
                headers,
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Email OTP sent to: ${this.maskEmail(email)}`);
      return response;
    } catch (error) {
      this.logger.error(`Failed to send email OTP: ${error.message}`, error.stack);
      return {
        success: false,
        message: 'Failed to send verification code',
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Verify email OTP
   */
  async verifyEmailOtp(
    email: string,
    code: string,
    purpose: 'registration' | 'email_change' | 'login_2fa' | 'password_reset' = 'registration',
  ): Promise<VerifyOtpResponse> {
    try {
      const response = await this.circuitBreaker.execute<VerifyOtpResponse>(
        'notification-gateway-verify-email-otp',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/verification/verify`,
              {
                contact: email,
                code,
                purpose,
              },
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Email OTP verified for: ${this.maskEmail(email)}`);
      return response;
    } catch (error) {
      this.logger.error(`Failed to verify email OTP: ${error.message}`, error.stack);
      return {
        success: false,
        message: 'Verification failed',
        attemptsRemaining: error.response?.data?.attemptsRemaining,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Send phone OTP (SMS)
   */
  async sendPhoneOtp(
    phone: string,
    purpose: 'registration' | 'phone_change' | 'login_2fa' | 'withdrawal' = 'registration',
    userId?: string,
  ): Promise<SendOtpResponse> {
    try {
      const response = await this.circuitBreaker.execute<SendOtpResponse>(
        'notification-gateway-send-phone-otp',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/verification/send`,
              {
                contact: phone,
                type: 'sms',
                purpose,
                userId,
              },
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Phone OTP sent to: ${this.maskPhone(phone)}`);
      return response;
    } catch (error) {
      this.logger.error(`Failed to send phone OTP: ${error.message}`, error.stack);
      return {
        success: false,
        message: 'Failed to send verification code',
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Verify phone OTP
   */
  async verifyPhoneOtp(
    phone: string,
    code: string,
    purpose: 'registration' | 'phone_change' | 'login_2fa' | 'withdrawal' = 'registration',
  ): Promise<VerifyOtpResponse> {
    try {
      const response = await this.circuitBreaker.execute<VerifyOtpResponse>(
        'notification-gateway-verify-phone-otp',
        async () => {
          const result = await firstValueFrom(
            this.httpService.post(
              `${this.config.baseUrl}/api/v1/verification/verify`,
              {
                contact: phone,
                code,
                purpose,
              },
              {
                headers: {
                  'X-Internal-Api-Key': this.config.apiKey,
                  'Content-Type': 'application/json',
                },
                timeout: this.config.timeout,
              },
            ),
          );
          return result.data;
        },
      );

      this.logger.log(`Phone OTP verified for: ${this.maskPhone(phone)}`);
      return response;
    } catch (error) {
      this.logger.error(`Failed to verify phone OTP: ${error.message}`, error.stack);
      return {
        success: false,
        message: 'Verification failed',
        attemptsRemaining: error.response?.data?.attemptsRemaining,
        error: error.response?.data?.message || error.message,
      };
    }
  }

  /**
   * Health check for notification-gateway
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get<{ status: string }>(`${this.config.baseUrl}/health`, {
          timeout: 2000,
        }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn(`Notification gateway health check failed: ${error.message}`);
      return false;
    }
  }

  private maskEmail(email: string): string {
    const [local, domain] = email.split('@');
    if (!domain) return '***';
    const maskedLocal = local.slice(0, 2) + '***';
    return `${maskedLocal}@${domain}`;
  }

  private maskPhone(phone: string): string {
    if (phone.length < 6) return '***';
    return phone.slice(0, 4) + '****' + phone.slice(-2);
  }
}
