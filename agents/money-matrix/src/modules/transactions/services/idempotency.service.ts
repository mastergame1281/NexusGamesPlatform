import { Injectable, Logger, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus } from '../entities/transaction.entity';
import { CreateTransactionDto } from '../dto/create-transaction.dto';
import { createHash } from 'crypto';

/**
 * Handles idempotency key generation and duplicate detection for transactions
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
  ) {}

  /**
   * Generate idempotency key from transaction data.
   * Uses external reference (provider reference ID) when available for deterministic dedup,
   * falling back to transaction attributes hash.
   */
  generateKey(dto: CreateTransactionDto): string {
    // Prefer external reference for deterministic idempotency
    const externalRef = dto.metadata?.externalReference || dto.metadata?.providerReferenceId;
    if (externalRef) {
      const keyData = {
        externalRef,
        userId: dto.userId,
        type: dto.type,
      };
      return createHash('sha256')
        .update(JSON.stringify(keyData))
        .digest('hex');
    }

    // Fallback: use transaction attributes with a 5-minute time bucket
    // to prevent permanent collisions for repeated same-amount transactions
    const timeBucket = Math.floor(Date.now() / (5 * 60 * 1000)); // 5-minute window
    const keyData = {
      userId: dto.userId,
      amount: dto.amount.toFixed(8),
      currency: dto.currency,
      paymentMethod: dto.paymentMethod,
      type: dto.type,
      timeBucket,
    };

    return createHash('sha256')
      .update(JSON.stringify(keyData))
      .digest('hex');
  }

  /**
   * Check if transaction with idempotency key exists
   */
  async checkByKey(idempotencyKey: string): Promise<Transaction | null> {
    return this.transactionRepo.findOne({
      where: { idempotencyKey },
    });
  }

  /**
   * Check for recent duplicate transactions (5-minute window)
   */
  async checkRecentDuplicate(dto: CreateTransactionDto): Promise<Transaction | null> {
    const windowStart = new Date();
    windowStart.setMinutes(windowStart.getMinutes() - 5);

    return this.transactionRepo
      .createQueryBuilder('t')
      .where('t.userId = :userId', { userId: dto.userId })
      .andWhere('t.amount = :amount', { amount: dto.amount.toString() })
      .andWhere('t.currency = :currency', { currency: dto.currency })
      .andWhere('t.paymentMethod = :paymentMethod', { paymentMethod: dto.paymentMethod })
      .andWhere('t.type = :type', { type: dto.type })
      .andWhere('t.createdAt >= :windowStart', { windowStart })
      .andWhere('t.status != :failed', { failed: TransactionStatus.FAILED })
      .orderBy('t.createdAt', 'DESC')
      .getOne();
  }

  /**
   * Validate and check for duplicates - throws if duplicate found
   */
  async validateOrGetExisting(
    dto: CreateTransactionDto,
    providedKey?: string,
  ): Promise<{ existing: Transaction | null; idempotencyKey: string }> {
    const idempotencyKey = providedKey || this.generateKey(dto);

    // Check for existing transaction with same key (only if still active)
    const existing = await this.checkByKey(idempotencyKey);
    if (existing) {
      // Don't return terminal transactions — player should be able to retry
      const terminalStatuses = [TransactionStatus.EXPIRED, TransactionStatus.FAILED, TransactionStatus.CANCELLED];
      if (terminalStatuses.includes(existing.status as TransactionStatus)) {
        this.logger.log(`Ignoring terminal transaction ${existing.id} (${existing.status}) for idempotency key, generating new key`);
        // Generate a new unique key so the retry doesn't hit the unique constraint
        const retryKey = idempotencyKey + '_retry_' + Date.now();
        return { existing: null, idempotencyKey: retryKey };
      } else {
        this.logger.log(`Returning existing transaction ${existing.id} for idempotency key`);
        return { existing, idempotencyKey };
      }
    }

    // Check for recent duplicates
    const recentDuplicate = await this.checkRecentDuplicate(dto);
    if (recentDuplicate) {
      throw new ConflictException({
        message: 'Potential duplicate transaction detected within the last 5 minutes',
        existingTransactionId: recentDuplicate.id,
        status: recentDuplicate.status,
        createdAt: recentDuplicate.createdAt,
      });
    }

    return { existing: null, idempotencyKey };
  }
}
