import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { PlayerLimit, KycLevel, PlayerStatus } from '../entities/player-limit.entity';
import { Transaction, TransactionStatus, TransactionType } from '@modules/transactions/entities/transaction.entity';
import Decimal from 'decimal.js';

export interface DefaultLimitsConfig {
  country?: string;
  currency: string;
  kycLevel: KycLevel;
}

export interface LimitValidationResult {
  allowed: boolean;
  reason?: string;
  availableAmount?: string;
  usedAmount?: string;
  limitAmount?: string;
}

// Default limits by KYC level (in USD equivalent)
const DEFAULT_LIMITS_BY_KYC: Record<KycLevel, {
  dailyDeposit: number;
  weeklyDeposit: number;
  monthlyDeposit: number;
  dailyWithdrawal: number;
  weeklyWithdrawal: number;
  monthlyWithdrawal: number;
  maxDeposit: number;
  maxWithdrawal: number;
}> = {
  [KycLevel.NONE]: {
    dailyDeposit: 500,
    weeklyDeposit: 2000,
    monthlyDeposit: 5000,
    dailyWithdrawal: 200,
    weeklyWithdrawal: 1000,
    monthlyWithdrawal: 2500,
    maxDeposit: 500,
    maxWithdrawal: 200,
  },
  [KycLevel.BASIC]: {
    dailyDeposit: 1000,
    weeklyDeposit: 5000,
    monthlyDeposit: 10000,
    dailyWithdrawal: 500,
    weeklyWithdrawal: 2500,
    monthlyWithdrawal: 5000,
    maxDeposit: 2500,
    maxWithdrawal: 1000,
  },
  [KycLevel.VERIFIED]: {
    dailyDeposit: 5000,
    weeklyDeposit: 25000,
    monthlyDeposit: 50000,
    dailyWithdrawal: 2500,
    weeklyWithdrawal: 10000,
    monthlyWithdrawal: 25000,
    maxDeposit: 10000,
    maxWithdrawal: 5000,
  },
  [KycLevel.ENHANCED]: {
    dailyDeposit: 25000,
    weeklyDeposit: 100000,
    monthlyDeposit: 250000,
    dailyWithdrawal: 10000,
    weeklyWithdrawal: 50000,
    monthlyWithdrawal: 100000,
    maxDeposit: 50000,
    maxWithdrawal: 25000,
  },
};

// Country-specific multipliers
const COUNTRY_MULTIPLIERS: Record<string, number> = {
  US: 1.0,
  GB: 1.2,
  DE: 1.2,
  FR: 1.1,
  CA: 1.0,
  AU: 1.0,
  BD: 0.5, // Bangladesh - lower limits
  IN: 0.6, // India - lower limits
  PH: 0.5, // Philippines - lower limits
};

@Injectable()
export class PlayerLimitsService {
  private readonly logger = new Logger(PlayerLimitsService.name);

  constructor(
    @InjectRepository(PlayerLimit)
    private readonly playerLimitRepo: Repository<PlayerLimit>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
  ) {}

  /**
   * Initialize payment limits for a new player
   */
  async initializePlayerLimits(
    playerId: string,
    tenantId: string,
    country?: string,
    currency = 'USD',
  ): Promise<PlayerLimit> {
    // Check if limits already exist
    const existing = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (existing) {
      this.logger.warn(`Player limits already exist for ${playerId}`);
      return existing;
    }

    const defaultLimits = this.getDefaultLimits({
      country,
      currency,
      kycLevel: KycLevel.NONE,
    });

    const now = new Date();
    const playerLimit = this.playerLimitRepo.create({
      playerId,
      tenantId,
      country,
      currency,
      kycLevel: KycLevel.NONE,
      status: PlayerStatus.ACTIVE,
      ...defaultLimits,
      dailyResetAt: this.getNextDailyReset(),
      weeklyResetAt: this.getNextWeeklyReset(),
      monthlyResetAt: this.getNextMonthlyReset(),
      limitsUpdatedAt: now,
    });

    const saved = await this.playerLimitRepo.save(playerLimit);
    this.logger.log(`Initialized limits for player ${playerId} (tenant: ${tenantId})`);

    return saved;
  }

  /**
   * Update limits based on KYC verification level
   */
  async updateLimitsForKycLevel(
    playerId: string,
    tenantId: string,
    kycLevel: string,
  ): Promise<PlayerLimit | null> {
    const playerLimit = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!playerLimit) {
      this.logger.warn(`No limits found for player ${playerId}`);
      return null;
    }

    const kycEnum = this.mapKycLevel(kycLevel);
    const newLimits = this.getDefaultLimits({
      country: playerLimit.country,
      currency: playerLimit.currency,
      kycLevel: kycEnum,
    });

    // Only update if new limits are higher (don't reduce limits)
    playerLimit.kycLevel = kycEnum;
    playerLimit.dailyDepositLimit = this.maxOf(playerLimit.dailyDepositLimit, newLimits.dailyDepositLimit);
    playerLimit.weeklyDepositLimit = this.maxOf(playerLimit.weeklyDepositLimit, newLimits.weeklyDepositLimit);
    playerLimit.monthlyDepositLimit = this.maxOf(playerLimit.monthlyDepositLimit, newLimits.monthlyDepositLimit);
    playerLimit.dailyWithdrawalLimit = this.maxOf(playerLimit.dailyWithdrawalLimit, newLimits.dailyWithdrawalLimit);
    playerLimit.weeklyWithdrawalLimit = this.maxOf(playerLimit.weeklyWithdrawalLimit, newLimits.weeklyWithdrawalLimit);
    playerLimit.monthlyWithdrawalLimit = this.maxOf(playerLimit.monthlyWithdrawalLimit, newLimits.monthlyWithdrawalLimit);
    playerLimit.maxDeposit = this.maxOf(playerLimit.maxDeposit, newLimits.maxDeposit);
    playerLimit.maxWithdrawal = this.maxOf(playerLimit.maxWithdrawal, newLimits.maxWithdrawal);
    playerLimit.limitsUpdatedAt = new Date();

    const saved = await this.playerLimitRepo.save(playerLimit);
    this.logger.log(`Updated limits for player ${playerId} to KYC level ${kycLevel}`);

    return saved;
  }

  /**
   * Suspend a player and block payment operations
   */
  async suspendPlayer(
    playerId: string,
    tenantId: string,
    reason: string,
  ): Promise<PlayerLimit | null> {
    const playerLimit = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!playerLimit) {
      this.logger.warn(`No limits found for player ${playerId}`);
      return null;
    }

    playerLimit.status = PlayerStatus.SUSPENDED;
    playerLimit.suspensionReason = reason;
    playerLimit.suspendedAt = new Date();

    const saved = await this.playerLimitRepo.save(playerLimit);
    this.logger.warn(`Suspended player ${playerId}: ${reason}`);

    return saved;
  }

  /**
   * Update player limits from external event
   */
  async updateLimitsFromEvent(
    playerId: string,
    tenantId: string,
    limits: {
      dailyDeposit?: number;
      weeklyDeposit?: number;
      monthlyDeposit?: number;
      dailyWithdrawal?: number;
      weeklyWithdrawal?: number;
      monthlyWithdrawal?: number;
    },
  ): Promise<PlayerLimit | null> {
    const playerLimit = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!playerLimit) {
      this.logger.warn(`No limits found for player ${playerId}`);
      return null;
    }

    if (limits.dailyDeposit !== undefined) {
      playerLimit.dailyDepositLimit = limits.dailyDeposit.toString();
    }
    if (limits.weeklyDeposit !== undefined) {
      playerLimit.weeklyDepositLimit = limits.weeklyDeposit.toString();
    }
    if (limits.monthlyDeposit !== undefined) {
      playerLimit.monthlyDepositLimit = limits.monthlyDeposit.toString();
    }
    if (limits.dailyWithdrawal !== undefined) {
      playerLimit.dailyWithdrawalLimit = limits.dailyWithdrawal.toString();
    }
    if (limits.weeklyWithdrawal !== undefined) {
      playerLimit.weeklyWithdrawalLimit = limits.weeklyWithdrawal.toString();
    }
    if (limits.monthlyWithdrawal !== undefined) {
      playerLimit.monthlyWithdrawalLimit = limits.monthlyWithdrawal.toString();
    }

    playerLimit.limitsUpdatedAt = new Date();

    const saved = await this.playerLimitRepo.save(playerLimit);
    this.logger.log(`Updated limits for player ${playerId} from external event`);

    return saved;
  }

  /**
   * Validate if a transaction is within limits
   */
  async validateTransactionLimits(
    playerId: string,
    tenantId: string,
    amount: string,
    type: TransactionType,
  ): Promise<LimitValidationResult> {
    const playerLimit = await this.getOrCreateLimits(playerId, tenantId);

    // Check player status
    if (playerLimit.status === PlayerStatus.SUSPENDED) {
      return {
        allowed: false,
        reason: `Player suspended: ${playerLimit.suspensionReason}`,
      };
    }

    if (playerLimit.status === PlayerStatus.BLOCKED) {
      return {
        allowed: false,
        reason: 'Player is blocked from transactions',
      };
    }

    // Reset limits if needed
    await this.resetLimitsIfNeeded(playerLimit);

    const txAmount = new Decimal(amount);

    if (type === TransactionType.DEPOSIT) {
      return this.validateDepositLimits(playerLimit, txAmount);
    } else if (type === TransactionType.WITHDRAWAL) {
      return this.validateWithdrawalLimits(playerLimit, txAmount);
    }

    return { allowed: true };
  }

  /**
   * Get player limits
   */
  async getPlayerLimits(playerId: string, tenantId: string): Promise<PlayerLimit | null> {
    return this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });
  }

  /**
   * Get or create player limits
   */
  async getOrCreateLimits(playerId: string, tenantId: string): Promise<PlayerLimit> {
    let limits = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!limits) {
      limits = await this.initializePlayerLimits(playerId, tenantId);
    }

    return limits;
  }

  /**
   * Update used amounts after transaction
   */
  async recordTransactionUsage(
    playerId: string,
    tenantId: string,
    amount: string,
    type: TransactionType,
  ): Promise<void> {
    const playerLimit = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    if (!playerLimit) return;

    const txAmount = new Decimal(amount);

    if (type === TransactionType.DEPOSIT) {
      playerLimit.dailyDepositUsed = new Decimal(playerLimit.dailyDepositUsed).plus(txAmount).toString();
      playerLimit.weeklyDepositUsed = new Decimal(playerLimit.weeklyDepositUsed).plus(txAmount).toString();
      playerLimit.monthlyDepositUsed = new Decimal(playerLimit.monthlyDepositUsed).plus(txAmount).toString();
    } else if (type === TransactionType.WITHDRAWAL) {
      playerLimit.dailyWithdrawalUsed = new Decimal(playerLimit.dailyWithdrawalUsed).plus(txAmount).toString();
      playerLimit.weeklyWithdrawalUsed = new Decimal(playerLimit.weeklyWithdrawalUsed).plus(txAmount).toString();
      playerLimit.monthlyWithdrawalUsed = new Decimal(playerLimit.monthlyWithdrawalUsed).plus(txAmount).toString();
    }

    await this.playerLimitRepo.save(playerLimit);
  }

  /**
   * Check if player is suspended
   */
  async isPlayerSuspended(playerId: string, tenantId: string): Promise<boolean> {
    const limits = await this.playerLimitRepo.findOne({
      where: { playerId, tenantId },
    });

    return limits?.status === PlayerStatus.SUSPENDED || limits?.status === PlayerStatus.BLOCKED;
  }

  // Private helper methods

  private getDefaultLimits(config: DefaultLimitsConfig): Record<string, string> {
    const baseLimits = DEFAULT_LIMITS_BY_KYC[config.kycLevel];
    const countryMultiplier = config.country ? (COUNTRY_MULTIPLIERS[config.country] || 1.0) : 1.0;

    return {
      dailyDepositLimit: (baseLimits.dailyDeposit * countryMultiplier).toString(),
      weeklyDepositLimit: (baseLimits.weeklyDeposit * countryMultiplier).toString(),
      monthlyDepositLimit: (baseLimits.monthlyDeposit * countryMultiplier).toString(),
      dailyWithdrawalLimit: (baseLimits.dailyWithdrawal * countryMultiplier).toString(),
      weeklyWithdrawalLimit: (baseLimits.weeklyWithdrawal * countryMultiplier).toString(),
      monthlyWithdrawalLimit: (baseLimits.monthlyWithdrawal * countryMultiplier).toString(),
      maxDeposit: (baseLimits.maxDeposit * countryMultiplier).toString(),
      maxWithdrawal: (baseLimits.maxWithdrawal * countryMultiplier).toString(),
      minDeposit: '10',
      minWithdrawal: '20',
    };
  }

  private mapKycLevel(level: string): KycLevel {
    const levelMap: Record<string, KycLevel> = {
      'NONE': KycLevel.NONE,
      'BASIC': KycLevel.BASIC,
      'VERIFIED': KycLevel.VERIFIED,
      'ENHANCED': KycLevel.ENHANCED,
      'none': KycLevel.NONE,
      'basic': KycLevel.BASIC,
      'verified': KycLevel.VERIFIED,
      'enhanced': KycLevel.ENHANCED,
    };
    return levelMap[level] || KycLevel.NONE;
  }

  private maxOf(a: string, b: string): string {
    return new Decimal(a).gt(new Decimal(b)) ? a : b;
  }

  private validateDepositLimits(playerLimit: PlayerLimit, amount: Decimal): LimitValidationResult {
    // Check min/max per transaction
    if (amount.lt(playerLimit.minDeposit)) {
      return {
        allowed: false,
        reason: `Minimum deposit is ${playerLimit.minDeposit}`,
        limitAmount: playerLimit.minDeposit,
      };
    }

    if (amount.gt(playerLimit.maxDeposit)) {
      return {
        allowed: false,
        reason: `Maximum deposit is ${playerLimit.maxDeposit}`,
        limitAmount: playerLimit.maxDeposit,
      };
    }

    // Check daily limit
    const dailyUsed = new Decimal(playerLimit.dailyDepositUsed);
    const dailyLimit = new Decimal(playerLimit.dailyDepositLimit);
    const dailyAvailable = dailyLimit.minus(dailyUsed);

    if (amount.gt(dailyAvailable)) {
      return {
        allowed: false,
        reason: 'Daily deposit limit exceeded',
        availableAmount: dailyAvailable.toString(),
        usedAmount: dailyUsed.toString(),
        limitAmount: dailyLimit.toString(),
      };
    }

    // Check weekly limit
    const weeklyUsed = new Decimal(playerLimit.weeklyDepositUsed);
    const weeklyLimit = new Decimal(playerLimit.weeklyDepositLimit);
    const weeklyAvailable = weeklyLimit.minus(weeklyUsed);

    if (amount.gt(weeklyAvailable)) {
      return {
        allowed: false,
        reason: 'Weekly deposit limit exceeded',
        availableAmount: weeklyAvailable.toString(),
        usedAmount: weeklyUsed.toString(),
        limitAmount: weeklyLimit.toString(),
      };
    }

    // Check monthly limit
    const monthlyUsed = new Decimal(playerLimit.monthlyDepositUsed);
    const monthlyLimit = new Decimal(playerLimit.monthlyDepositLimit);
    const monthlyAvailable = monthlyLimit.minus(monthlyUsed);

    if (amount.gt(monthlyAvailable)) {
      return {
        allowed: false,
        reason: 'Monthly deposit limit exceeded',
        availableAmount: monthlyAvailable.toString(),
        usedAmount: monthlyUsed.toString(),
        limitAmount: monthlyLimit.toString(),
      };
    }

    return { allowed: true };
  }

  private validateWithdrawalLimits(playerLimit: PlayerLimit, amount: Decimal): LimitValidationResult {
    // Check min/max per transaction
    if (amount.lt(playerLimit.minWithdrawal)) {
      return {
        allowed: false,
        reason: `Minimum withdrawal is ${playerLimit.minWithdrawal}`,
        limitAmount: playerLimit.minWithdrawal,
      };
    }

    if (amount.gt(playerLimit.maxWithdrawal)) {
      return {
        allowed: false,
        reason: `Maximum withdrawal is ${playerLimit.maxWithdrawal}`,
        limitAmount: playerLimit.maxWithdrawal,
      };
    }

    // Check daily limit
    const dailyUsed = new Decimal(playerLimit.dailyWithdrawalUsed);
    const dailyLimit = new Decimal(playerLimit.dailyWithdrawalLimit);
    const dailyAvailable = dailyLimit.minus(dailyUsed);

    if (amount.gt(dailyAvailable)) {
      return {
        allowed: false,
        reason: 'Daily withdrawal limit exceeded',
        availableAmount: dailyAvailable.toString(),
        usedAmount: dailyUsed.toString(),
        limitAmount: dailyLimit.toString(),
      };
    }

    // Check weekly limit
    const weeklyUsed = new Decimal(playerLimit.weeklyWithdrawalUsed);
    const weeklyLimit = new Decimal(playerLimit.weeklyWithdrawalLimit);
    const weeklyAvailable = weeklyLimit.minus(weeklyUsed);

    if (amount.gt(weeklyAvailable)) {
      return {
        allowed: false,
        reason: 'Weekly withdrawal limit exceeded',
        availableAmount: weeklyAvailable.toString(),
        usedAmount: weeklyUsed.toString(),
        limitAmount: weeklyLimit.toString(),
      };
    }

    // Check monthly limit
    const monthlyUsed = new Decimal(playerLimit.monthlyWithdrawalUsed);
    const monthlyLimit = new Decimal(playerLimit.monthlyWithdrawalLimit);
    const monthlyAvailable = monthlyLimit.minus(monthlyUsed);

    if (amount.gt(monthlyAvailable)) {
      return {
        allowed: false,
        reason: 'Monthly withdrawal limit exceeded',
        availableAmount: monthlyAvailable.toString(),
        usedAmount: monthlyUsed.toString(),
        limitAmount: monthlyLimit.toString(),
      };
    }

    return { allowed: true };
  }

  private async resetLimitsIfNeeded(playerLimit: PlayerLimit): Promise<void> {
    const now = new Date();
    let needsSave = false;

    // Reset daily limits
    if (!playerLimit.dailyResetAt || now >= playerLimit.dailyResetAt) {
      playerLimit.dailyDepositUsed = '0';
      playerLimit.dailyWithdrawalUsed = '0';
      playerLimit.dailyResetAt = this.getNextDailyReset();
      needsSave = true;
    }

    // Reset weekly limits
    if (!playerLimit.weeklyResetAt || now >= playerLimit.weeklyResetAt) {
      playerLimit.weeklyDepositUsed = '0';
      playerLimit.weeklyWithdrawalUsed = '0';
      playerLimit.weeklyResetAt = this.getNextWeeklyReset();
      needsSave = true;
    }

    // Reset monthly limits
    if (!playerLimit.monthlyResetAt || now >= playerLimit.monthlyResetAt) {
      playerLimit.monthlyDepositUsed = '0';
      playerLimit.monthlyWithdrawalUsed = '0';
      playerLimit.monthlyResetAt = this.getNextMonthlyReset();
      needsSave = true;
    }

    if (needsSave) {
      await this.playerLimitRepo.save(playerLimit);
    }
  }

  private getNextDailyReset(): Date {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(0, 0, 0, 0);
    return tomorrow;
  }

  private getNextWeeklyReset(): Date {
    const now = new Date();
    const daysUntilMonday = (8 - now.getDay()) % 7 || 7;
    const nextMonday = new Date(now);
    nextMonday.setDate(nextMonday.getDate() + daysUntilMonday);
    nextMonday.setHours(0, 0, 0, 0);
    return nextMonday;
  }

  private getNextMonthlyReset(): Date {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    nextMonth.setHours(0, 0, 0, 0);
    return nextMonth;
  }
}
