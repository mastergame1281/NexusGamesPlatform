import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WebhookLog, WebhookStatus } from '../entities/webhook-log.entity';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';

export interface WebhookProcessingResult {
  success: boolean;
  transactionId?: string;
  error?: string;
  action?: string;
}

@Injectable()
export class WebhookProcessorService {
  private readonly logger = new Logger(WebhookProcessorService.name);

  constructor(
    @InjectRepository(WebhookLog)
    private readonly webhookLogRepo: Repository<WebhookLog>,
    private readonly transactionService: TransactionService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Process Stripe webhook event
   */
  async processStripe(
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.type;

    this.logger.log(`Processing Stripe webhook: ${eventType}`);

    switch (eventType) {
      case 'payment_intent.succeeded':
        return this.handleStripePaymentSucceeded(webhookLog, payload.data.object);

      case 'payment_intent.payment_failed':
        return this.handleStripePaymentFailed(webhookLog, payload.data.object);

      case 'charge.refunded':
        return this.handleStripeRefund(webhookLog, payload.data.object);

      case 'payout.paid':
        return this.handleStripePayoutPaid(webhookLog, payload.data.object);

      case 'payout.failed':
        return this.handleStripePayoutFailed(webhookLog, payload.data.object);

      default:
        this.logger.log(`Unhandled Stripe event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  /**
   * Process PayPal webhook event
   */
  async processPayPal(
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.event_type;

    this.logger.log(`Processing PayPal webhook: ${eventType}`);

    switch (eventType) {
      case 'PAYMENT.CAPTURE.COMPLETED':
        return this.handlePayPalCaptureCompleted(webhookLog, payload.resource);

      case 'PAYMENT.CAPTURE.DENIED':
        return this.handlePayPalCaptureDenied(webhookLog, payload.resource);

      case 'PAYMENT.CAPTURE.REFUNDED':
        return this.handlePayPalRefund(webhookLog, payload.resource);

      default:
        this.logger.log(`Unhandled PayPal event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  /**
   * Process Crypto provider webhook event
   */
  async processCrypto(
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const eventType = payload.type || payload.event;

    this.logger.log(`Processing Crypto webhook: ${eventType}`);

    switch (eventType) {
      case 'charge:confirmed':
      case 'payment.confirmed':
        return this.handleCryptoPaymentConfirmed(webhookLog, payload);

      case 'charge:failed':
      case 'payment.failed':
        return this.handleCryptoPaymentFailed(webhookLog, payload);

      default:
        this.logger.log(`Unhandled Crypto event type: ${eventType}`);
        return { success: true, action: 'ignored' };
    }
  }

  /**
   * Handle Stripe payment success
   */
  private async handleStripePaymentSucceeded(
    webhookLog: WebhookLog,
    paymentIntent: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = paymentIntent.metadata?.transactionId;

    if (!transactionId) {
      return { success: false, error: 'No transactionId in metadata' };
    }

    try {
      const transaction = await this.transactionService.findById(transactionId);

      if (transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      // Update transaction status
      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      // Update with external ID
      transaction.externalTransactionId = paymentIntent.id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      // Credit wallet in Gammatrix Core
      if (transaction.type === 'deposit') {
        await this.creditWalletAfterDeposit(transaction);
      }

      // Emit event for Kafka
      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'stripe',
        externalId: paymentIntent.id,
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Stripe payment: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Stripe payment failure
   */
  private async handleStripePaymentFailed(
    webhookLog: WebhookLog,
    paymentIntent: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = paymentIntent.metadata?.transactionId;

    if (!transactionId) {
      return { success: false, error: 'No transactionId in metadata' };
    }

    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.transactionService.findById(transactionId);
      transaction.errorCode = paymentIntent.last_payment_error?.code || 'UNKNOWN';
      transaction.errorMessage =
        paymentIntent.last_payment_error?.message || 'Payment failed';
      await this.transactionService['transactionRepo'].save(transaction);

      this.eventEmitter.emit('transaction.webhook.failed', {
        transaction,
        provider: 'stripe',
        reason: transaction.errorMessage,
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Stripe refund
   */
  private async handleStripeRefund(
    webhookLog: WebhookLog,
    charge: any,
  ): Promise<WebhookProcessingResult> {
    // Handle refund webhook
    this.logger.log(`Processing Stripe refund for charge: ${charge.id}`);
    return { success: true, action: 'refund_processed' };
  }

  /**
   * Handle Stripe payout success (withdrawals)
   */
  private async handleStripePayoutPaid(
    webhookLog: WebhookLog,
    payout: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payout.metadata?.transactionId;

    if (!transactionId) {
      return { success: true, action: 'no_transaction_linked' };
    }

    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      const transaction = await this.transactionService.findById(transactionId);
      transaction.externalTransactionId = payout.id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'stripe',
        externalId: payout.id,
      });

      return { success: true, transactionId, action: 'payout_completed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Handle Stripe payout failure
   */
  private async handleStripePayoutFailed(
    webhookLog: WebhookLog,
    payout: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payout.metadata?.transactionId;

    if (!transactionId) {
      return { success: true, action: 'no_transaction_linked' };
    }

    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);

      // Release reserved funds back to user
      const transaction = await this.transactionService.findById(transactionId);
      if (transaction.type === 'withdrawal') {
        await this.gammatrixClient.releaseFunds(
          transaction.metadata?.walletId,
          parseFloat(transaction.amount),
        );
      }

      return { success: true, transactionId, action: 'payout_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Handle PayPal capture completed
   */
  private async handlePayPalCaptureCompleted(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = resource.custom_id;

    if (!transactionId) {
      return { success: false, error: 'No custom_id (transactionId) in resource' };
    }

    try {
      const transaction = await this.transactionService.findById(transactionId);

      if (transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = resource.id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      if (transaction.type === 'deposit') {
        await this.creditWalletAfterDeposit(transaction);
      }

      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'paypal',
        externalId: resource.id,
      });

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle PayPal capture denied
   */
  private async handlePayPalCaptureDenied(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = resource.custom_id;

    if (!transactionId) {
      return { success: false, error: 'No custom_id (transactionId) in resource' };
    }

    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Handle PayPal refund
   */
  private async handlePayPalRefund(
    webhookLog: WebhookLog,
    resource: any,
  ): Promise<WebhookProcessingResult> {
    this.logger.log(`Processing PayPal refund: ${resource.id}`);
    return { success: true, action: 'refund_processed' };
  }

  /**
   * Handle Crypto payment confirmed
   */
  private async handleCryptoPaymentConfirmed(
    webhookLog: WebhookLog,
    payload: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payload.metadata?.transactionId || payload.order_id;

    if (!transactionId) {
      return { success: false, error: 'No transactionId in payload' };
    }

    try {
      const transaction = await this.transactionService.findById(transactionId);

      if (transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.id || payload.charge_id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      if (transaction.type === 'deposit') {
        await this.creditWalletAfterDeposit(transaction);
      }

      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'crypto',
        externalId: transaction.externalTransactionId,
      });

      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Crypto payment failed
   */
  private async handleCryptoPaymentFailed(
    webhookLog: WebhookLog,
    payload: any,
  ): Promise<WebhookProcessingResult> {
    const transactionId = payload.metadata?.transactionId || payload.order_id;

    if (!transactionId) {
      return { success: false, error: 'No transactionId in payload' };
    }

    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  /**
   * Process Pay2Local webhook event
   * Handles both deposit (TXN_) and withdrawal (WD_) transactions
   */
  async processPay2Local(
    webhookLog: WebhookLog,
  ): Promise<WebhookProcessingResult> {
    const { payload } = webhookLog;
    const status = payload.status || payload.request_status;

    this.logger.log(`Processing Pay2Local webhook: status=${status}`);

    // Extract transaction ID from merchant_payment_id
    // Format: TXN_<uuid> for deposits, WD_<uuid> for withdrawals
    const merchantPaymentId = payload.merchant_payment_id;
    let transactionId: string | undefined;
    let isWithdrawal = false;

    if (merchantPaymentId?.startsWith('TXN_')) {
      transactionId = merchantPaymentId.substring(4);
    } else if (merchantPaymentId?.startsWith('WD_')) {
      transactionId = merchantPaymentId.substring(3);
      isWithdrawal = true;
    }

    if (!transactionId) {
      this.logger.warn(`Pay2Local webhook: could not extract transactionId from ${merchantPaymentId}`);
      return { success: false, error: 'Could not extract transactionId' };
    }

    // Handle based on status
    if (status === 'Success' || status === 'Completed' || status === 'Approved') {
      if (isWithdrawal) {
        return this.handlePay2LocalWithdrawalSuccess(webhookLog, payload, transactionId);
      }
      return this.handlePay2LocalSuccess(webhookLog, payload, transactionId);
    } else if (status === 'Failed' || status === 'Cancelled' || status === 'Rejected') {
      if (isWithdrawal) {
        return this.handlePay2LocalWithdrawalFailed(webhookLog, payload, transactionId);
      }
      return this.handlePay2LocalFailed(webhookLog, payload, transactionId);
    } else if (status === 'Pending') {
      this.logger.log(`Pay2Local: transaction ${transactionId} still pending`);
      return { success: true, action: 'pending', transactionId };
    } else {
      this.logger.log(`Pay2Local: unhandled status ${status}`);
      return { success: true, action: 'ignored', transactionId };
    }
  }

  /**
   * Handle Pay2Local payment success
   */
  private async handlePay2LocalSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.transactionService.findById(transactionId);

      if (transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.request_id || payload.transaction_id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      if (transaction.type === 'deposit') {
        await this.creditWalletAfterDeposit(transaction);
      }

      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'pay2local',
        externalId: transaction.externalTransactionId,
        bankType: payload.bank_type,
        paidAmount: payload.paid_amount,
        senderNumber: payload.sender_number,
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      this.logger.log(`Pay2Local deposit success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Pay2Local success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Pay2Local payment failed
   */
  private async handlePay2LocalFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.transactionService.findById(transactionId);
      transaction.errorCode = 'PAY2LOCAL_FAILED';
      transaction.errorMessage = payload.message || 'Payment failed';
      await this.transactionService['transactionRepo'].save(transaction);

      this.eventEmitter.emit('transaction.webhook.failed', {
        transaction,
        provider: 'pay2local',
        reason: transaction.errorMessage,
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      this.logger.log(`Pay2Local deposit failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Pay2Local withdrawal success
   */
  private async handlePay2LocalWithdrawalSuccess(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      const transaction = await this.transactionService.findById(transactionId);

      if (transaction.status === TransactionStatus.SUCCESS) {
        return { success: true, action: 'already_processed', transactionId };
      }

      await this.transactionService.updateStatus(transactionId, TransactionStatus.SUCCESS);

      transaction.externalTransactionId = payload.request_id || payload.transaction_id;
      transaction.completedAt = new Date();
      await this.transactionService['transactionRepo'].save(transaction);

      // For withdrawals, funds were already reserved, now confirm the deduction
      // The wallet was debited when withdrawal was initiated, no further action needed

      this.eventEmitter.emit('transaction.webhook.success', {
        transaction,
        provider: 'pay2local',
        externalId: transaction.externalTransactionId,
        bankType: payload.bank_type,
        requestType: 'Withdraw',
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      this.logger.log(`Pay2Local withdrawal success: ${transactionId}`);
      return { success: true, transactionId, action: 'completed' };
    } catch (error) {
      this.logger.error(`Failed to process Pay2Local withdrawal success: ${error.message}`);
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Handle Pay2Local withdrawal failed
   * Release reserved funds back to user's wallet
   */
  private async handlePay2LocalWithdrawalFailed(
    webhookLog: WebhookLog,
    payload: any,
    transactionId: string,
  ): Promise<WebhookProcessingResult> {
    try {
      await this.transactionService.updateStatus(transactionId, TransactionStatus.FAILED);

      const transaction = await this.transactionService.findById(transactionId);
      transaction.errorCode = 'PAY2LOCAL_WITHDRAWAL_FAILED';
      transaction.errorMessage = payload.message || payload.notes || 'Withdrawal failed';
      await this.transactionService['transactionRepo'].save(transaction);

      // Release reserved funds back to user's wallet
      if (transaction.metadata?.fundsReserved && transaction.metadata?.walletId) {
        try {
          await this.gammatrixClient.releaseFunds(
            transaction.metadata.walletId,
            parseFloat(transaction.amount),
          );
          this.logger.log(`Released funds for failed withdrawal: ${transactionId}`);
        } catch (releaseError) {
          this.logger.error(`Failed to release funds for ${transactionId}: ${releaseError.message}`);
        }
      }

      this.eventEmitter.emit('transaction.webhook.failed', {
        transaction,
        provider: 'pay2local',
        reason: transaction.errorMessage,
        requestType: 'Withdraw',
      });

      webhookLog.relatedTransactionId = transactionId;
      webhookLog.status = WebhookStatus.PROCESSED;
      webhookLog.processedAt = new Date();
      await this.webhookLogRepo.save(webhookLog);

      this.logger.log(`Pay2Local withdrawal failed: ${transactionId}`);
      return { success: true, transactionId, action: 'marked_failed' };
    } catch (error) {
      return { success: false, error: error.message, transactionId };
    }
  }

  /**
   * Credit wallet after successful deposit
   */
  private async creditWalletAfterDeposit(transaction: any): Promise<void> {
    const walletId = transaction.metadata?.walletId;

    if (!walletId) {
      this.logger.warn(`No walletId in transaction ${transaction.id} metadata`);

      // Try to find wallet by userId
      const wallets = await this.gammatrixClient.getPlayerWallets(transaction.userId);
      const wallet = wallets.find(
        (w) => w.currency === transaction.currency && w.walletType === 'REAL_MONEY',
      );

      if (!wallet) {
        throw new Error(`No wallet found for user ${transaction.userId}`);
      }

      await this.gammatrixClient.creditWallet(wallet.id, parseFloat(transaction.netAmount), {
        transactionId: transaction.id,
        source: 'DEPOSIT',
        providerCode: transaction.provider?.code || 'unknown',
        externalTransactionId: transaction.externalTransactionId,
        description: `Deposit via ${transaction.paymentMethod}`,
      });
    } else {
      await this.gammatrixClient.creditWallet(walletId, parseFloat(transaction.netAmount), {
        transactionId: transaction.id,
        source: 'DEPOSIT',
        providerCode: transaction.provider?.code || 'unknown',
        externalTransactionId: transaction.externalTransactionId,
        description: `Deposit via ${transaction.paymentMethod}`,
      });
    }

    this.logger.log(
      `Credited wallet for transaction ${transaction.id}, amount: ${transaction.netAmount}`,
    );
  }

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
      switch (providerCode.toLowerCase()) {
        case 'stripe':
          result = await this.processStripe(webhookLog);
          break;
        case 'paypal':
          result = await this.processPayPal(webhookLog);
          break;
        case 'crypto':
          result = await this.processCrypto(webhookLog);
          break;
        case 'pay2local':
          result = await this.processPay2Local(webhookLog);
          break;
        default:
          result = { success: false, error: `Unknown provider: ${providerCode}` };
      }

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
}
