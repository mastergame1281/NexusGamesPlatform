import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Transaction, TransactionStatus, TransactionType } from '../entities/transaction.entity';
import { ProviderService } from '@modules/providers/services/provider.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';

/**
 * Handles refund operations for transactions
 */
@Injectable()
export class TransactionRefundService {
  private readonly logger = new Logger(TransactionRefundService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly providerService: ProviderService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  /**
   * Refund a completed transaction (full or partial)
   */
  async refund(
    transaction: Transaction,
    amount?: number,
    reason?: string,
    tenantId?: string,
  ): Promise<Transaction> {
    // Validate transaction can be refunded
    this.validateRefundable(transaction);

    // Check for existing refund
    await this.checkExistingRefund(transaction.id);

    const refundAmount = amount || parseFloat(transaction.netAmount);
    this.validateRefundAmount(refundAmount, parseFloat(transaction.netAmount));

    const effectiveTenantId = tenantId || transaction.metadata?.tenantId || 'default';
    const walletId = transaction.metadata?.walletId;

    // Create refund transaction
    const refundTransaction = await this.createRefundTransaction(
      transaction,
      refundAmount,
      effectiveTenantId,
      walletId,
      reason,
    );

    try {
      // Process refund with provider FIRST before touching the wallet
      const result = await this.processWithProvider(transaction, refundAmount);

      if (result.success) {
        // Provider confirmed - now debit the wallet
        if (walletId) {
          await this.debitWalletForRefund(walletId, refundAmount, refundTransaction.id, transaction.id);
        }
        await this.handleSuccessfulRefund(refundTransaction, transaction, result, refundAmount, reason);
      } else {
        // Provider rejected - no wallet operation needed since we didn't debit yet
        refundTransaction.status = TransactionStatus.FAILED;
        refundTransaction.errorCode = result.errorCode || 'REFUND_FAILED';
        refundTransaction.errorMessage = result.errorMessage || 'Refund processing failed';
      }

      refundTransaction.processedAt = new Date();
      await this.transactionRepo.save(refundTransaction);

      this.logger.log(
        `Refund ${refundTransaction.id} for transaction ${transaction.id}: ${refundTransaction.status}`,
      );

      this.eventEmitter.emit('transaction.refund', refundTransaction);

      return refundTransaction;
    } catch (error) {
      this.logger.error(`Refund processing failed: ${error.message}`, error.stack);

      refundTransaction.status = TransactionStatus.FAILED;
      refundTransaction.errorCode = 'PROCESSING_ERROR';
      refundTransaction.errorMessage = error.message;
      await this.transactionRepo.save(refundTransaction);

      throw error;
    }
  }

  private validateRefundable(transaction: Transaction): void {
    if (transaction.status !== TransactionStatus.SUCCESS) {
      throw new BadRequestException('Only successful transactions can be refunded');
    }

    if (transaction.type !== TransactionType.DEPOSIT) {
      throw new BadRequestException('Only deposit transactions can be refunded');
    }
  }

  private async checkExistingRefund(transactionId: string): Promise<void> {
    const existingRefund = await this.transactionRepo.findOne({
      where: {
        metadata: { originalTransactionId: transactionId } as any,
        type: TransactionType.REFUND,
      },
    });

    if (existingRefund) {
      throw new BadRequestException('Transaction has already been refunded');
    }
  }

  private validateRefundAmount(refundAmount: number, maxRefundable: number): void {
    if (refundAmount > maxRefundable) {
      throw new BadRequestException(
        `Refund amount cannot exceed original amount of ${maxRefundable}`,
      );
    }
  }

  private async createRefundTransaction(
    original: Transaction,
    refundAmount: number,
    tenantId: string,
    walletId: string | undefined,
    reason?: string,
  ): Promise<Transaction> {
    const refundTransaction = this.transactionRepo.create({
      userId: original.userId,
      type: TransactionType.REFUND,
      amount: refundAmount.toString(),
      currency: original.currency,
      fee: '0',
      netAmount: refundAmount.toString(),
      paymentMethod: original.paymentMethod,
      providerId: original.providerId,
      status: TransactionStatus.PROCESSING,
      metadata: {
        originalTransactionId: original.id,
        reason: reason || 'Customer refund request',
        tenantId,
        walletId,
      },
    });

    return this.transactionRepo.save(refundTransaction);
  }

  private async debitWalletForRefund(
    walletId: string,
    amount: number,
    refundTransactionId: string,
    originalTransactionId: string,
  ): Promise<void> {
    await this.gammatrixClient.debitWallet(walletId, amount, {
      transactionId: refundTransactionId,
      source: 'REFUND',
      description: `Refund for transaction ${originalTransactionId}`,
    });
  }

  private async processWithProvider(
    transaction: Transaction,
    refundAmount: number,
  ): Promise<{ success: boolean; externalId?: string; errorCode?: string; errorMessage?: string }> {
    const provider = await this.providerService.getProviderById(transaction.providerId);
    return this.providerService.processRefund(transaction, provider, refundAmount);
  }

  private async handleSuccessfulRefund(
    refundTransaction: Transaction,
    originalTransaction: Transaction,
    result: { externalId?: string },
    refundAmount: number,
    reason?: string,
  ): Promise<void> {
    refundTransaction.status = TransactionStatus.SUCCESS;
    refundTransaction.externalTransactionId = result.externalId || '';
    refundTransaction.completedAt = new Date();

    // Mark original transaction as refunded
    originalTransaction.metadata = {
      ...originalTransaction.metadata,
      refunded: true,
      refundTransactionId: refundTransaction.id,
      refundAmount,
      refundReason: reason,
    };
    await this.transactionRepo.save(originalTransaction);
  }

  private async handleFailedRefund(
    refundTransaction: Transaction,
    walletId: string | undefined,
    refundAmount: number,
    result: { errorCode?: string; errorMessage?: string },
  ): Promise<void> {
    // Refund failed - re-credit wallet
    if (walletId) {
      await this.gammatrixClient.creditWallet(walletId, refundAmount, {
        transactionId: refundTransaction.id,
        source: 'REFUND_REVERSAL',
        description: 'Refund failed - reverting debit',
      });
    }

    refundTransaction.status = TransactionStatus.FAILED;
    refundTransaction.errorCode = result.errorCode || 'REFUND_FAILED';
    refundTransaction.errorMessage = result.errorMessage || 'Refund processing failed';
  }
}
