import { Injectable, Logger } from '@nestjs/common';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';
import { PaymentProviderFactory } from '@modules/providers/services/payment-provider.factory';
import { JB007Provider } from '@modules/providers/integrations/jb007.provider';

/**
 * Handles JB007 redirect callbacks (deposit only).
 *
 * Flow:
 * 1. Frontend captures redirect params from JB007 -> POSTs to /webhooks/jb007
 * 2. This handler extracts our transactionId from metadata or payload
 * 3. Creates a tenant-specific JB007Provider via factory (needs API-KEY)
 * 4. Calls JB007 verify API server-to-server — NEVER trusts frontend status
 * 5. Only credits wallet if JB007 confirms COMPLETED + amount matches
 */
@Injectable()
export class JB007WebhookHandler {
  private readonly logger = new Logger(JB007WebhookHandler.name);

  constructor(
    private readonly helper: WebhookHelperService,
    private readonly providerFactory: PaymentProviderFactory,
  ) {}

  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;

    this.logger.log(
      `Processing JB007 callback: transactionId=${payload.transactionId}, status=${payload.status}`,
    );

    const transactionId = this.extractTransactionId(payload);

    if (!transactionId) {
      this.logger.warn('JB007 callback: could not extract transactionId from payload');
      return { success: false, error: 'Could not extract transactionId' };
    }

    let transaction;
    try {
      transaction = await this.helper.getTransaction(transactionId);
    } catch (error) {
      this.logger.error(`Transaction not found: ${transactionId}`);
      return { success: false, error: `Transaction not found: ${transactionId}` };
    }

    if (this.helper.isAlreadyProcessed(transaction)) {
      return { success: true, action: 'already_processed', transactionId };
    }

    if (
      transaction.status !== TransactionStatus.PENDING &&
      transaction.status !== TransactionStatus.PROCESSING
    ) {
      this.logger.warn(
        `JB007: transaction ${transactionId} in unexpected status ${transaction.status}, skipping`,
      );
      return { success: true, action: 'skipped_wrong_status', transactionId };
    }

    const jb007TransactionId = payload.transactionId || payload.transaction_id;
    if (!jb007TransactionId) {
      this.logger.error('JB007 callback missing transactionId (JB007 side)');
      return { success: false, error: 'Missing JB007 transactionId', transactionId };
    }

    let provider: JB007Provider;
    try {
      provider = await this.providerFactory.createProvider<JB007Provider>(
        transaction.tenantId,
        'jb007',
        { autoProvision: false },
      );
    } catch (error) {
      this.logger.error(`Failed to create JB007 provider for tenant ${transaction.tenantId}: ${error.message}`);
      return { success: false, error: `Provider config error: ${error.message}`, transactionId };
    }

    const verifyResult = await provider.verifyPayment(jb007TransactionId);

    if (!verifyResult.success) {
      this.logger.error(`JB007 verify API failed: ${verifyResult.errorMessage}`);
      return { success: false, error: `Verify failed: ${verifyResult.errorMessage}`, transactionId };
    }

    const verifiedStatus = verifyResult.status;
    const verifiedAmount = parseFloat(verifyResult.data?.amount || '0');
    const expectedAmount = parseFloat(transaction.amount);

    this.logger.log(
      `JB007 verified: status=${verifiedStatus}, amount=${verifiedAmount}, expected=${expectedAmount}`,
    );

    switch (verifiedStatus) {
      case 'COMPLETED':
        return this.handleDepositSuccess(
          webhookLog, payload, transaction, transactionId,
          jb007TransactionId, verifiedAmount, expectedAmount,
        );

      case 'ERROR':
        return this.handleDepositFailed(webhookLog, transaction, transactionId);

      case 'PENDING':
        this.logger.log(`JB007: transaction ${transactionId} still pending on JB007 side`);
        return { success: true, action: 'pending', transactionId };

      default:
        this.logger.warn(`JB007: unknown verified status '${verifiedStatus}'`);
        return { success: true, action: 'ignored', transactionId };
    }
  }

  private extractTransactionId(payload: any): string | undefined {
    let metaTxn: string | undefined;
    if (typeof payload.metadata === 'string') {
      try {
        const parsed = JSON.parse(payload.metadata);
        metaTxn = parsed.transactionId;
      } catch { /* not JSON */ }
    } else if (payload.metadata?.transactionId) {
      metaTxn = payload.metadata.transactionId;
    }

    if (metaTxn) {
      return metaTxn.startsWith('TXN_') ? metaTxn.substring(4) : metaTxn;
    }

    if (payload.txn) {
      return payload.txn;
    }

    return undefined;
  }

  private async handleDepositSuccess(
    webhookLog: WebhookLog, payload: any, transaction: any,
    transactionId: string, jb007TransactionId: string,
    verifiedAmount: number, expectedAmount: number,
  ): Promise<WebhookProcessingResult> {
    try {
      if (Math.abs(verifiedAmount - expectedAmount) > 0.01) {
        this.logger.error(
          `JB007 amount mismatch: verified=${verifiedAmount}, expected=${expectedAmount}, txn=${transactionId}`,
        );
        transaction.errorCode = 'AMOUNT_MISMATCH';
        transaction.errorMessage = `JB007 verified amount ${verifiedAmount} does not match expected ${expectedAmount}`;
        await this.helper.saveTransaction(transaction);

        this.helper.emitFailedEvent(transaction, 'jb007', transaction.errorMessage, {
          requiresManualIntervention: true,
          verifiedAmount, expectedAmount,
        });

        await this.helper.updateWebhookLog(webhookLog, WebhookStatus.FAILED, transactionId, transaction.errorMessage);
        return { success: false, error: transaction.errorMessage, transactionId };
      }

      transaction.externalTransactionId = jb007TransactionId;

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

          this.helper.emitFailedEvent(transaction, 'jb007', transaction.errorMessage, {
            paymentMethod: payload.paymentMethod,
            requiresManualIntervention: true,
          });

          return { success: false, error: creditError.message, transactionId };
        }

        await this.helper.claimBonusAfterDeposit(transaction);
      }

      transaction.status = TransactionStatus.SUCCESS;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'jb007', jb007TransactionId, {
        paymentMethod: payload.paymentMethod,
        paymentAmount: payload.paymentAmount,
        paymentFee: payload.paymentFee,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`JB007 deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process JB007 success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  private async handleDepositFailed(
    webhookLog: WebhookLog, transaction: any, transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.FAILED);
      transaction.errorCode = 'JB007_FAILED';
      transaction.errorMessage = 'Payment failed (verified by JB007)';
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'jb007', transaction.errorMessage);
      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`JB007 deposit failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
