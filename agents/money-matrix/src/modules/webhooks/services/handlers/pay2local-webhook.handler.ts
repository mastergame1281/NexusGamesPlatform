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
   *
   * Payload fields per Pay2Local spec:
   * - merchant_payment_id: Unique payment ID from merchant
   * - requested_amount: Amount requested
   * - currency: BDT
   * - request_type: 'Deposit' or 'Withdraw'
   * - bank_type: 'Bkash', 'Nagad', 'Upay', 'Rocket'
   * - request_status: 'Success', 'Approved', 'Rejected'
   * - transaction_id: Pay2Local transaction ID
   * - service_type: 'p2p_agent', 'p2c_qr', 'p2c_api'
   * - timestamp: ISO 8601 timestamp
   */
  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    // Support both new (request_status) and legacy (status) field names
    const status = payload.request_status || payload.status;
    const requestType = payload.request_type || 'Deposit';

    this.logger.log(`Processing Pay2Local webhook: status=${status}, type=${requestType}, service=${payload.service_type}`);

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

      // Use request_id from payload, or keep existing externalTransactionId (set during initiation)
      // NOTE: Do NOT use payload.transaction_id - that's the customer's mobile wallet txn ID, not Pay2Local's ID
      if (payload.request_id) {
        transaction.externalTransactionId = payload.request_id;
      }

      // Credit wallet BEFORE marking transaction as SUCCESS
      if (transaction.type === 'deposit') {
        try {
          await this.helper.creditWalletAfterDeposit(transaction);
        } catch (creditError) {
          this.logger.error(
            `Failed to credit wallet for deposit ${transactionId}: ${creditError.message}`,
          );
          await this.helper.updateTransactionStatus(transactionId, TransactionStatus.PROCESSING);
          transaction.errorCode = 'WALLET_CREDIT_FAILED';
          transaction.errorMessage = `Payment succeeded but wallet credit failed: ${creditError.message}`;
          await this.helper.saveTransaction(transaction);

          await this.helper.updateWebhookLog(webhookLog, WebhookStatus.FAILED, transactionId, creditError.message);

          this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage, {
            bankType: payload.bank_type,
            serviceType: payload.service_type,
            requiresManualIntervention: true,
          });

          return { success: false, error: creditError.message, transactionId };
        }

        // Auto-claim bonus if selected during deposit (fire-and-forget)
        await this.helper.claimBonusAfterDeposit(transaction);
      }

      // Only mark as SUCCESS after wallet is credited
      transaction.status = TransactionStatus.SUCCESS;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'pay2local', transaction.externalTransactionId, {
        bankType: payload.bank_type,
        serviceType: payload.service_type,
        requestedAmount: payload.requested_amount,
        paidAmount: payload.paid_amount || payload.requested_amount,
        senderNumber: payload.sender_number,
        requestType: payload.request_type || 'Deposit',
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

      this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage, {
        bankType: payload.bank_type,
        serviceType: payload.service_type,
        requestType: payload.request_type || 'Deposit',
      });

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

      // Use request_id from payload, or keep existing externalTransactionId (set during initiation)
      // NOTE: Do NOT use payload.transaction_id - that's the customer's mobile wallet txn ID, not Pay2Local's ID
      if (payload.request_id) {
        transaction.externalTransactionId = payload.request_id;
      }

      // Debit wallet BEFORE marking transaction as success
      if (transaction.metadata?.walletId) {
        try {
          if (transaction.metadata?.fundsReserved) {
            // Normal path: funds are still reserved, commit them
            await this.helper.debitWalletAfterWithdrawal(transaction);
            this.logger.log(`Committed reserved funds for successful withdrawal: ${transactionId}`);
          } else {
            // Late webhook: funds were already released (e.g., transaction expired, then Pay2Local processed it)
            // Debit directly from available balance since the money was actually sent to the player
            this.logger.warn(
              `Late webhook for withdrawal ${transactionId} — funds already released, debiting from available balance`,
            );
            await this.helper.debitWalletDirectly(transaction);
          }
        } catch (debitError) {
          // Wallet debit failed - do NOT mark transaction as success
          this.logger.error(
            `Failed to debit wallet for withdrawal ${transactionId}: ${debitError.message}`,
          );
          transaction.status = TransactionStatus.FAILED;
          transaction.errorCode = 'WALLET_DEBIT_FAILED';
          transaction.errorMessage = `Payment succeeded but wallet debit failed: ${debitError.message}`;
          await this.helper.saveTransaction(transaction);

          await this.helper.updateWebhookLog(
            webhookLog,
            WebhookStatus.FAILED,
            transactionId,
            debitError.message,
          );

          this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage, {
            bankType: payload.bank_type,
            serviceType: payload.service_type,
            requestType: payload.request_type || 'Withdraw',
            requiresManualIntervention: true,
          });

          return { success: false, error: debitError.message, transactionId };
        }
      }

      // Only mark as SUCCESS after funds are successfully committed
      transaction.status = TransactionStatus.SUCCESS;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'pay2local', transaction.externalTransactionId, {
        bankType: payload.bank_type,
        serviceType: payload.service_type,
        requestedAmount: payload.requested_amount,
        requestType: payload.request_type || 'Withdraw',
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
      const transaction = await this.helper.getTransaction(transactionId);

      // Skip if already in a terminal state
      if (transaction.status === TransactionStatus.FAILED || transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      const wasExpired = transaction.status === TransactionStatus.EXPIRED;

      transaction.status = TransactionStatus.FAILED;
      transaction.errorCode = 'PAY2LOCAL_WITHDRAWAL_FAILED';
      transaction.errorMessage = payload.message || payload.notes || 'Withdrawal failed';
      await this.helper.saveTransaction(transaction);

      // Release reserved funds (only if still reserved) with retry
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        let released = false;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            await this.helper.releaseFundsForWithdrawal(
              transaction.metadata.walletId,
              parseFloat(transaction.amount),
            );
            released = true;
            this.logger.log(`Released funds for failed withdrawal: ${transactionId} (attempt ${attempt})`);
            break;
          } catch (releaseError) {
            this.logger.error(
              `Release attempt ${attempt}/3 failed for ${transactionId}: ${releaseError.message}`,
            );
            if (attempt < 3) {
              await new Promise((r) => setTimeout(r, 1000 * attempt));
            }
          }
        }

        if (released) {
          transaction.metadata = {
            ...transaction.metadata,
            fundsReleased: true,
            releasedAt: new Date().toISOString(),
          };
          await this.helper.saveTransaction(transaction);
        } else {
          transaction.metadata = {
            ...transaction.metadata,
            releaseRequired: true,
            releaseFailedAt: new Date().toISOString(),
          };
          await this.helper.saveTransaction(transaction);
          this.logger.error(`All release attempts failed for ${transactionId}, flagged for reconciliation`);
        }
      } else if (wasExpired) {
        this.logger.log(`Late failure webhook for expired withdrawal ${transactionId} — funds already released, no action needed`);
      }

      this.helper.emitFailedEvent(transaction, 'pay2local', transaction.errorMessage, {
        bankType: payload.bank_type,
        serviceType: payload.service_type,
        requestType: payload.request_type || 'Withdraw',
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`Pay2Local withdrawal failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
