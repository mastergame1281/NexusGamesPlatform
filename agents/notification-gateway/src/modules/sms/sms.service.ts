import { Injectable, Logger } from '@nestjs/common';

import { SmsProviderFactory } from './providers/sms-provider.factory';
import {
  SmsOptions,
  SmsResult,
  DeliveryStatus,
  SmsDeliveryStatus,
} from './providers/sms-provider.interface';
import { AuditService } from '../../audit/audit.service';

export interface SendSmsRequest {
  /** Recipient phone number in E.164 format */
  to: string;
  /** Message body */
  message: string;
  /** Tenant ID for provider routing */
  tenantId?: string;
  /** Sender ID override */
  senderId?: string;
  /** Reference ID for tracking (e.g., notification ID) */
  referenceId?: string;
  /** User/player ID for audit trail */
  userId?: string;
}

export interface SendSmsResponse {
  success: boolean;
  messageId: string;
  provider: string;
  status: SmsDeliveryStatus;
  /** Whether a fallback provider was used */
  usedFallback: boolean;
  error?: string;
}

/**
 * SMS Service
 *
 * High-level SMS sending service with:
 * - Multi-tenant provider routing via SmsProviderFactory
 * - Automatic fallback to secondary provider on failure
 * - Audit logging for all send attempts
 * - Phone number normalization
 * - Delivery status tracking
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(
    private readonly providerFactory: SmsProviderFactory,
    private readonly audit: AuditService,
  ) {}

  /**
   * Send an SMS message with automatic provider selection and fallback
   */
  async sendSms(request: SendSmsRequest): Promise<SendSmsResponse> {
    const normalizedTo = this.normalizePhoneNumber(request.to);

    // Get primary provider for tenant
    const primaryProvider = this.providerFactory.getProvider(request.tenantId);

    if (!primaryProvider) {
      this.logger.error('No SMS providers available');
      await this.auditSendAttempt(request, {
        success: false,
        messageId: '',
        provider: 'none',
        status: SmsDeliveryStatus.FAILED,
        usedFallback: false,
        error: 'No SMS providers configured',
      });
      return {
        success: false,
        messageId: '',
        provider: 'none',
        status: SmsDeliveryStatus.FAILED,
        usedFallback: false,
        error: 'No SMS providers configured',
      };
    }

    // Build options with tenant overrides
    const options: SmsOptions = {
      tenantId: request.tenantId,
      senderId: request.senderId,
    };

    // Apply tenant-specific provider overrides (e.g., sender ID)
    if (request.tenantId) {
      const overrides = this.providerFactory.getProviderOverrides(
        request.tenantId,
        primaryProvider.getProviderName(),
      );
      if (overrides?.senderId && !options.senderId) {
        options.senderId = overrides.senderId;
      }
    }

    // Attempt primary provider
    let result = await primaryProvider.sendSms(normalizedTo, request.message, options);

    if (result.success) {
      const response: SendSmsResponse = {
        success: true,
        messageId: result.messageId,
        provider: result.provider,
        status: result.status,
        usedFallback: false,
      };

      await this.auditSendAttempt(request, response);
      return response;
    }

    // Primary failed - try fallback
    this.logger.warn(
      `Primary provider '${primaryProvider.getProviderName()}' failed for ${this.maskPhone(normalizedTo)}: ${result.error}. Trying fallback.`,
    );

    const fallbackProvider = this.providerFactory.getFallbackProvider(request.tenantId);

    if (fallbackProvider) {
      // Apply fallback provider overrides
      if (request.tenantId) {
        const fallbackOverrides = this.providerFactory.getProviderOverrides(
          request.tenantId,
          fallbackProvider.getProviderName(),
        );
        if (fallbackOverrides?.senderId && !request.senderId) {
          options.senderId = fallbackOverrides.senderId;
        }
      }

      result = await fallbackProvider.sendSms(normalizedTo, request.message, options);

      if (result.success) {
        const response: SendSmsResponse = {
          success: true,
          messageId: result.messageId,
          provider: result.provider,
          status: result.status,
          usedFallback: true,
        };

        await this.auditSendAttempt(request, response);
        return response;
      }

      this.logger.error(
        `Fallback provider '${fallbackProvider.getProviderName()}' also failed: ${result.error}`,
      );
    }

    // Both providers failed
    const failedResponse: SendSmsResponse = {
      success: false,
      messageId: '',
      provider: primaryProvider.getProviderName(),
      status: SmsDeliveryStatus.FAILED,
      usedFallback: !!fallbackProvider,
      error: result.error || 'All SMS providers failed',
    };

    await this.auditSendAttempt(request, failedResponse);
    return failedResponse;
  }

  /**
   * Get delivery status for a sent message
   */
  async getDeliveryStatus(messageId: string, providerName?: string): Promise<DeliveryStatus> {
    if (providerName) {
      const provider = this.providerFactory.getProviderByName(providerName);
      if (provider) {
        return provider.getDeliveryStatus(messageId);
      }
    }

    // Try all providers to find the message
    const providers = this.providerFactory.listProviders();
    for (const p of providers) {
      if (p.configured) {
        const provider = this.providerFactory.getProviderByName(p.name);
        if (provider) {
          try {
            const status = await provider.getDeliveryStatus(messageId);
            if (status.status !== SmsDeliveryStatus.UNKNOWN) {
              return status;
            }
          } catch {
            // Try next provider
          }
        }
      }
    }

    return {
      messageId,
      status: SmsDeliveryStatus.UNKNOWN,
      updatedAt: new Date(),
      errorMessage: 'Message not found in any provider',
    };
  }

  /**
   * List configured providers and their status
   */
  getProviderStatus(): Array<{ name: string; configured: boolean }> {
    return this.providerFactory.listProviders();
  }

  /**
   * Normalize a phone number to E.164 format
   */
  private normalizePhoneNumber(phone: string): string {
    let normalized = phone.replace(/[\s\-\(\)\.]/g, '').trim();
    if (!normalized.startsWith('+')) {
      normalized = '+' + normalized;
    }
    return normalized;
  }

  private maskPhone(phone: string): string {
    if (phone.length <= 6) return '****';
    return `${phone.slice(0, 4)}****${phone.slice(-2)}`;
  }

  private async auditSendAttempt(
    request: SendSmsRequest,
    response: SendSmsResponse,
  ): Promise<void> {
    try {
      await this.audit.log({
        action: response.success ? 'SMS_SENT' : 'SMS_SEND_FAILED',
        playerId: request.userId,
        metadata: {
          to: this.maskPhone(request.to),
          provider: response.provider,
          messageId: response.messageId,
          status: response.status,
          usedFallback: response.usedFallback,
          referenceId: request.referenceId,
          tenantId: request.tenantId,
          error: response.error,
        },
      });
    } catch (error) {
      this.logger.error(`Failed to audit SMS send: ${error.message}`);
    }
  }
}
