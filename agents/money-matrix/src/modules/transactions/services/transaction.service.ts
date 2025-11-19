import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionStatus } from '../entities/transaction.entity';
import { CreateTransactionDto, UpdateTransactionStatusDto } from '../dto/create-transaction.dto';
import { FraudService } from '@modules/fraud/services/fraud.service';
import { RoutingService } from '@modules/routing/services/routing.service';
import { ProviderService } from '@modules/providers/services/provider.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import Decimal from 'decimal.js';

@Injectable()
export class TransactionService {
  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly fraudService: FraudService,
    private readonly routingService: RoutingService,
    private readonly providerService: ProviderService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async createTransaction(dto: CreateTransactionDto): Promise<Transaction> {
    // Calculate fees
    const fee = await this.calculateFee(dto.amount, dto.paymentMethod);
    const netAmount = new Decimal(dto.amount).minus(fee).toString();

    const transaction = this.transactionRepo.create({
      userId: dto.userId,
      type: dto.type,
      amount: dto.amount.toString(),
      currency: dto.currency,
      fee: fee.toString(),
      netAmount,
      paymentMethod: dto.paymentMethod,
      paymentDetails: dto.paymentDetails,
      userIp: dto.userIp,
      userAgent: dto.userAgent,
      deviceFingerprint: dto.deviceFingerprint,
      metadata: dto.metadata,
      status: TransactionStatus.PENDING,
    });

    const saved = await this.transactionRepo.save(transaction);

    this.eventEmitter.emit('transaction.created', saved);

    return saved;
  }

  async processTransaction(transactionId: string): Promise<Transaction> {
    const transaction = await this.findById(transactionId);

    if (transaction.status !== TransactionStatus.PENDING) {
      throw new BadRequestException('Transaction already processed');
    }

    // Update status to processing
    await this.updateStatus(transactionId, TransactionStatus.PROCESSING);

    try {
      // 1. Fraud check
      const fraudCheck = await this.fraudService.checkTransaction(transaction);

      if (!fraudCheck.passed) {
        await this.updateStatus(transactionId, TransactionStatus.FAILED);
        transaction.errorMessage = 'Failed fraud check';
        transaction.fraudScore = fraudCheck.score;
        transaction.isFlagged = true;
        transaction.flaggedReason = fraudCheck.reason || 'Unknown reason';
        await this.transactionRepo.save(transaction);

        this.eventEmitter.emit('transaction.failed', transaction);
        return transaction;
      }

      // Update fraud score
      transaction.fraudScore = fraudCheck.score;
      await this.transactionRepo.save(transaction);

      // 2. Get best provider via routing engine
      const provider = await this.routingService.selectProvider(transaction);

      if (!provider) {
        throw new Error('No suitable provider found');
      }

      transaction.providerId = provider.id;
      await this.transactionRepo.save(transaction);

      // 3. Process with provider
      const result = await this.providerService.processPayment(transaction, provider);

      if (result.success) {
        transaction.status = TransactionStatus.SUCCESS;
        transaction.externalTransactionId = result.externalId || '';
        transaction.completedAt = new Date();
      } else {
        // Try cascading to next provider
        const cascadeResult = await this.cascadeToNextProvider(transaction);
        if (cascadeResult) {
          transaction.status = TransactionStatus.SUCCESS;
          transaction.externalTransactionId = cascadeResult.externalId || '';
          transaction.completedAt = new Date();
        } else {
          transaction.status = TransactionStatus.FAILED;
          transaction.errorCode = result.errorCode || 'UNKNOWN_ERROR';
          transaction.errorMessage = result.errorMessage || 'Unknown error occurred';
        }
      }

      transaction.processedAt = new Date();
      const updated = await this.transactionRepo.save(transaction);

      this.eventEmitter.emit(
        transaction.status === TransactionStatus.SUCCESS
          ? 'transaction.success'
          : 'transaction.failed',
        updated
      );

      return updated;
    } catch (error) {
      await this.updateStatus(transactionId, TransactionStatus.FAILED);
      transaction.errorMessage = error.message;
      await this.transactionRepo.save(transaction);

      this.eventEmitter.emit('transaction.failed', transaction);
      throw error;
    }
  }

  private async cascadeToNextProvider(transaction: Transaction): Promise<any> {
    const alternativeProviders = await this.routingService.getCascadeProviders(transaction);

    for (const provider of alternativeProviders) {
      try {
        const result = await this.providerService.processPayment(transaction, provider);
        if (result.success) {
          transaction.providerId = provider.id;
          return result;
        }
      } catch (error) {
        continue;
      }
    }

    return null;
  }

  async updateStatus(transactionId: string, status: TransactionStatus): Promise<void> {
    await this.transactionRepo.update(transactionId, { status });
  }

  async findById(id: string): Promise<Transaction> {
    const transaction = await this.transactionRepo.findOne({
      where: { id },
      relations: ['provider']
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    return transaction;
  }

  async findAll(limit = 50, offset = 0): Promise<{ transactions: Transaction[]; total: number }> {
    const [transactions, total] = await this.transactionRepo.findAndCount({
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
      relations: ['provider']
    });

    return { transactions, total };
  }

  async findByUserId(userId: string, limit = 50): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      relations: ['provider']
    });
  }

  async getUserTransactionStats(userId: string): Promise<any> {
    const transactions = await this.findByUserId(userId, 1000);

    const totalDeposits = transactions
      .filter(t => t.type === 'deposit' && t.status === TransactionStatus.SUCCESS)
      .reduce((sum, t) => sum.plus(t.amount), new Decimal(0));

    const totalWithdrawals = transactions
      .filter(t => t.type === 'withdrawal' && t.status === TransactionStatus.SUCCESS)
      .reduce((sum, t) => sum.plus(t.amount), new Decimal(0));

    return {
      totalDeposits: totalDeposits.toString(),
      totalWithdrawals: totalWithdrawals.toString(),
      netBalance: totalDeposits.minus(totalWithdrawals).toString(),
      transactionCount: transactions.length,
      successRate: transactions.filter(t => t.status === TransactionStatus.SUCCESS).length / transactions.length
    };
  }

  private async calculateFee(amount: number, paymentMethod: string): Promise<Decimal> {
    // Simple fee calculation - can be made more complex
    const feePercent = 0.029; // 2.9%
    const feeFixed = 0.30;

    return new Decimal(amount).times(feePercent).plus(feeFixed);
  }
}
