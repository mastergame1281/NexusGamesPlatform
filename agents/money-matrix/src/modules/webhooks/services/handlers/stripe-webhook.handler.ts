import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';

/**
 * Handles Stripe-specific webhook events
 */
@Injectable()
export class StripeWebhookHandler {
  private readonly logger = new Logger(StripeWebhookHandler.name);

  constructor(private readonly helper: WebhookHelperService) {}

  /**
   * Process Stripe webhook event
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.type;

    this.logger.log(`Processing Stripe webhook: ${eventType}`);

    switch (eventType) {
      case 'payment_intent.succeeded':
        return this.handlePaymentSucceeded(webhookLog, payload.data.object);
      case 'payment_intent.payment_failed':
        return this.handlePaymentFailed(webhookLog, payload.data.object);
      case 'charge.refunded':
        return this.handleRefund(webhookLog, payload.data.object);
      case 'payout.paid':
        return this.handlePayoutPaid(webhookLog, payload.data.object);
      case 'payout.failed':
        return this.handlePayoutFailed(webhookLog, payload.data.object);
      default:
        this.logger.log(`Unhandled Stripe event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  private async handlePaymentSucceeded(
    webhookLog: WebhookLog,
    paymentIntent: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = paymentIntent.metadata?.transactionId;
    if (!transactionId) {
      return { success: false, error: 'No transactionId in metadata' };
    }

    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = paymentIntent.id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      if (transaction.type === 'deposit') {
        await this.helper.creditWalletAfterDeposit(transaction);
      }

      this.helper.emitSuccessEvent(transaction, 'stripe', paymentIntent.id);

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Stripe payment: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handlePaymentFailed(
    webhookLog: WebhookLog,
    paymentIntent: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = paymentIntent.metadata?.transactionId;
    if (!transactionId) {
      return { success: false, error: 'No transactionId in metadata' };
    }

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.errorCode = paymentIntent.last_payment_error?.code || 'UNKNOWN';
      transaction.errorMessage = paymentIntent.last_payment_error?.message || 'Payment failed';
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'stripe', transaction.errorMessage);

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleRefund(
    webhookLog: WebhookLog,
    charge: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`Processing Stripe refund for charge: ${charge.id}`);
    return { success: true, action: 'refund_processed' };
  }

  private async handlePayoutPaid(
    webhookLog: WebhookLog,
    payout: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payout.metadata?.transactionId;
    if (!transactionId) {
      return { success: true, action: 'no_transaction_linked' };
    }

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.externalTransactionId = payout.id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'stripe', payout.id);

      return { success: true, transactionId, action: 'payout_completed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async handlePayoutFailed(
    webhookLog: WebhookLog,
    payout: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payout.metadata?.transactionId;
    if (!transactionId) {
      return { success: true, action: 'no_transaction_linked' };
    }

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      if (transaction.type === 'withdrawal' && transaction.metadata?.walletId) {
        await this.helper.releaseFundsForWithdrawal(
          transaction.metadata.walletId,
          parseFloat(transaction.amount),
        );
      }

      return { success: true, transactionId, action: 'payout_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
