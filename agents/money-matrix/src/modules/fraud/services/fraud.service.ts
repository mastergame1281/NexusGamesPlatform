import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { FraudCheck, FraudCheckResult } from '../entities/fraud-check.entity';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { ConfigService } from '@nestjs/config';
import Decimal from 'decimal.js';

interface FraudCheckResponse {
  passed: boolean;
  score: number;
  reason?: string;
  requiresReview: boolean;
}

@Injectable()
export class FraudService {
  private readonly fraudScoreThreshold: number;
  private readonly maxTransactionsPerHour: number;
  private readonly maxAmountPerDay: number;

  constructor(
    @InjectRepository(FraudCheck)
    private readonly fraudCheckRepo: Repository<FraudCheck>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly configService: ConfigService,
  ) {
    this.fraudScoreThreshold = this.configService.get('FRAUD_SCORE_THRESHOLD', 75);
    this.maxTransactionsPerHour = this.configService.get('MAX_TRANSACTIONS_PER_HOUR', 10);
    this.maxAmountPerDay = this.configService.get('MAX_AMOUNT_PER_DAY', 10000);
  }

  async checkTransaction(transaction: Transaction): Promise<FraudCheckResponse> {
    const checks = {
      velocityCheck: await this.velocityCheck(transaction),
      deviceFingerprint: await this.deviceFingerprintCheck(transaction),
      ipAnalysis: await this.ipAnalysisCheck(transaction),
      behavioralAnalysis: await this.behavioralAnalysisCheck(transaction),
      blacklistCheck: await this.blacklistCheck(transaction),
      amountAnalysis: await this.amountAnalysisCheck(transaction),
    };

    // Calculate weighted score
    const totalScore = (
      checks.velocityCheck.score * 0.25 +
      checks.deviceFingerprint.score * 0.15 +
      checks.ipAnalysis.score * 0.20 +
      checks.behavioralAnalysis.score * 0.20 +
      checks.blacklistCheck.score * 0.10 +
      checks.amountAnalysis.score * 0.10
    );

    const allPassed = Object.values(checks).every(c => c.passed);
    const requiresReview = totalScore >= 50 && totalScore < this.fraudScoreThreshold;

    const fraudCheck = this.fraudCheckRepo.create({
      transactionId: transaction.id,
      userId: transaction.userId,
      riskScore: Math.round(totalScore),
      result: allPassed && totalScore < this.fraudScoreThreshold
        ? FraudCheckResult.PASS
        : requiresReview
        ? FraudCheckResult.REVIEW
        : FraudCheckResult.FAIL,
      checks,
      flags: Object.entries(checks)
        .filter(([_, check]) => !check.passed)
        .map(([name]) => name),
      deviceData: {
        fingerprint: transaction.deviceFingerprint,
        os: 'Unknown',
        browser: 'Unknown',
        ipAddress: transaction.userIp,
        location: null,
      },
      reviewRequired: requiresReview,
    });

    await this.fraudCheckRepo.save(fraudCheck);

    return {
      passed: allPassed && totalScore < this.fraudScoreThreshold,
      score: Math.round(totalScore),
      reason: !allPassed ? 'Failed one or more fraud checks' : undefined,
      requiresReview,
    };
  }

  private async velocityCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const recentTransactions = await this.transactionRepo.count({
      where: {
        userId: transaction.userId,
        createdAt: Between(oneHourAgo, new Date()),
      },
    });

    const dailyTransactions = await this.transactionRepo.find({
      where: {
        userId: transaction.userId,
        createdAt: Between(oneDayAgo, new Date()),
      },
    });

    const dailyAmount = dailyTransactions.reduce(
      (sum, t) => sum.plus(t.amount),
      new Decimal(0)
    );

    const hourlyViolation = recentTransactions >= this.maxTransactionsPerHour;
    const dailyViolation = dailyAmount.toNumber() >= this.maxAmountPerDay;

    const score = (hourlyViolation ? 50 : 0) + (dailyViolation ? 50 : 0);

    return {
      passed: !hourlyViolation && !dailyViolation,
      score,
      details: {
        hourlyTransactions: recentTransactions,
        dailyAmount: dailyAmount.toString(),
        hourlyLimit: this.maxTransactionsPerHour,
        dailyLimit: this.maxAmountPerDay,
      },
    };
  }

  private async deviceFingerprintCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    if (!transaction.deviceFingerprint) {
      return { passed: true, score: 10, details: { reason: 'No fingerprint provided' } };
    }

    // Check if device has been used for failed transactions
    const failedTransactions = await this.transactionRepo.count({
      where: {
        deviceFingerprint: transaction.deviceFingerprint,
        status: TransactionStatus.FAILED,
      },
    });

    const score = Math.min(failedTransactions * 10, 100);

    return {
      passed: failedTransactions < 3,
      score,
      details: { failedTransactions },
    };
  }

  private async ipAnalysisCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    if (!transaction.userIp) {
      return { passed: true, score: 5, details: { reason: 'No IP provided' } };
    }

    // Simple IP reputation check (in production, use external service)
    const isPrivateIP = transaction.userIp.startsWith('192.168.') ||
                        transaction.userIp.startsWith('10.') ||
                        transaction.userIp === '127.0.0.1';

    const isTor = false; // Would check against Tor exit node list
    const isProxy = false; // Would check against known proxy IPs

    const score = (isTor ? 50 : 0) + (isProxy ? 30 : 0) + (isPrivateIP ? 10 : 0);

    return {
      passed: !isTor && !isProxy,
      score,
      details: { isTor, isProxy, isPrivateIP },
    };
  }

  private async behavioralAnalysisCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    const userTransactions = await this.transactionRepo.find({
      where: { userId: transaction.userId },
      order: { createdAt: 'DESC' },
      take: 10,
    });

    if (userTransactions.length < 3) {
      return { passed: true, score: 5, details: { reason: 'Insufficient history' } };
    }

    const avgAmount = userTransactions
      .reduce((sum, t) => sum.plus(t.amount), new Decimal(0))
      .div(userTransactions.length);

    const currentAmount = new Decimal(transaction.amount);
    const deviation = currentAmount.minus(avgAmount).div(avgAmount).abs();

    // Flag if amount is >300% of average
    const isAnomalous = deviation.toNumber() > 3;

    return {
      passed: !isAnomalous,
      score: isAnomalous ? 70 : Math.min(deviation.times(20).toNumber(), 50),
      details: { avgAmount: avgAmount.toString(), deviation: deviation.toString() },
    };
  }

  private async blacklistCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    // In production, check against blacklist database
    const isBlacklisted = false;

    return {
      passed: !isBlacklisted,
      score: isBlacklisted ? 100 : 0,
      details: { isBlacklisted },
    };
  }

  private async amountAnalysisCheck(transaction: Transaction): Promise<{ passed: boolean; score: number; details: any }> {
    const amount = new Decimal(transaction.amount);

    // Flag suspicious round numbers over $1000
    const isRoundNumber = amount.mod(1000).eq(0) && amount.gte(1000);

    // Flag very large transactions
    const isVeryLarge = amount.gte(10000);

    const score = (isRoundNumber ? 20 : 0) + (isVeryLarge ? 30 : 0);

    return {
      passed: score < 40,
      score,
      details: { isRoundNumber, isVeryLarge, amount: amount.toString() },
    };
  }

  async getFraudChecksByTransaction(transactionId: string): Promise<FraudCheck[]> {
    return this.fraudCheckRepo.find({
      where: { transactionId },
      order: { createdAt: 'DESC' },
    });
  }

  async getFraudChecksByUser(userId: string, limit = 50): Promise<FraudCheck[]> {
    return this.fraudCheckRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
