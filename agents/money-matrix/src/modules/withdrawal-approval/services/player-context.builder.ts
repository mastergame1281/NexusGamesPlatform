import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transaction, TransactionType } from '@modules/transactions/entities/transaction.entity';
import { KYCVerification, KYCLevel } from '@modules/compliance/entities/kyc-verification.entity';
import { FraudCheck } from '@modules/fraud/entities/fraud-check.entity';
import Decimal from 'decimal.js';

export interface PlayerContext {
  userId: string;
  tenantId: string;
  kycLevel: KYCLevel | null;
  kycStatus: string | null;
  accountAgeDays: number;
  fraudScore: number;
  totalWithdrawals: number;
  totalWithdrawalAmount: Decimal;
  dailyWithdrawalAmount: Decimal;
  weeklyWithdrawalAmount: Decimal;
  dailyWithdrawalCount: number;
  weeklyWithdrawalCount: number;
  lastWithdrawalDate: Date | null;
  country: string | null;
}

/**
 * Builds player context from transaction and related data
 * Used for rule evaluation in the approval engine
 */
@Injectable()
export class PlayerContextBuilder {
  private readonly logger = new Logger(PlayerContextBuilder.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(KYCVerification)
    private readonly kycRepo: Repository<KYCVerification>,
    @InjectRepository(FraudCheck)
    private readonly fraudCheckRepo: Repository<FraudCheck>,
  ) {}

  /**
   * Build complete player context for a transaction
   */
  async build(transaction: Transaction): Promise<PlayerContext> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Fetch data in parallel for better performance
    const [kyc, fraudCheck, allWithdrawals] = await Promise.all([
      this.getKycVerification(transaction.userId),
      this.getFraudCheck(transaction.id),
      this.getHistoricalWithdrawals(transaction.userId),
    ]);

    // Filter withdrawals by time period
    const dailyWithdrawals = allWithdrawals.filter(t => t.createdAt >= oneDayAgo);
    const weeklyWithdrawals = allWithdrawals.filter(t => t.createdAt >= oneWeekAgo);

    // Calculate totals
    const totalAmount = this.sumAmounts(allWithdrawals);
    const dailyAmount = this.sumAmounts(dailyWithdrawals);
    const weeklyAmount = this.sumAmounts(weeklyWithdrawals);

    // Calculate account age
    const accountAgeDays = this.calculateAccountAge(allWithdrawals, now);

    return {
      userId: transaction.userId,
      tenantId: transaction.tenantId,
      kycLevel: kyc?.level || null,
      kycStatus: kyc?.status || null,
      accountAgeDays,
      fraudScore: fraudCheck?.riskScore || transaction.fraudScore || 0,
      totalWithdrawals: allWithdrawals.length,
      totalWithdrawalAmount: totalAmount,
      dailyWithdrawalAmount: dailyAmount.plus(transaction.amount),
      weeklyWithdrawalAmount: weeklyAmount.plus(transaction.amount),
      dailyWithdrawalCount: dailyWithdrawals.length + 1,
      weeklyWithdrawalCount: weeklyWithdrawals.length + 1,
      lastWithdrawalDate: allWithdrawals[0]?.createdAt || null,
      country: kyc?.address?.country || null,
    };
  }

  private async getKycVerification(userId: string): Promise<KYCVerification | null> {
    return this.kycRepo.findOne({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  private async getFraudCheck(transactionId: string): Promise<FraudCheck | null> {
    return this.fraudCheckRepo.findOne({
      where: { transactionId },
      order: { createdAt: 'DESC' },
    });
  }

  private async getHistoricalWithdrawals(userId: string): Promise<Transaction[]> {
    return this.transactionRepo.find({
      where: {
        userId,
        type: TransactionType.WITHDRAWAL,
      },
      order: { createdAt: 'DESC' },
    });
  }

  private sumAmounts(transactions: Transaction[]): Decimal {
    return transactions.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );
  }

  private calculateAccountAge(withdrawals: Transaction[], now: Date): number {
    const firstTransaction = withdrawals[withdrawals.length - 1];
    if (!firstTransaction) {
      return 0;
    }
    return Math.floor(
      (now.getTime() - firstTransaction.createdAt.getTime()) / (24 * 60 * 60 * 1000)
    );
  }
}
