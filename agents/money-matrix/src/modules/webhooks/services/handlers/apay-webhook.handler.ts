import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { WebhookHelperService, WebhookProcessingResult } from '../webhook-helper.service';
import { APayProjectMapping } from '@modules/providers/entities/apay-project-mapping.entity';

@Injectable()
export class APayWebhookHandler {
  private readonly logger = new Logger(APayWebhookHandler.name);

  constructor(
    private readonly helper: WebhookHelperService,
    @InjectRepository(APayProjectMapping)
    private readonly projectMappingRepo: Repository<APayProjectMapping>,
  ) {}

  async process(webhookLog: WebhookLog): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const status = payload.status;
    const projectId = payload.project_id;

    this.logger.log(
      `Processing A-Pay webhook: status=${status}, project=${projectId}, order=${payload.order_id}`,
    );

    if (projectId) {
      const mapping = await this.projectMappingRepo.findOne({
        where: { projectId },
      });

      if (!mapping) {
        this.logger.warn(`A-Pay webhook: unknown project_id ${projectId}`);
        return { success: true, action: 'unknown_project' };
      }
    }

    const { transactionId, isWithdrawal } = this.parseTransactionId(
      payload.custom_transaction_id,
    );

    if (!transactionId) {
      this.logger.warn(
        `A-Pay webhook: could not extract transactionId from ${payload.custom_transaction_id}`,
      );
      return { success: false, error: 'Could not extract transactionId' };
    }

    if (status === 'Success') {
      return isWithdrawal
        ? this.handleWithdrawalSuccess(webhookLog, payload, transactionId)
        : this.handleDepositSuccess(webhookLog, payload, transactionId);
    }

    if (status === 'Failed') {
      return isWithdrawal
        ? this.handleWithdrawalFailed(webhookLog, payload, transactionId)
        : this.handleDepositFailed(webhookLog, payload, transactionId);
    }

    if (status === 'Pending') {
      this.logger.log(`A-Pay: transaction ${transactionId} still pending`);
      return { success: true, action: 'pending', transactionId };
    }

    this.logger.log(`A-Pay: unhandled status ${status}`);
    return { success: true, action: 'ignored', transactionId };
  }

  private parseTransactionId(
    customTransactionId: string,
  ): { transactionId?: string; isWithdrawal: boolean } {
    if (customTransactionId?.startsWith('DEP_')) {
      return { transactionId: customTransactionId.substring(4), isWithdrawal: false };
    }
    if (customTransactionId?.startsWith('WD_')) {
      return { transactionId: customTransactionId.substring(3), isWithdrawal: true };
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

      transaction.externalTransactionId = payload.order_id;

      // Credit wallet BEFORE marking transaction as SUCCESS
      if (transaction.type === 'deposit') {
        try {
          await this.helper.creditWalletAfterDeposit(transaction);
        } catch (creditError) {
          // Credit failed - do NOT mark transaction as SUCCESS
          this.logger.error(
            `Failed to credit wallet for deposit ${transactionId}: ${creditError.message}`,
          );
          await this.helper.updateTransactionStatus(transactionId, TransactionStatus.PROCESSING);
          transaction.errorCode = 'WALLET_CREDIT_FAILED';
          transaction.errorMessage = `Payment succeeded but wallet credit failed: ${creditError.message}`;
          await this.helper.saveTransaction(transaction);

          await this.helper.updateWebhookLog(webhookLog, WebhookStatus.FAILED, transactionId, creditError.message);

          this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
            paymentSystem: payload.payment_system,
            requiresManualIntervention: true,
          });

          return { success: false, error: creditError.message, transactionId };
        }

        // Auto-claim bonus if selected during deposit (fire-and-forget)
        await this.helper.claimBonusAfterDeposit(transaction);
      }

      // Only mark as SUCCESS after wallet is credited
      await this.helper.updateTransactionStatus(transactionId, TransactionStatus.SUCCESS);
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'apay', transaction.externalTransactionId, {
        paymentSystem: payload.payment_system,
        amount: payload.amount,
        currency: payload.currency,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process A-Pay deposit success: ${error.message}`);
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
      transaction.errorCode = 'APAY_FAILED';
      transaction.errorMessage = payload.message || 'Payment failed';
      await this.helper.saveTransaction(transaction);

      this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
        paymentSystem: payload.payment_system,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay deposit failed: ${transactionId}`);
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

      transaction.externalTransactionId = payload.order_id;

      // IMPORTANT: Commit the reserved funds BEFORE marking transaction as success
      // This ensures we don't mark transaction as success if fund commit fails
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        try {
          await this.helper.debitWalletAfterWithdrawal(transaction);
          this.logger.log(`Committed reserved funds for successful withdrawal: ${transactionId}`);
        } catch (commitError) {
          // Fund commit failed - do NOT mark transaction as success
          this.logger.error(
            `Failed to commit reserved funds for withdrawal ${transactionId}: ${commitError.message}`,
          );
          // Mark transaction as failed since we couldn't complete the wallet operation
          transaction.status = TransactionStatus.FAILED;
          transaction.errorCode = 'WALLET_COMMIT_FAILED';
          transaction.errorMessage = `Payment succeeded but wallet commit failed: ${commitError.message}`;
          await this.helper.saveTransaction(transaction);

          await this.helper.updateWebhookLog(
            webhookLog,
            WebhookStatus.FAILED,
            transactionId,
            commitError.message,
          );

          // Emit failed event for alerting - this is a critical issue requiring manual intervention
          this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
            paymentSystem: payload.payment_system,
            requiresManualIntervention: true,
          });

          return { success: false, error: commitError.message, transactionId };
        }
      }

      // Only mark as SUCCESS after funds are successfully committed
      transaction.status = TransactionStatus.SUCCESS;
      transaction.completedAt = new Date();
      await this.helper.saveTransaction(transaction);

      this.helper.emitSuccessEvent(transaction, 'apay', transaction.externalTransactionId, {
        paymentSystem: payload.payment_system,
        amount: payload.amount,
        currency: payload.currency,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay withdrawal success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process A-Pay withdrawal success: ${error.message}`);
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
      transaction.errorCode = 'APAY_WITHDRAWAL_FAILED';
      transaction.errorMessage = payload.message || 'Withdrawal failed';
      await this.helper.saveTransaction(transaction);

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

      this.helper.emitFailedEvent(transaction, 'apay', transaction.errorMessage, {
        paymentSystem: payload.payment_system,
      });

      await this.helper.updateWebhookLog(webhookLog, WebhookStatus.PROCESSED, transactionId);

      this.logger.log(`A-Pay withdrawal failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }
}
