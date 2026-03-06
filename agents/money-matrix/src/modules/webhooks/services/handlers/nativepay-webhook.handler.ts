import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';

/**
 * Handles NativePay webhook callbacks (deposit and withdrawal).
 *
 * Flow:
 * 1. NativePay POSTs webhook to /webhooks/nativepay
 * 2. This handler extracts our transactionId from custom_transaction_id field
 *    (format: DEP_<uuid> for deposits, WD_<uuid> for withdrawals)
 * 3. Routes based on webhook status (SUCCESS/COMPLETED vs FAILED/CANCELLED/EXPIRED)
 * 4. Credits wallet on success; marks failed on failure
 */
@Injectable()
export class NativePayWebhookHandler {
  private readonly logger = new Logger(NativePayWebhookHandler.name);

  constructor(
    private readonly helper: WebhookHelperService,
    private readonly providerFactory: PaymentProviderFactory,
  ) {}

  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;

    this.logger.log(
      `Processing NativePay webhook: custom_transaction_id=${payload.custom_transaction_id}, status=${payload.status}`,
    );

    // Extract our internal transaction ID
    const transactionId = this.extractTransactionId(payload);

    if (!transactionId) {
      this.logger.warn('NativePay webhook: could not extract transactionId from payload');
      return { success: false, error: 'Could not extract transactionId' };
    }

    // Look up our transaction
    let transaction;
    try {
      transaction = await this.helper.getTransaction(transactionId);
    } catch (error) {
      this.logger.error(`Transaction not found: ${transactionId}`);
      return { success: false, error: `Transaction not found: ${transactionId}` };
    }

    // Idempotency: skip if already in a terminal state
    if (this.helper.isAlreadyProcessed(transaction)) {
      return { success: true, action: 'already_processed', transactionId };
    }

    // Must be in a processable state
    if (
      transaction.status !== TransactionStatus.PENDING &&
      transaction.status !== TransactionStatus.PROCESSING
    ) {
      this.logger.warn(
        `NativePay: transaction ${transactionId} in unexpected status ${transaction.status}, skipping`,
      );
      return { success: true, action: 'skipped_wrong_status', transactionId };
    }

    // Route based on NativePay status
    const status = (payload.status || '').toUpperCase();

    switch (status) {
      case 'SUCCESS':
      case 'COMPLETED':
        return this.handleDepositSuccess(transaction, payload, webhookLog);

      case 'FAILED':
      case 'CANCELLED':
      case 'EXPIRED':
        return this.handleDepositFailed(transaction, payload, status);

      default:
        this.logger.warn(`NativePay: unknown status '${status}' for transaction ${transactionId}`);
        return { success: true, action: 'ignored', transactionId };
    }
  }

  /**
   * Extract our internal transactionId from the webhook payload.
   * NativePay sets custom_transaction_id to DEP_<uuid> or WD_<uuid>
   * during payment creation — strip the prefix to get our transaction ID.
   */
  private extractTransactionId(payload: any): string | undefined {
    const customId: string | undefined = payload.custom_transaction_id;

    if (!customId) {
      return undefined;
    }

    if (customId.startsWith('DEP_')) {
      return customId.substring(4);
    }

    if (customId.startsWith('WD_')) {
      return customId.substring(3);
    }

    // If no known prefix, return as-is (fallback)
    return customId;
  }

  private async handleDepositSuccess(
    transaction: any,
    payload: any,
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    const transactionId = transaction.id;

    try {
      // Amount validation: reported amount must match our record
      const reportedAmount = parseFloat(payload.amount || payload.order_amount || '0');
      const expectedAmount = parseFloat(transaction.amount);

      if (reportedAmount > 0 && Math.abs(reportedAmount - expectedAmount) > 0.01) {
        this.logger.error(
          `NativePay amount mismatch: reported=${reportedAmount}, expected=${expectedAmount}, txn=${transactionId}`,
        );
        transaction.errorCode = 'AMOUNT_MISMATCH';
        transaction.errorMessage = `NativePay reported amount ${reportedAmount} does not match expected ${expectedAmount}`;
        await this.helper.saveTransaction(transaction);

        this.helper.emitFailedEvent(transaction, 'nativepay', transaction.errorMessage, {
          requiresManualIntervention: true,
          reportedAmount,
          expectedAmount,
        });

        await this.helper.updateWebhookLog(
          webhookLog,
          WebhookStatus.FAILED,
          transactionId,
          transaction.errorMessage,
        );
        return { success: false, error: transaction.errorMessage, transactionId };
      }

      // Store NativePay's external transaction/order ID
      transaction.externalTransactionId =
        payload.transaction_id || payload.order_id || payload.custom_transaction_id;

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

          await this.helper.updateWebhookLog(
            webhookLog,
            WebhookStatus.FAILED,
            transactionId,
            creditError.message,
          );

          this.helper.emitFailedEvent(transaction, 'nativepay', transaction.errorMessage, {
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

      this.helper.emitSuccessEvent(
        transaction,
        'nativepay',
        transaction.externalTransactionId,
        {
          status: payload.status,
          amount: payload.amount || payload.order_amount,
        },
      );

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`NativePay deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process NativePay success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleDepositFailed(
    transaction: any,
    payload: any,
    status: string,
  ): Promise<WebhookProcessingResult> {
    const transactionId = transaction.id;

    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);

      transaction.errorCode = `NATIVEPAY_${status}`;
      transaction.errorMessage = `Payment ${status.toLowerCase()} by NativePay`;
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'nativepay', transaction.errorMessage);

      this.logger.log(`NativePay deposit failed (${status}): ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
