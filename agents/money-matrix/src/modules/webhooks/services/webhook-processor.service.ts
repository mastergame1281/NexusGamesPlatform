import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookLog, WebhookStatus } from '../entities/webhook-log.entity';
import { StripeWebhookHandler } from './handlers/stripe-webhook.handler';
import { PayPalWebhookHandler } from './handlers/paypal-webhook.handler';
import { Pay2LocalWebhookHandler } from './handlers/pay2local-webhook.handler';
import { CryptoWebhookHandler } from './handlers/crypto-webhook.handler';
import { APayWebhookHandler } from './handlers/apay-webhook.handler';
import { JB007WebhookHandler } from './handlers/jb007-webhook.handler';
import { NativePayWebhookHandler } from './handlers/nativepay-webhook.handler';

export interface WebhookProcessingResult {
  success: boolean;
  transactionId?: string;
  error?: string;
  action?: string;
}

/**
 * Main webhook processor - routes to provider-specific handlers
 */
@Injectable()
export class WebhookProcessorService {
  private readonly logger = new Logger(WebhookProcessorService.name);

  constructor(
    @InjectRepository(WebhookLog)
    private readonly webhookLogRepo: Repository<WebhookLog>,
    private readonly stripeHandler: StripeWebhookHandler,
    private readonly paypalHandler: PayPalWebhookHandler,
    private readonly pay2localHandler: Pay2LocalWebhookHandler,
    private readonly cryptoHandler: CryptoWebhookHandler,
    private readonly apayHandler: APayWebhookHandler,
    private readonly jb007Handler: JB007WebhookHandler,
    private readonly nativepayHandler: NativePayWebhookHandler,
  ) {}

  /**
   * Process webhook based on provider
   */
  async process(
    providerCode: string,
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    webhookLog.status = WebhookStatus.PROCESSING;
    await this.webhookLogRepo.save(webhookLog);

    let result: WebhookProcessingResult;

    try {
      result = await this.routeToHandler(providerCode, webhookLog);

      if (result.success) {
        webhookLog.status = WebhookStatus.PROCESSED;
        webhookLog.processedAt = new Date();
      } else {
        webhookLog.status = WebhookStatus.FAILED;
        webhookLog.processingError = result.error || 'Unknown error';
      }
    } catch (error) {
      webhookLog.status = WebhookStatus.FAILED;
      webhookLog.processingError = error.message;
      result = { success: false, error: error.message };
    }

    await this.webhookLogRepo.save(webhookLog);
    return result;
  }

  /**
   * Route to appropriate provider handler
   */
  private async routeToHandler(
    providerCode: string,
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    switch (providerCode.toLowerCase()) {
      case 'stripe':
        return this.stripeHandler.process(webhookLog);
      case 'paypal':
        return this.paypalHandler.process(webhookLog);
      case 'crypto':
        return this.cryptoHandler.process(webhookLog);
      case 'pay2local':
        return this.pay2localHandler.process(webhookLog);
      case 'apay':
        return this.apayHandler.process(webhookLog);
      case 'jb007':
        return this.jb007Handler.process(webhookLog);
      case 'nativepay':
        return this.nativepayHandler.process(webhookLog);
      default:
        return { success: false, error: `Unknown provider: ${providerCode}` };
    }
  }

  /**
   * Process Stripe webhook (direct access for backward compatibility)
   */
  async processStripe(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    return this.stripeHandler.process(webhookLog);
  }

  /**
   * Process PayPal webhook (direct access for backward compatibility)
   */
  async processPayPal(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    return this.paypalHandler.process(webhookLog);
  }

  /**
   * Process Crypto webhook (direct access for backward compatibility)
   */
  async processCrypto(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    return this.cryptoHandler.process(webhookLog);
  }

  /**
   * Process Pay2Local webhook (direct access for backward compatibility)
   */
  async processPay2Local(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    return this.pay2localHandler.process(webhookLog);
  }

  /**
   * Process A-Pay webhook (direct access for backward compatibility)
   */
  async processAPay(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    return this.apayHandler.process(webhookLog);
  }
}
