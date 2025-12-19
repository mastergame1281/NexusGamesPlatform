import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';

/**
 * Handles Crypto provider webhook events
 */
@Injectable()
export class CryptoWebhookHandler {
  private readonly logger = new Logger(CryptoWebhookHandler.name);

  constructor(private readonly helper: WebhookHelperService) {}

  /**
   * Process Crypto webhook event
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.type || payload.event;

    this.logger.log(`Processing Crypto webhook: ${eventType}`);

    switch (eventType) {
      case 'charge:confirmed':
      case 'payment.confirmed':
        return this.handlePaymentConfirmed(webhookLog, payload);
      case 'charge:failed':
      case 'payment.failed':
        return this.handlePaymentFailed(webhookLog, payload);
      default:
        this.logger.log(`Unhandled Crypto event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  private async handlePaymentConfirmed(
    webhookLog: WebhookLog,
    payload: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payload.metadata?.transactionId || payload.order_id;
    if (!transactionId) {
      return { success: false, error: 'No transactionId in payload' };
    }

    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.id || payload.charge_id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      if (transaction.type === 'deposit') {
        await this.helper.creditWalletAfterDeposit(transaction);
      }

      this.helper.emitSuccessEvent(transaction, 'crypto', transaction.externalTransactionId);

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handlePaymentFailed(
    webhookLog: WebhookLog,
    payload: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payload.metadata?.transactionId || payload.order_id;
    if (!transactionId) {
      return { success: false, error: 'No transactionId in payload' };
    }

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
