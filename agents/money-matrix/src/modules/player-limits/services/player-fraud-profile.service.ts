import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlayerFraudProfile, RiskLevel } from '../entities/player-fraud-profile.entity';
import Decimal from 'decimal.js';

export interface FraudProfileStats {
  totalTransactions: number;
  failedTransactions: number;
  chargebackCount: number;
  riskScore: number;
  riskLevel: RiskLevel;
}

@Injectable()
export class PlayerFraudProfileService {
  private readonly logger = new Logger(PlayerFraudProfileService.name);

  constructor(
    @InjectRepository(PlayerFraudProfile)
    private readonly fraudProfileRepo: Repository<PlayerFraudProfile>,
  ) {}

  /**
   * Create initial fraud profile for new player
   */
  async createFraudProfile(
    playerId: string,
    tenantId: string,
  ): Promise<PlayerFraudProfile> {
    // Check if profile already exists
    const existing = await this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });

    if (existing) {
      this.logger.warn(`Fraud profile already exists for player ${playerId}`);
      return existing;
    }

    const profile = this.fraudProfileRepo.create({
      playerId,
      tenantId,
      riskLevel: RiskLevel.LOW,
      riskScore: 0,
      totalTransactions: 0,
      failedTransactions: 0,
      flaggedTransactions: 0,
      chargebackCount: 0,
      totalDepositAmount: '0',
      totalWithdrawalAmount: '0',
      knownDevices: [],
      knownIps: [],
      suspiciousIps: [],
      paymentMethodsUsed: [],
      activeFlags: [],
      isBlocked: false,
      riskHistory: [],
    });

    const saved = await this.fraudProfileRepo.save(profile);
    this.logger.log(`Created fraud profile for player ${playerId} (tenant: ${tenantId})`);

    return saved;
  }

  /**
   * Get player fraud profile
   */
  async getFraudProfile(playerId: string, tenantId: string): Promise<PlayerFraudProfile | null> {
    return this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });
  }

  /**
   * Get or create fraud profile
   */
  async getOrCreateProfile(playerId: string, tenantId: string): Promise<PlayerFraudProfile> {
    let profile = await this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!profile) {
      profile = await this.createFraudProfile(playerId, tenantId);
    }

    return profile;
  }

  /**
   * Update profile after transaction
   */
  async recordTransaction(
    playerId: string,
    tenantId: string,
    data: {
      amount: string;
      type: 'deposit' | 'withdrawal';
      success: boolean;
      flagged: boolean;
      deviceFingerprint?: string;
      ipAddress?: string;
      paymentMethod?: string;
    },
  ): Promise<void> {
    const profile = await this.getOrCreateProfile(playerId, tenantId);

    profile.totalTransactions += 1;
    profile.lastTransactionAt = new Date();

    if (!data.success) {
      profile.failedTransactions += 1;
    }

    if (data.flagged) {
      profile.flaggedTransactions += 1;
    }

    if (data.type === 'deposit') {
      profile.totalDepositAmount = new Decimal(profile.totalDepositAmount)
        .plus(data.amount)
        .toString();
    } else {
      profile.totalWithdrawalAmount = new Decimal(profile.totalWithdrawalAmount)
        .plus(data.amount)
        .toString();
    }

    // Update average transaction amount
    const totalAmount = new Decimal(profile.totalDepositAmount)
      .plus(profile.totalWithdrawalAmount);
    profile.avgTransactionAmount = totalAmount
      .div(profile.totalTransactions)
      .toFixed(2);

    // Track device
    if (data.deviceFingerprint && !profile.knownDevices.includes(data.deviceFingerprint)) {
      profile.knownDevices.push(data.deviceFingerprint);
      // Flag if too many devices
      if (profile.knownDevices.length > 5) {
        this.addFlag(profile, 'MULTIPLE_DEVICES', 'User has more than 5 known devices');
      }
    }

    // Track IP
    if (data.ipAddress && !profile.knownIps.includes(data.ipAddress)) {
      profile.knownIps.push(data.ipAddress);
    }

    // Track payment method
    if (data.paymentMethod && !profile.paymentMethodsUsed.includes(data.paymentMethod)) {
      profile.paymentMethodsUsed.push(data.paymentMethod);
    }

    // Recalculate risk score
    await this.recalculateRiskScore(profile);

    await this.fraudProfileRepo.save(profile);
  }

  /**
   * Record chargeback
   */
  async recordChargeback(playerId: string, tenantId: string): Promise<void> {
    const profile = await this.getOrCreateProfile(playerId, tenantId);

    profile.chargebackCount += 1;
    this.addFlag(profile, 'CHARGEBACK', `Chargeback #${profile.chargebackCount} recorded`);

    // Chargebacks significantly impact risk score
    await this.recalculateRiskScore(profile);

    // Block after multiple chargebacks
    if (profile.chargebackCount >= 3) {
      profile.isBlocked = true;
      profile.blockedReason = 'Multiple chargebacks';
      profile.blockedAt = new Date();
      this.logger.warn(`Blocked player ${playerId} due to multiple chargebacks`);
    }

    await this.fraudProfileRepo.save(profile);
  }

  /**
   * Add suspicious IP
   */
  async addSuspiciousIp(playerId: string, tenantId: string, ip: string, reason: string): Promise<void> {
    const profile = await this.getOrCreateProfile(playerId, tenantId);

    if (!profile.suspiciousIps.includes(ip)) {
      profile.suspiciousIps.push(ip);
      this.addFlag(profile, 'SUSPICIOUS_IP', `Suspicious IP ${ip}: ${reason}`);
      await this.recalculateRiskScore(profile);
      await this.fraudProfileRepo.save(profile);
    }
  }

  /**
   * Block player
   */
  async blockPlayer(playerId: string, tenantId: string, reason: string): Promise<void> {
    const profile = await this.getOrCreateProfile(playerId, tenantId);

    profile.isBlocked = true;
    profile.blockedReason = reason;
    profile.blockedAt = new Date();
    this.addFlag(profile, 'BLOCKED', reason);

    await this.fraudProfileRepo.save(profile);
    this.logger.warn(`Blocked player ${playerId}: ${reason}`);
  }

  /**
   * Unblock player
   */
  async unblockPlayer(playerId: string, tenantId: string): Promise<void> {
    const profile = await this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });

    if (profile) {
      profile.isBlocked = false;
      profile.blockedReason = undefined;
      profile.blockedAt = undefined;
      await this.fraudProfileRepo.save(profile);
      this.logger.log(`Unblocked player ${playerId}`);
    }
  }

  /**
   * Check if player is blocked
   */
  async isPlayerBlocked(playerId: string, tenantId: string): Promise<boolean> {
    const profile = await this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });

    return profile?.isBlocked ?? false;
  }

  /**
   * Get fraud profile stats
   */
  async getProfileStats(playerId: string, tenantId: string): Promise<FraudProfileStats | null> {
    const profile = await this.fraudProfileRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!profile) return null;

    return {
      totalTransactions: profile.totalTransactions,
      failedTransactions: profile.failedTransactions,
      chargebackCount: profile.chargebackCount,
      riskScore: profile.riskScore,
      riskLevel: profile.riskLevel,
    };
  }

  // Private helper methods

  private addFlag(
    profile: PlayerFraudProfile,
    flag: string,
    reason: string,
    expiresInDays?: number,
  ): void {
    const now = new Date();
    const expiresAt = expiresInDays
      ? new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : undefined;

    profile.activeFlags.push({
      flag,
      reason,
      addedAt: now.toISOString(),
      expiresAt,
    });
  }

  private async recalculateRiskScore(profile: PlayerFraudProfile): Promise<void> {
    const previousScore = profile.riskScore;

    let score = 0;

    // Chargeback impact (highest weight)
    score += profile.chargebackCount * 25;

    // Failed transaction ratio
    if (profile.totalTransactions > 0) {
      const failureRatio = profile.failedTransactions / profile.totalTransactions;
      score += Math.round(failureRatio * 30);
    }

    // Flagged transaction ratio
    if (profile.totalTransactions > 0) {
      const flaggedRatio = profile.flaggedTransactions / profile.totalTransactions;
      score += Math.round(flaggedRatio * 20);
    }

    // Multiple devices penalty
    if (profile.knownDevices.length > 5) {
      score += (profile.knownDevices.length - 5) * 5;
    }

    // Suspicious IPs
    score += profile.suspiciousIps.length * 10;

    // Active flags
    score += profile.activeFlags.length * 5;

    // Cap at 100
    profile.riskScore = Math.min(score, 100);

    // Determine risk level
    if (profile.riskScore >= 75) {
      profile.riskLevel = RiskLevel.CRITICAL;
    } else if (profile.riskScore >= 50) {
      profile.riskLevel = RiskLevel.HIGH;
    } else if (profile.riskScore >= 25) {
      profile.riskLevel = RiskLevel.MEDIUM;
    } else {
      profile.riskLevel = RiskLevel.LOW;
    }

    profile.lastAssessmentAt = new Date();

    // Record history if score changed significantly
    if (Math.abs(previousScore - profile.riskScore) >= 10) {
      profile.riskHistory.push({
        date: new Date().toISOString(),
        previousScore,
        newScore: profile.riskScore,
        reason: `Risk factors: chargebacks=${profile.chargebackCount}, flags=${profile.activeFlags.length}`,
      });
    }
  }
}
