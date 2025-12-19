import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';

/**
 * Handles Pay2Local-specific webhook events for deposits and withdrawals
 */
@Injectable()
export class Pay2LocalWebhookHandler {
  private readonly logger = new Logger(Pay2LocalWebhookHandler.name);

  constructor(private readonly helper: WebhookHelperService) {}

  /**
   * Process Pay2Local webhook event
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const status = payload.status || payload.request_status;

    this.logger.log(`Processing Pay2Local webhook: status=${status}`);

    // Extract transaction ID from merchant_payment_id
    const { transactionId, isWithdrawal } = this.parseTransactionId(payload.merchant_payment_id);

    if (!transactionId) {
      this.logger.warn(`Pay2Local webhook: could not extract transactionId from ${payload.merchant_payment_id}`);
      return { success: false, error: 'Could not extract transactionId' };
    }

    // Route based on status and type
    if (status === 'Success' || status === 'Completed' || status === 'Approved') {
      return isWithdrawal
        ? this.handleWithdrawalSuccess(webhookLog, payload, transactionId)
        : this.handleDepositSuccess(webhookLog, payload, transactionId);
    }

    if (status === 'Failed' || status === 'Cancelled' || status === 'Rejected') {
      return isWithdrawal
        ? this.handleWithdrawalFailed(webhookLog, payload, transactionId)
        : this.handleDepositFailed(webhookLog, payload, transactionId);
    }

    if (status === 'Pending') {
      this.logger.log(`Pay2Local: transaction ${transactionId} still pending`);
      return { success: true, action: 'pending', transactionId };
    }

    this.logger.log(`Pay2Local: unhandled status ${status}`);
    return { success: true, action: 'ignored', transactionId };
  }

  private parseTransactionId(merchantPaymentId: string): { transactionId?: string; isWithdrawal: boolean } {
    if (merchantPaymentId?.startsWith('TXN_')) {
      return { transactionId: merchantPaymentId.substring(4), isWithdrawal: false };
    }
    if (merchantPaymentId?.startsWith('WD_')) {
      return { transactionId: merchantPaymentId.substring(3), isWithdrawal: true };
    }
    return { transactionId: undefined, isWithdrawal: false };
  }

  private async handleDepositSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.request_id || payload.transaction_id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      if (transaction.type === 'deposit') {
        await this.helper.creditWalletAfterDeposit(transaction);
      }

      this.helper.emitSuccessEvent(transaction, 'pay2local', transaction.externalTransactionId, {
        bankType: payload.bank_type,
        paidAmount: payload.paid_amount,
        senderNumber: payload.sender_number,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`Pay2Local deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Pay2Local success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleDepositFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.errorCode = 'PAY2LOCAL_FAILED';
      transaction.errorMessage = payload.message || 'Payment failed';
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage);

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`Pay2Local deposit failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleWithdrawalSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.helper.getTransaction(transactionId);

      if (this.helper.isAlreadyProcessed(transaction)) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.request_id || payload.transaction_id;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'pay2local', transaction.externalTransactionId, {
        bankType: payload.bank_type,
        requestType: 'Withdraw',
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`Pay2Local withdrawal success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Pay2Local withdrawal success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleWithdrawalFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.helper.getTransaction(transactionId);
      transaction.errorCode = 'PAY2LOCAL_WITHDRAWAL_FAILED';
      transaction.errorMessage = payload.message || payload.notes || 'Withdrawal failed';
      await this.helper.saveTransaction(transaction);

      // Release reserved funds
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        try {
          await this.helper.releaseFundsForWithdrawal(
            transaction.metadata.walletId,
            parseFloat(transaction.amount),
          );
          this.logger.log(`Released funds for failed withdrawal: ${transactionId}`);
        } catch (releaseError) {
          this.logger.error(`Failed to release funds for ${transactionId}: ${releaseError.message}`);
        }
      }

      this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage, {
        requestType: 'Withdraw',
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`Pay2Local withdrawal failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
