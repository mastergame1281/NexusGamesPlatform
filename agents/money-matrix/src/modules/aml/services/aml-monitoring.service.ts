import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, Between } from 'typeorm';
import { AMLAlert, AlertSeverity, AlertStatus } from '../entities/aml-alert.entity';
import { PlayerRiskProfile, RiskLevel } from '../entities/player-risk-profile.entity';
import { SARReport, SARStatus } from '../entities/sar-report.entity';
import { Transaction, TransactionType } from '@modules/transactions/entities/transaction.entity';
import {
  AMLAnalysisResult,
  AMLFlag,
  TransactionForAnalysis,
  PlayerRiskScore,
  VelocityMetrics,
  SARReport as ISARReport,
  AML_RULES,
  VELOCITY_THRESHOLDS,
  SMURFING_CONFIG,
  RAPID_WITHDRAWAL_CONFIG,
} from '../interfaces/aml-monitoring.interface';

@Injectable()
export class AMLMonitoringService {
  private readonly logger = new Logger(AMLMonitoringService.name);

  constructor(
    @InjectRepository(AMLAlert)
    private readonly amlAlertRepository: Repository<AMLAlert>,
    @InjectRepository(PlayerRiskProfile)
    private readonly playerRiskRepository: Repository<PlayerRiskProfile>,
    @InjectRepository(SARReport)
    private readonly sarReportRepository: Repository<SARReport>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
  ) {}

  /**
   * Analyze transaction for suspicious activity
   */
  async analyzeTransaction(transaction: TransactionForAnalysis): Promise<AMLAnalysisResult> {
    this.logger.log(
      `Analyzing transaction ${transaction.transactionId} for player ${transaction.playerId}`,
    );

    const flags: AMLFlag[] = [];
    let riskScore = 0;

    // Rule 1: Large Transaction Detection
    const largeTransactionFlag = await this.checkLargeTransaction(transaction);
    if (largeTransactionFlag) {
      flags.push(largeTransactionFlag);
      riskScore += 30;
    }

    // Rule 2: Velocity Breach Detection
    const velocityFlags = await this.checkVelocityBreach(transaction);
    if (velocityFlags.length > 0) {
      flags.push(...velocityFlags);
      riskScore += 25 * velocityFlags.length;
    }

    // Rule 3: Structured Deposits (Smurfing)
    if (transaction.type === 'deposit') {
      const smurfingFlag = await this.checkStructuredDeposits(transaction);
      if (smurfingFlag) {
        flags.push(smurfingFlag);
        riskScore += 40;
      }
    }

    // Rule 4: Rapid Withdrawal Detection
    if (transaction.type === 'withdrawal') {
      const rapidWithdrawalFlag = await this.checkRapidWithdrawal(transaction);
      if (rapidWithdrawalFlag) {
        flags.push(rapidWithdrawalFlag);
        riskScore += 35;
      }
    }

    // Rule 5: Geographic Anomaly
    const geoFlag = await this.checkGeographicAnomaly(transaction);
    if (geoFlag) {
      flags.push(geoFlag);
      riskScore += 20;
    }

    // Rule 6: Payment Method Mismatch
    if (transaction.type === 'withdrawal') {
      const paymentMismatchFlag = await this.checkPaymentMethodMismatch(transaction);
      if (paymentMismatchFlag) {
        flags.push(paymentMismatchFlag);
        riskScore += 15;
      }
    }

    // Determine risk level
    const riskLevel = this.calculateRiskLevel(riskScore);

    // Determine action
    const action = this.determineAction(riskLevel, flags);

    // Check if EDD or SAR required
    const requiresEDD = riskScore >= 60 || flags.some((f) => f.severity === 'critical');
    const requiresSAR = riskScore >= 80 || flags.filter((f) => f.severity === 'critical').length >= 2;

    // Create alerts for flagged transactions
    if (flags.length > 0) {
      await this.createAlerts(transaction, flags, riskScore, requiresEDD, requiresSAR);
    }

    // Update player risk profile
    await this.updatePlayerRiskProfile(transaction.playerId, transaction.tenantId);

    return {
      transactionId: transaction.transactionId,
      riskLevel,
      flags,
      action,
      requiresEDD,
      requiresSAR,
      riskScore,
    };
  }

  /**
   * Get player risk score
   */
  async getPlayerRiskScore(playerId: string, tenantId: string): Promise<PlayerRiskScore> {
    let profile = await this.playerRiskRepository.findOne({
      where: { playerId, tenantId },
    });

    if (!profile) {
      profile = await this.initializePlayerRiskProfile(playerId, tenantId);
    }

    return {
      playerId: profile.playerId,
      tenantId: profile.tenantId,
      overallScore: profile.overallScore,
      riskLevel: profile.riskLevel,
      factors: profile.riskFactors || [],
      lastUpdated: profile.lastCalculatedAt || profile.updatedAt,
    };
  }

  /**
   * Flag transaction for manual review
   */
  async flagForReview(transactionId: string, reason: string, tenantId: string): Promise<void> {
    const transaction = await this.transactionRepository.findOne({
      where: { id: transactionId, tenantId },
    });

    if (!transaction) {
      throw new Error(`Transaction ${transactionId} not found`);
    }

    const alert = this.amlAlertRepository.create({
      playerId: transaction.userId,
      tenantId: transaction.tenantId,
      transactionId: transaction.id,
      alertCode: 'MANUAL_REVIEW',
      alertName: 'Manual Review Requested',
      severity: AlertSeverity.WARNING,
      description: reason,
      status: AlertStatus.UNDER_REVIEW,
      riskScore: 50,
      requiresEDD: false,
      requiresSAR: false,
    });

    await this.amlAlertRepository.save(alert);
    this.logger.log(`Transaction ${transactionId} flagged for manual review`);
  }

  /**
   * Generate Suspicious Activity Report (SAR)
   */
  async generateSAR(playerId: string, tenantId: string, reason: string): Promise<ISARReport> {
    // Get recent alerts for the player
    const alerts = await this.amlAlertRepository.find({
      where: {
        playerId,
        tenantId,
        createdAt: MoreThan(new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)), // Last 90 days
      },
      order: { createdAt: 'DESC' },
      take: 50,
    });

    // Get suspicious transactions
    const suspiciousTransactionIds = alerts
      .filter((a) => a.transactionId)
      .map((a) => a.transactionId);

    const transactions = await this.transactionRepository.findByIds(suspiciousTransactionIds);

    // Generate report number
    const reportNumber = this.generateReportNumber(tenantId);

    const sarReport = this.sarReportRepository.create({
      playerId,
      tenantId,
      reportNumber,
      status: SARStatus.DRAFT,
      generatedAt: new Date(),
      content: {
        playerInfo: {
          playerId,
        },
        suspiciousActivity: reason,
        transactions: transactions.map((t) => ({
          transactionId: t.id,
          type: t.type,
          amount: parseFloat(t.amount),
          currency: t.currency,
          timestamp: t.createdAt,
          paymentMethod: t.paymentMethod,
        })),
        alertsTriggered: alerts.map((a) => ({
          code: a.alertCode,
          name: a.alertName,
          description: a.description,
          severity: a.severity,
          triggeredAt: a.createdAt,
        })),
        supportingDocuments: [],
      },
    });

    const savedReport = await this.sarReportRepository.save(sarReport);

    // Update alerts to mark SAR filed
    await this.amlAlertRepository.update(
      { id: alerts.map((a) => a.id) as any },
      { status: AlertStatus.SAR_FILED },
    );

    this.logger.warn(`SAR generated for player ${playerId}: ${reportNumber}`);

    return {
      reportId: savedReport.id,
      playerId: savedReport.playerId,
      tenantId: savedReport.tenantId,
      generatedAt: savedReport.generatedAt,
      submittedAt: savedReport.submittedAt,
      status: savedReport.status,
      content: savedReport.content as any, // Type assertion for complex nested types
    };
  }

  /**
   * Get transaction velocity for player
   */
  async getVelocityMetrics(playerId: string, tenantId: string): Promise<VelocityMetrics> {
    const now = new Date();
    const anomalies: string[] = [];

    // Calculate for each period
    const hourly = await this.calculateVelocityPeriod(playerId, tenantId, 1, 'hourly');
    const daily = await this.calculateVelocityPeriod(playerId, tenantId, 24, 'daily');
    const weekly = await this.calculateVelocityPeriod(playerId, tenantId, 24 * 7, 'weekly');
    const monthly = await this.calculateVelocityPeriod(playerId, tenantId, 24 * 30, 'monthly');

    // Check for anomalies
    if (hourly.breached) anomalies.push('Hourly velocity threshold breached');
    if (daily.breached) anomalies.push('Daily velocity threshold breached');
    if (weekly.breached) anomalies.push('Weekly velocity threshold breached');
    if (monthly.breached) anomalies.push('Monthly velocity threshold breached');

    return {
      playerId,
      tenantId,
      periods: {
        hourly,
        daily,
        weekly,
        monthly,
      },
      anomalies,
      isAnomalous: anomalies.length > 0,
    };
  }

  // ===============================================
  // PRIVATE HELPER METHODS
  // ===============================================

  private async checkLargeTransaction(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag | null> {
    const eurEquivalent = await this.convertToEUR(transaction.amount, transaction.currency);

    if (eurEquivalent >= AML_RULES.LARGE_TRANSACTION.threshold) {
      return {
        code: AML_RULES.LARGE_TRANSACTION.code,
        name: AML_RULES.LARGE_TRANSACTION.name,
        description: `Transaction amount (€${eurEquivalent.toFixed(2)}) exceeds threshold of €${AML_RULES.LARGE_TRANSACTION.threshold}`,
        severity: eurEquivalent >= 50000 ? 'critical' : 'alert',
        metadata: { eurEquivalent, threshold: AML_RULES.LARGE_TRANSACTION.threshold },
      };
    }

    return null;
  }

  private async checkVelocityBreach(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag[]> {
    const flags: AMLFlag[] = [];
    const velocity = await this.getVelocityMetrics(transaction.playerId, transaction.tenantId);

    if (velocity.isAnomalous) {
      velocity.anomalies.forEach((anomaly) => {
        flags.push({
          code: AML_RULES.VELOCITY_BREACH.code,
          name: AML_RULES.VELOCITY_BREACH.name,
          description: anomaly,
          severity: 'warning',
          metadata: { velocity: velocity.periods },
        });
      });
    }

    return flags;
  }

  private async checkStructuredDeposits(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag | null> {
    const threshold = AML_RULES.LARGE_TRANSACTION.threshold * SMURFING_CONFIG.THRESHOLD_PERCENTAGE;
    const timeWindowStart = new Date(
      Date.now() - SMURFING_CONFIG.TIME_WINDOW_HOURS * 60 * 60 * 1000,
    );

    // Get recent deposits just below threshold
    const recentDeposits = await this.transactionRepository.find({
      where: {
        userId: transaction.playerId,
        tenantId: transaction.tenantId,
        type: TransactionType.DEPOSIT,
        createdAt: MoreThan(timeWindowStart),
      },
      order: { createdAt: 'DESC' },
    });

    const structuredDeposits = [];
    for (const deposit of recentDeposits) {
      const eurAmount = await this.convertToEUR(parseFloat(deposit.amount), deposit.currency);
      if (
        eurAmount >= threshold * 0.8 &&
        eurAmount < AML_RULES.LARGE_TRANSACTION.threshold
      ) {
        structuredDeposits.push({ id: deposit.id, amount: eurAmount });
      }
    }

    if (structuredDeposits.length >= SMURFING_CONFIG.MIN_TRANSACTION_COUNT) {
      const totalAmount = structuredDeposits.reduce((sum, d) => sum + d.amount, 0);
      return {
        code: AML_RULES.STRUCTURED_DEPOSITS.code,
        name: AML_RULES.STRUCTURED_DEPOSITS.name,
        description: `${structuredDeposits.length} deposits just below threshold detected in ${SMURFING_CONFIG.TIME_WINDOW_HOURS}h window (total: €${totalAmount.toFixed(2)})`,
        severity: 'critical',
        metadata: {
          depositCount: structuredDeposits.length,
          totalAmount,
          deposits: structuredDeposits,
        },
      };
    }

    return null;
  }

  private async checkRapidWithdrawal(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag | null> {
    const timeWindowStart = new Date(
      Date.now() - RAPID_WITHDRAWAL_CONFIG.MAX_TIME_HOURS * 60 * 60 * 1000,
    );

    // Get recent deposits
    const recentDeposits = await this.transactionRepository.find({
      where: {
        userId: transaction.playerId,
        tenantId: transaction.tenantId,
        type: TransactionType.DEPOSIT,
        createdAt: MoreThan(timeWindowStart),
      },
      order: { createdAt: 'DESC' },
    });

    if (recentDeposits.length === 0) {
      return null;
    }

    // Calculate total play amount (this would ideally come from game-matrix)
    // For now, we'll use a simplified approach
    const totalDeposited = recentDeposits.reduce(
      (sum, d) => sum + parseFloat(d.amount),
      0,
    );

    const withdrawalAmount = transaction.amount;

    // If withdrawal is close to deposit amount with minimal play
    if (
      withdrawalAmount >= totalDeposited * 0.8 &&
      totalDeposited > RAPID_WITHDRAWAL_CONFIG.MIN_PLAY_AMOUNT
    ) {
      return {
        code: AML_RULES.RAPID_WITHDRAWAL.code,
        name: AML_RULES.RAPID_WITHDRAWAL.name,
        description: `Withdrawal of ${transaction.currency} ${withdrawalAmount} within ${RAPID_WITHDRAWAL_CONFIG.MAX_TIME_HOURS}h of deposits totaling ${totalDeposited} with minimal play`,
        severity: 'alert',
        metadata: {
          withdrawalAmount,
          totalDeposited,
          hoursWindow: RAPID_WITHDRAWAL_CONFIG.MAX_TIME_HOURS,
        },
      };
    }

    return null;
  }

  private async checkGeographicAnomaly(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag | null> {
    if (!transaction.countryCode) {
      return null;
    }

    const profile = await this.playerRiskRepository.findOne({
      where: { playerId: transaction.playerId, tenantId: transaction.tenantId },
    });

    if (!profile || !profile.countriesUsed || profile.countriesUsed.length === 0) {
      return null;
    }

    if (!profile.countriesUsed.includes(transaction.countryCode)) {
      return {
        code: AML_RULES.GEO_ANOMALY.code,
        name: AML_RULES.GEO_ANOMALY.name,
        description: `Transaction from new country: ${transaction.countryCode}. Previous countries: ${profile.countriesUsed.join(', ')}`,
        severity: 'info',
        metadata: {
          newCountry: transaction.countryCode,
          previousCountries: profile.countriesUsed,
        },
      };
    }

    return null;
  }

  private async checkPaymentMethodMismatch(
    transaction: TransactionForAnalysis,
  ): Promise<AMLFlag | null> {
    // Get recent deposits
    const recentDeposits = await this.transactionRepository.find({
      where: {
        userId: transaction.playerId,
        tenantId: transaction.tenantId,
        type: TransactionType.DEPOSIT,
      },
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const depositMethods = [...new Set(recentDeposits.map((d) => d.paymentMethod))];

    if (depositMethods.length > 0 && !depositMethods.includes(transaction.paymentMethod)) {
      return {
        code: AML_RULES.PAYMENT_METHOD_MISMATCH.code,
        name: AML_RULES.PAYMENT_METHOD_MISMATCH.name,
        description: `Withdrawal method (${transaction.paymentMethod}) differs from deposit methods (${depositMethods.join(', ')})`,
        severity: 'warning',
        metadata: {
          withdrawalMethod: transaction.paymentMethod,
          depositMethods,
        },
      };
    }

    return null;
  }

  private async calculateVelocityPeriod(
    playerId: string,
    tenantId: string,
    hours: number,
    period: 'hourly' | 'daily' | 'weekly' | 'monthly',
  ) {
    const startTime = new Date(Date.now() - hours * 60 * 60 * 1000);

    const transactions = await this.transactionRepository.find({
      where: {
        userId: playerId,
        tenantId,
        createdAt: MoreThan(startTime),
      },
    });

    const deposits = transactions.filter((t) => t.type === TransactionType.DEPOSIT);
    const withdrawals = transactions.filter((t) => t.type === TransactionType.WITHDRAWAL);

    const depositCount = deposits.length;
    const depositAmount = deposits.reduce((sum, t) => sum + parseFloat(t.amount), 0);
    const withdrawalCount = withdrawals.length;
    const withdrawalAmount = withdrawals.reduce((sum, t) => sum + parseFloat(t.amount), 0);

    const thresholds = VELOCITY_THRESHOLDS[period.toUpperCase() as keyof typeof VELOCITY_THRESHOLDS];
    const breached =
      depositCount > thresholds.DEPOSIT_COUNT ||
      depositAmount > thresholds.DEPOSIT_AMOUNT ||
      withdrawalCount > thresholds.WITHDRAWAL_COUNT;

    return {
      depositCount,
      depositAmount,
      withdrawalCount,
      withdrawalAmount,
      threshold: thresholds.DEPOSIT_AMOUNT,
      breached,
    };
  }

  private calculateRiskLevel(riskScore: number): 'low' | 'medium' | 'high' | 'critical' {
    if (riskScore >= 80) return 'critical';
    if (riskScore >= 50) return 'high';
    if (riskScore >= 25) return 'medium';
    return 'low';
  }

  private determineAction(
    riskLevel: string,
    flags: AMLFlag[],
  ): 'allow' | 'review' | 'block' {
    if (riskLevel === 'critical') return 'block';
    if (riskLevel === 'high' || flags.some((f) => f.severity === 'critical')) return 'review';
    if (flags.some((f) => f.severity === 'alert')) return 'review';
    return 'allow';
  }

  private async createAlerts(
    transaction: TransactionForAnalysis,
    flags: AMLFlag[],
    riskScore: number,
    requiresEDD: boolean,
    requiresSAR: boolean,
  ): Promise<void> {
    const alerts = flags.map((flag) =>
      this.amlAlertRepository.create({
        playerId: transaction.playerId,
        tenantId: transaction.tenantId,
        transactionId: transaction.transactionId,
        alertCode: flag.code,
        alertName: flag.name,
        severity: flag.severity as AlertSeverity,
        description: flag.description,
        metadata: flag.metadata,
        status: AlertStatus.OPEN,
        riskScore,
        requiresEDD,
        requiresSAR,
      }),
    );

    await this.amlAlertRepository.save(alerts);
  }

  private async updatePlayerRiskProfile(
    playerId: string,
    tenantId: string,
  ): Promise<void> {
    let profile = await this.playerRiskRepository.findOne({
      where: { playerId, tenantId },
    });

    if (!profile) {
      profile = await this.initializePlayerRiskProfile(playerId, tenantId);
    }

    // Get all transactions
    const transactions = await this.transactionRepository.find({
      where: { userId: playerId, tenantId },
    });

    const deposits = transactions.filter((t) => t.type === TransactionType.DEPOSIT);
    const withdrawals = transactions.filter((t) => t.type === TransactionType.WITHDRAWAL);

    // Get alerts
    const alerts = await this.amlAlertRepository.find({
      where: { playerId, tenantId },
    });

    const highSeverityAlerts = alerts.filter(
      (a) => a.severity === AlertSeverity.ALERT || a.severity === AlertSeverity.CRITICAL,
    );

    // Calculate risk score
    const riskFactors = [];
    let totalScore = 0;

    // Factor 1: Alert history (40% weight)
    const alertScore = Math.min(100, (alerts.length / 10) * 100);
    riskFactors.push({
      name: 'Alert History',
      weight: 0.4,
      score: alertScore,
      description: `${alerts.length} total alerts, ${highSeverityAlerts.length} high severity`,
    });
    totalScore += alertScore * 0.4;

    // Factor 2: Transaction volume (30% weight)
    const totalVolume = deposits.reduce((sum, t) => sum + parseFloat(t.amount), 0);
    const volumeScore = Math.min(100, (totalVolume / 100000) * 100);
    riskFactors.push({
      name: 'Transaction Volume',
      weight: 0.3,
      score: volumeScore,
      description: `Total volume: €${totalVolume.toFixed(2)}`,
    });
    totalScore += volumeScore * 0.3;

    // Factor 3: Geographic diversity (15% weight)
    const countries = profile.countriesUsed || [];
    const geoScore = Math.min(100, (countries.length / 5) * 100);
    riskFactors.push({
      name: 'Geographic Diversity',
      weight: 0.15,
      score: geoScore,
      description: `Active in ${countries.length} countries`,
    });
    totalScore += geoScore * 0.15;

    // Factor 4: Payment method diversity (15% weight)
    const paymentMethods = profile.paymentMethodsUsed || [];
    const methodScore = Math.min(100, (paymentMethods.length / 5) * 100);
    riskFactors.push({
      name: 'Payment Method Diversity',
      weight: 0.15,
      score: methodScore,
      description: `${paymentMethods.length} different payment methods`,
    });
    totalScore += methodScore * 0.15;

    const overallScore = Math.round(totalScore);
    const riskLevel = this.calculateRiskLevelFromScore(overallScore);

    // Update profile
    profile.overallScore = overallScore;
    profile.riskLevel = riskLevel;
    profile.riskFactors = riskFactors;
    profile.totalDeposits = deposits.reduce((sum, t) => sum + parseFloat(t.amount), 0).toString();
    profile.totalWithdrawals = withdrawals
      .reduce((sum, t) => sum + parseFloat(t.amount), 0)
      .toString();
    profile.depositCount = deposits.length;
    profile.withdrawalCount = withdrawals.length;
    profile.alertCount = alerts.length;
    profile.highSeverityAlertCount = highSeverityAlerts.length;
    profile.lastAlertDate = alerts.length > 0 ? alerts[0].createdAt : undefined;
    profile.lastCalculatedAt = new Date();

    await this.playerRiskRepository.save(profile);
  }

  private async initializePlayerRiskProfile(
    playerId: string,
    tenantId: string,
  ): Promise<PlayerRiskProfile> {
    const profile = this.playerRiskRepository.create({
      playerId,
      tenantId,
      overallScore: 0,
      riskLevel: RiskLevel.LOW,
      riskFactors: [],
      totalDeposits: '0',
      totalWithdrawals: '0',
      depositCount: 0,
      withdrawalCount: 0,
      alertCount: 0,
      highSeverityAlertCount: 0,
      countriesUsed: [],
      paymentMethodsUsed: [],
    });

    return await this.playerRiskRepository.save(profile);
  }

  private calculateRiskLevelFromScore(score: number): RiskLevel {
    if (score >= 75) return RiskLevel.CRITICAL;
    if (score >= 50) return RiskLevel.HIGH;
    if (score >= 25) return RiskLevel.MEDIUM;
    return RiskLevel.LOW;
  }

  private async convertToEUR(amount: number, currency: string): Promise<number> {
    // Simplified conversion - in production, use real exchange rates
    const rates: Record<string, number> = {
      EUR: 1,
      USD: 0.92,
      GBP: 1.17,
      BTC: 40000,
      ETH: 2200,
      USDT: 0.92,
      BDT: 0.0084,
    };

    return amount * (rates[currency] || 1);
  }

  private generateReportNumber(tenantId: string): string {
    const date = new Date();
    const timestamp = date.getTime();
    const random = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, '0');
    return `SAR-${tenantId.substring(0, 4).toUpperCase()}-${date.getFullYear()}${(date.getMonth() + 1).toString().padStart(2, '0')}${date.getDate().toString().padStart(2, '0')}-${random}`;
  }
}
