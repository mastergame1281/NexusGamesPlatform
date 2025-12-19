import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { createHash } from 'crypto';

export interface IdempotencyResult {
  isNew: boolean;
  existingTransaction?: Transaction;
}

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
  ) {}

  /**
   * Generate an idempotency key from transaction parameters
   */
  generateKey(
    userId: string,
    amount: number,
    currency: string,
    paymentMethod: string,
    type: string,
    additionalData?: Record<string, any>,
  ): string {
    const keyData = {
      userId,
      amount: amount.toFixed(8),
      currency,
      paymentMethod,
      type,
      ...additionalData,
    };

    return createHash('sha256')
      .update(JSON.stringify(keyData))
      .digest('hex');
  }

  /**
   * Check if a transaction with the given idempotency key already exists
   */
  async checkIdempotency(idempotencyKey: string): Promise<IdempotencyResult> {
    if (!idempotencyKey) {
      return { isNew: true };
    }

    const existing = await this.transactionRepo.findOne({
      where: { idempotencyKey },
    });

    if (existing) {
      this.logger.log(`Found existing transaction for idempotency key: ${idempotencyKey}`);
      return {
        isNew: false,
        existingTransaction: existing,
      };
    }

    return { isNew: true };
  }

  /**
   * Check and throw if duplicate
   */
  async ensureUnique(idempotencyKey: string): Promise<void> {
    const result = await this.checkIdempotency(idempotencyKey);

    if (!result.isNew) {
      throw new ConflictException({
        message: 'Duplicate transaction detected',
        existingTransactionId: result.existingTransaction?.id,
        status: result.existingTransaction?.status,
      });
    }
  }

  /**
   * Time-window based idempotency check
   * Prevents duplicate transactions within a time window (e.g., 5 minutes)
   */
  async checkRecentDuplicate(
    userId: string,
    amount: number,
    currency: string,
    paymentMethod: string,
    type: string,
    windowMinutes: number = 5,
  ): Promise<IdempotencyResult> {
    const windowStart = new Date();
    windowStart.setMinutes(windowStart.getMinutes() - windowMinutes);

    const existing = await this.transactionRepo
      .createQueryBuilder('t')
      .where('t.user_id = :userId', { userId })
      .andWhere('t.amount = :amount', { amount: amount.toString() })
      .andWhere('t.currency = :currency', { currency })
      .andWhere('t.payment_method = :paymentMethod', { paymentMethod })
      .andWhere('t.type = :type', { type })
      .andWhere('t.created_at >= :windowStart', { windowStart })
      .orderBy('t.created_at', 'DESC')
      .getOne();

    if (existing) {
      this.logger.warn(
        `Potential duplicate transaction detected for user ${userId}: ` +
        `${amount} ${currency} via ${paymentMethod}`,
      );
      return {
        isNew: false,
        existingTransaction: existing,
      };
    }

    return { isNew: true };
  }
}
