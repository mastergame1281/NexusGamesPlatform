import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, MoreThan, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AbuseFlag } from './entities/abuse-flag.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { WageringTransaction } from '../wagering/entities/wagering-transaction.entity';
import {
  DuplicateCheckResult,
  ValidationResult,
  AbuseDetectionResult,
  AbusePattern,
  ABUSE_PREVENTION_RULES,
  AbuseFlagStatus,
  AbuseFlagSeverity,
  AbuseEventType,
} from './types/abuse-prevention.types';
import dayjs from 'dayjs';

interface PlayerMetadata {
  ipAddress?: string;
  deviceFingerprint?: string;
  paymentMethods?: string[];
  email?: string;
  registrationDate?: Date;
}

@Injectable()
export class AbusePreventionService {
  private readonly logger = new Logger(AbusePreventionService.name);

  constructor(
    @InjectRepository(AbuseFlag)
    private abuseFlagRepo: Repository<AbuseFlag>,
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(Bonus)
    private bonusRepo: Repository<Bonus>,
    @InjectRepository(WageringTransaction)
    private wageringTransactionRepo: Repository<WageringTransaction>,
    private eventEmitter: EventEmitter2,
  ) {}

  /**
   * Check for duplicate accounts based on IP, device, payment method, and email patterns
   */
  async checkDuplicateAccount(
    playerId: string,
    tenantId: string,
    metadata: PlayerMetadata,
  ): Promise<DuplicateCheckResult> {
    if (!ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkIP &&
        !ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkDevice &&
        !ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkPaymentMethod) {
      return { isDuplicate: false, riskScore: 0 };
    }

    const linkedAccounts: string[] = [];
    let matchType: 'ip' | 'device' | 'payment_method' | 'email_pattern' | undefined;
    let riskScore = 0;
    const details: Record<string, any> = {};

    // Check IP address matches
    if (ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkIP && metadata.ipAddress) {
      const ipMatches = await this.findPlayersByIP(tenantId, metadata.ipAddress, playerId);
      if (ipMatches.length > 0) {
        linkedAccounts.push(...ipMatches);
        matchType = 'ip';
        riskScore += 30;
        details.ipMatches = ipMatches.length;
        this.logger.warn(`Player ${playerId} has IP matches: ${ipMatches.length} accounts`);
      }
    }

    // Check device fingerprint matches
    if (ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkDevice && metadata.deviceFingerprint) {
      const deviceMatches = await this.findPlayersByDevice(tenantId, metadata.deviceFingerprint, playerId);
      if (deviceMatches.length > 0) {
        linkedAccounts.push(...deviceMatches);
        matchType = matchType || 'device';
        riskScore += 40;
        details.deviceMatches = deviceMatches.length;
        this.logger.warn(`Player ${playerId} has device matches: ${deviceMatches.length} accounts`);
      }
    }

    // Check payment method matches
    if (ABUSE_PREVENTION_RULES.DUPLICATE_DETECTION.checkPaymentMethod && metadata.paymentMethods?.length) {
      const paymentMatches = await this.findPlayersByPaymentMethod(
        tenantId,
        metadata.paymentMethods,
        playerId,
      );
      if (paymentMatches.length > 0) {
        linkedAccounts.push(...paymentMatches);
        matchType = matchType || 'payment_method';
        riskScore += 50;
        details.paymentMatches = paymentMatches.length;
        this.logger.warn(`Player ${playerId} has payment method matches: ${paymentMatches.length} accounts`);
      }
    }

    // Check email pattern matches (e.g., user+1@example.com, user+2@example.com)
    if (metadata.email) {
      const emailMatches = await this.findPlayersByEmailPattern(tenantId, metadata.email, playerId);
      if (emailMatches.length > 0) {
        linkedAccounts.push(...emailMatches);
        matchType = matchType || 'email_pattern';
        riskScore += 25;
        details.emailMatches = emailMatches.length;
        this.logger.warn(`Player ${playerId} has email pattern matches: ${emailMatches.length} accounts`);
      }
    }

    const uniqueLinkedAccounts = [...new Set(linkedAccounts)];
    const isDuplicate = uniqueLinkedAccounts.length > 0;

    if (isDuplicate) {
      // Create abuse flag for duplicate account detection
      await this.flagForReview(
        playerId,
        tenantId,
        AbuseEventType.DUPLICATE_ACCOUNT_DETECTED,
        `Potential duplicate account detected: ${matchType}`,
        {
          matchType,
          linkedAccounts: uniqueLinkedAccounts,
          details,
          metadata,
        },
        riskScore >= 50 ? AbuseFlagSeverity.HIGH : AbuseFlagSeverity.MEDIUM,
      );
    }

    return {
      isDuplicate,
      matchType,
      linkedAccounts: uniqueLinkedAccounts,
      riskScore: Math.min(100, riskScore),
      details,
    };
  }

  /**
   * Validate wagering bet against bonus rules (max bet, game restrictions)
   */
  async validateWageringBet(
    bonusId: string,
    playerId: string,
    tenantId: string,
    betAmount: number,
    gameId: string,
  ): Promise<ValidationResult> {
    const bonus = await this.bonusRepo.findOne({
      where: { id: bonusId, tenantId },
    });

    if (!bonus) {
      return {
        isValid: false,
        reason: 'Bonus not found',
      };
    }

    // Check max bet enforcement
    if (ABUSE_PREVENTION_RULES.MAX_BET_ENFORCEMENT.enabled) {
      const maxBet = bonus.termsAndConditions?.maxBetWhileWagering;
      if (maxBet && betAmount > maxBet) {
        this.logger.warn(
          `Max bet violation: Player ${playerId}, Bet ${betAmount}, Max ${maxBet}`,
        );

        if (ABUSE_PREVENTION_RULES.MAX_BET_ENFORCEMENT.blockExceedingBets) {
          await this.flagForReview(
            playerId,
            tenantId,
            AbuseEventType.MAX_BET_VIOLATION,
            `Bet amount ${betAmount} exceeds maximum ${maxBet}`,
            {
              bonusId,
              betAmount,
              maxBet,
              gameId,
            },
            AbuseFlagSeverity.MEDIUM,
          );

          return {
            isValid: false,
            reason: `Bet amount exceeds maximum allowed (${maxBet})`,
            violationType: 'MAX_BET',
            riskScore: 60,
          };
        }
      }
    }

    // Check game eligibility
    if (ABUSE_PREVENTION_RULES.GAME_ELIGIBILITY.enabled) {
      const excludedGames = bonus.termsAndConditions?.excludedGames || [];
      if (excludedGames.includes(gameId)) {
        this.logger.warn(
          `Game restriction violation: Player ${playerId}, Game ${gameId}`,
        );

        if (ABUSE_PREVENTION_RULES.GAME_ELIGIBILITY.blockExcludedGames) {
          await this.flagForReview(
            playerId,
            tenantId,
            AbuseEventType.GAME_RESTRICTION_VIOLATION,
            `Attempted to play excluded game ${gameId}`,
            {
              bonusId,
              gameId,
              excludedGames,
            },
            AbuseFlagSeverity.LOW,
          );

          return {
            isValid: false,
            reason: 'This game is not eligible for bonus wagering',
            violationType: 'GAME_RESTRICTED',
            riskScore: 40,
          };
        }
      }

      // Check eligible games (whitelist)
      const eligibleGames = bonus.termsAndConditions?.eligibleGames;
      if (eligibleGames && eligibleGames.length > 0 && !eligibleGames.includes(gameId)) {
        if (ABUSE_PREVENTION_RULES.GAME_ELIGIBILITY.blockExcludedGames) {
          return {
            isValid: false,
            reason: 'This game is not eligible for bonus wagering',
            violationType: 'GAME_RESTRICTED',
            riskScore: 40,
          };
        }
      }
    }

    return {
      isValid: true,
      riskScore: 0,
    };
  }

  /**
   * Detect various abuse patterns for a player
   */
  async detectAbusePatterns(
    playerId: string,
    tenantId: string,
  ): Promise<AbuseDetectionResult> {
    const patterns: AbusePattern[] = [];
    let totalRiskScore = 0;

    // Check for low wagering patterns
    const lowWageringPattern = await this.detectLowWagering(playerId, tenantId);
    if (lowWageringPattern) {
      patterns.push(lowWageringPattern);
      totalRiskScore += 30;
    }

    // Check for max bet violations
    const maxBetPattern = await this.detectMaxBetViolations(playerId, tenantId);
    if (maxBetPattern) {
      patterns.push(maxBetPattern);
      totalRiskScore += 40;
    }

    // Check for game abuse (playing only high contribution games)
    const gameAbusePattern = await this.detectGameAbuse(playerId, tenantId);
    if (gameAbusePattern) {
      patterns.push(gameAbusePattern);
      totalRiskScore += 25;
    }

    // Check for rapid bonus claiming
    const rapidClaimingPattern = await this.detectRapidClaiming(playerId, tenantId);
    if (rapidClaimingPattern) {
      patterns.push(rapidClaimingPattern);
      totalRiskScore += 35;
    }

    // Check for bonus stacking attempts
    const stackingPattern = await this.detectBonusStacking(playerId, tenantId);
    if (stackingPattern) {
      patterns.push(stackingPattern);
      totalRiskScore += 50;
    }

    const isAbusive = patterns.length >= 2 || totalRiskScore >= 70;
    let recommendation: 'allow' | 'review' | 'block' = 'allow';

    if (isAbusive) {
      if (totalRiskScore >= 80 || patterns.some(p => p.severity === 'CRITICAL')) {
        recommendation = 'block';
      } else {
        recommendation = 'review';
      }

      // Create comprehensive abuse flag
      await this.flagForReview(
        playerId,
        tenantId,
        AbuseEventType.ABUSE_PATTERN_DETECTED,
        `Multiple abuse patterns detected (${patterns.length} patterns)`,
        {
          patterns: patterns.map(p => ({
            type: p.type,
            severity: p.severity,
            description: p.description,
          })),
          totalRiskScore,
          recommendation,
        },
        totalRiskScore >= 80 ? AbuseFlagSeverity.CRITICAL : AbuseFlagSeverity.HIGH,
      );
    }

    return {
      isAbusive,
      patterns,
      riskScore: Math.min(100, totalRiskScore),
      recommendation,
      metadata: {
        patternsCount: patterns.length,
        highestSeverity: patterns.reduce((max, p) => {
          const severities = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 };
          const current = severities[p.severity];
          const maxVal = severities[max];
          return current > maxVal ? p.severity : max;
        }, 'LOW' as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'),
      },
    };
  }

  /**
   * Flag a player for manual review
   */
  async flagForReview(
    playerId: string,
    tenantId: string,
    eventType: AbuseEventType,
    reason: string,
    evidence: Record<string, any>,
    severity: AbuseFlagSeverity = AbuseFlagSeverity.MEDIUM,
  ): Promise<void> {
    const flag = this.abuseFlagRepo.create({
      tenantId,
      playerId,
      eventType,
      status: AbuseFlagStatus.PENDING,
      severity,
      reason,
      evidence,
      riskScore: this.calculateRiskScore(eventType, evidence),
      bonusId: evidence.bonusId,
      playerBonusId: evidence.playerBonusId,
    });

    await this.abuseFlagRepo.save(flag);

    this.eventEmitter.emit('abuse.flagged', {
      flagId: flag.id,
      playerId,
      tenantId,
      eventType,
      severity,
      reason,
    });

    this.logger.warn(
      `Player ${playerId} flagged for review: ${eventType} - ${reason}`,
    );
  }

  /**
   * Check if player can claim bonus (bonus stacking prevention)
   */
  async canClaimBonus(playerId: string, tenantId: string): Promise<ValidationResult> {
    if (!ABUSE_PREVENTION_RULES.BONUS_STACKING.enabled) {
      return { isValid: true };
    }

    // Count only real active bonuses (exclude zero-amount promotional flags like
    // Cricket Special, Monthly Loyalty Reward, etc. where bonusAmount=0 AND wageringRequired=0)
    const activeBonuses = await this.playerBonusRepo.find({
      where: {
        playerId,
        tenantId,
        status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
      },
    });

    const realActiveBonusCount = activeBonuses.filter(pb => {
      const amount = Number(pb.bonusAmount) || 0;
      const wagering = Number(pb.wageringRequired) || 0;
      return amount > 0 || wagering > 0;
    }).length;

    const maxActive = ABUSE_PREVENTION_RULES.BONUS_STACKING.maxActiveBonus;

    if (realActiveBonusCount >= maxActive) {
      this.logger.warn(
        `Bonus stacking blocked: Player ${playerId} has ${realActiveBonusCount} real active bonuses`,
      );

      await this.flagForReview(
        playerId,
        tenantId,
        AbuseEventType.BONUS_STACKING_BLOCKED,
        `Attempted to claim bonus with ${realActiveBonusCount} active bonuses (max: ${maxActive})`,
        {
          activeBonusCount: realActiveBonusCount,
          maxActive,
        },
        AbuseFlagSeverity.LOW,
      );

      return {
        isValid: false,
        reason: `You can only have ${maxActive} active bonus at a time`,
        violationType: 'BONUS_STACKING',
        riskScore: 30,
      };
    }

    return { isValid: true, riskScore: 0 };
  }

  /**
   * Get all abuse flags for a player
   */
  async getPlayerFlags(
    playerId: string,
    tenantId: string,
    status?: AbuseFlagStatus,
  ): Promise<AbuseFlag[]> {
    const where: any = { playerId, tenantId };
    if (status) {
      where.status = status;
    }

    return this.abuseFlagRepo.find({
      where,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Update abuse flag status
   */
  async updateFlagStatus(
    flagId: string,
    status: AbuseFlagStatus,
    reviewedBy: string,
    reviewNotes?: string,
    resolutionAction?: string,
  ): Promise<AbuseFlag> {
    const flag = await this.abuseFlagRepo.findOne({ where: { id: flagId } });
    if (!flag) {
      throw new Error('Abuse flag not found');
    }

    flag.status = status;
    flag.reviewedBy = reviewedBy;
    flag.reviewedAt = new Date();
    flag.reviewNotes = reviewNotes;
    flag.resolutionAction = resolutionAction;

    return this.abuseFlagRepo.save(flag);
  }

  // Private helper methods for pattern detection

  private async detectLowWagering(
    playerId: string,
    tenantId: string,
  ): Promise<AbusePattern | null> {
    const completedBonuses = await this.playerBonusRepo.find({
      where: {
        playerId,
        tenantId,
        status: PlayerBonusStatus.COMPLETED,
      },
      order: { completedAt: 'DESC' },
      take: 5,
    });

    if (completedBonuses.length < 2) return null;

    const lowWageringBonuses = completedBonuses.filter(bonus => {
      const ratio = bonus.wageringCompleted / bonus.wageringRequired;
      return ratio < ABUSE_PREVENTION_RULES.LOW_WAGERING_DETECTION.minWageringRatio;
    });

    if (lowWageringBonuses.length >= 2) {
      return {
        type: 'LOW_WAGERING',
        severity: 'MEDIUM',
        description: `${lowWageringBonuses.length} bonuses completed with minimal wagering`,
        evidence: {
          count: lowWageringBonuses.length,
          bonuses: lowWageringBonuses.map(b => ({
            id: b.id,
            ratio: (b.wageringCompleted / b.wageringRequired).toFixed(2),
          })),
        },
        detectedAt: new Date(),
      };
    }

    return null;
  }

  private async detectMaxBetViolations(
    playerId: string,
    tenantId: string,
  ): Promise<AbusePattern | null> {
    const recentFlags = await this.abuseFlagRepo.find({
      where: {
        playerId,
        tenantId,
        eventType: AbuseEventType.MAX_BET_VIOLATION,
        createdAt: MoreThan(dayjs().subtract(7, 'days').toDate()),
      },
    });

    if (recentFlags.length >= 3) {
      return {
        type: 'MAX_BET_VIOLATION',
        severity: 'HIGH',
        description: `${recentFlags.length} max bet violations in the last 7 days`,
        evidence: {
          count: recentFlags.length,
          violations: recentFlags.map(f => ({
            date: f.createdAt,
            evidence: f.evidence,
          })),
        },
        detectedAt: new Date(),
      };
    }

    return null;
  }

  private async detectGameAbuse(
    playerId: string,
    tenantId: string,
  ): Promise<AbusePattern | null> {
    const recentTransactions = await this.wageringTransactionRepo
      .createQueryBuilder('t')
      .innerJoin('t.playerBonus', 'pb')
      .where('t.playerId = :playerId', { playerId })
      .andWhere('pb.tenantId = :tenantId', { tenantId })
      .andWhere('t.createdAt > :date', { date: dayjs().subtract(7, 'days').toDate() })
      .getMany();

    if (recentTransactions.length < 10) return null;

    // Check if player only plays high contribution games
    const highContribTransactions = recentTransactions.filter(
      t => t.contributionRate >= 90,
    );
    const ratio = highContribTransactions.length / recentTransactions.length;

    if (ratio > 0.95 && recentTransactions.length > 20) {
      return {
        type: 'GAME_ABUSE',
        severity: 'MEDIUM',
        description: 'Player exclusively plays high-contribution games',
        evidence: {
          totalBets: recentTransactions.length,
          highContribBets: highContribTransactions.length,
          ratio: ratio.toFixed(2),
        },
        detectedAt: new Date(),
      };
    }

    return null;
  }

  private async detectRapidClaiming(
    playerId: string,
    tenantId: string,
  ): Promise<AbusePattern | null> {
    const recentClaims = await this.playerBonusRepo.find({
      where: {
        playerId,
        tenantId,
        createdAt: MoreThan(dayjs().subtract(24, 'hours').toDate()),
      },
    });

    if (recentClaims.length >= 5) {
      return {
        type: 'RAPID_CLAIMING',
        severity: 'HIGH',
        description: `${recentClaims.length} bonuses claimed in 24 hours`,
        evidence: {
          count: recentClaims.length,
          claims: recentClaims.map(c => ({
            id: c.id,
            claimedAt: c.createdAt,
          })),
        },
        detectedAt: new Date(),
      };
    }

    return null;
  }

  private async detectBonusStacking(
    playerId: string,
    tenantId: string,
  ): Promise<AbusePattern | null> {
    const recentFlags = await this.abuseFlagRepo.find({
      where: {
        playerId,
        tenantId,
        eventType: AbuseEventType.BONUS_STACKING_BLOCKED,
        createdAt: MoreThan(dayjs().subtract(7, 'days').toDate()),
      },
    });

    if (recentFlags.length >= 3) {
      return {
        type: 'MULTI_ACCOUNT',
        severity: 'CRITICAL',
        description: `${recentFlags.length} bonus stacking attempts blocked`,
        evidence: {
          count: recentFlags.length,
          attempts: recentFlags.map(f => ({
            date: f.createdAt,
            evidence: f.evidence,
          })),
        },
        detectedAt: new Date(),
      };
    }

    return null;
  }

  private async findPlayersByIP(
    tenantId: string,
    ipAddress: string,
    excludePlayerId: string,
  ): Promise<string[]> {
    // This would typically query player metadata from auth-service or a player metadata table
    // For now, return empty array - this should be implemented with actual player metadata storage
    return [];
  }

  private async findPlayersByDevice(
    tenantId: string,
    deviceFingerprint: string,
    excludePlayerId: string,
  ): Promise<string[]> {
    // This would typically query player metadata from auth-service or a player metadata table
    return [];
  }

  private async findPlayersByPaymentMethod(
    tenantId: string,
    paymentMethods: string[],
    excludePlayerId: string,
  ): Promise<string[]> {
    // This would typically query payment data from money-matrix or transaction history
    return [];
  }

  private async findPlayersByEmailPattern(
    tenantId: string,
    email: string,
    excludePlayerId: string,
  ): Promise<string[]> {
    // Extract base email (e.g., user@example.com from user+1@example.com)
    const baseEmail = email.split('+')[0];
    // This would query auth-service for similar email patterns
    return [];
  }

  private calculateRiskScore(eventType: AbuseEventType, evidence: Record<string, any>): number {
    const baseScores: Record<AbuseEventType, number> = {
      [AbuseEventType.MAX_BET_VIOLATION]: 60,
      [AbuseEventType.BONUS_STACKING_BLOCKED]: 30,
      [AbuseEventType.DUPLICATE_ACCOUNT_DETECTED]: 70,
      [AbuseEventType.ABUSE_PATTERN_DETECTED]: 80,
      [AbuseEventType.PLAYER_FLAGGED_FOR_REVIEW]: 50,
      [AbuseEventType.GAME_RESTRICTION_VIOLATION]: 40,
      [AbuseEventType.LOW_WAGERING_DETECTED]: 35,
    };

    return baseScores[eventType] || 50;
  }
}
