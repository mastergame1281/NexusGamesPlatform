import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';

/**
 * Handles PayPal-specific webhook events
 */
@Injectable()
export class PayPalWebhookHandler {
  private readonly logger = new Logger(PayPalWebhookHandler.name);

  constructor(private readonly helper: WebhookHelperService) {}

  /**
   * Process PayPal webhook event
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.event_type;

    this.logger.log(`Processing PayPal webhook: ${eventType}`);

    switch (eventType) {
      case 'PAYMENT.CAPTURE.COMPLETED':
        return this.handleCaptureCompleted(webhookLog, payload.resource);
      case 'PAYMENT.CAPTURE.DENIED':
        return this.handleCaptureDenied(webhookLog, payload.resource);
      case 'PAYMENT.CAPTURE.REFUNDED':
        return this.handleRefund(webhookLog, payload.resource);
      default:
        this.logger.log(`Unhandled PayPal event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  private async handleCaptureCompleted(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = resource.custom_id;
    if (!transactionId) {
      return { success: false, error: 'No custom_id (transactionId) in resource' };
    }

    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = resource.id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      if (transaction.type === 'deposit') {
        await this.helper.creditWalletAfterDeposit(transaction);
      }

      this.helper.emitSuccessEvent(transaction, 'paypal', resource.id);

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleCaptureDenied(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = resource.custom_id;
    if (!transactionId) {
      return { success: false, error: 'No custom_id (transactionId) in resource' };
    }

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async handleRefund(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`Processing PayPal refund: ${resource.id}`);
    return { success: true, action: 'refund_processed' };
  }
}
