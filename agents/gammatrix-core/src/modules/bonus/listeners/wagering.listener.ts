import { Injectable, Logger } from '@nestjs/common';
import { WageringService } from '../services/wagering.service';
import { LoyaltyService } from '../services/loyalty.service';
import { GamificationService } from '../services/gamification.service';
import { AchievementType } from '../entities/achievement.entity';

@Injectable()
export class WageringListener {
  private readonly logger = new Logger(WageringListener.name);

  constructor(
    private readonly wageringService: WageringService,
    private readonly loyaltyService: LoyaltyService,
    private readonly gamificationService: GamificationService,
  ) {}

  /**
   * Handle bet placed event from casino engine
   */
  async handleBetPlaced(data: {
    playerId: string;
    transactionId: string;
    gameId: string;
    category: string;
    betAmount: number;
    currency: string;
    timestamp: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing bet placed: ${data.transactionId}`);

      // Track wagering for active bonuses
      await this.wageringService.trackWagering({
        playerId: data.playerId,
        transactionId: data.transactionId,
        gameId: data.gameId,
        category: data.category,
        betAmount: data.betAmount,
      });

      // Award loyalty points
      await this.loyaltyService.trackWagering(data.playerId, data.betAmount);

      // Track achievement progress (wagering milestones)
      await this.gamificationService.trackAchievementProgress(
        data.playerId,
        AchievementType.WAGERING_MILESTONE,
        data.betAmount,
        { gameId: data.gameId, category: data.category },
      );

      // Track mission progress (wagering objectives)
      await this.gamificationService.trackMissionProgress(
        data.playerId,
        'wager',
        data.betAmount,
        { gameId: data.gameId },
      );

      this.logger.debug(`Bet processed successfully: ${data.transactionId}`);
    } catch (error) {
      this.logger.error(`Failed to process bet: ${error.message}`, error.stack);
      throw error;
    }
  }

  /**
   * Handle game round completed event
   */
  async handleGameRoundCompleted(data: {
    playerId: string;
    gameId: string;
    roundId: string;
    betAmount: number;
    winAmount: number;
    currency: string;
    timestamp: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing game round: ${data.roundId}`);

      // Track win achievements
      if (data.winAmount > 0) {
        await this.gamificationService.trackAchievementProgress(
          data.playerId,
          AchievementType.GAME_SPECIFIC,
          1,
          { gameId: data.gameId, winAmount: data.winAmount },
        );
      }

      // Track mission progress (play game objectives)
      await this.gamificationService.trackMissionProgress(
        data.playerId,
        'play_game',
        1,
        { gameId: data.gameId },
      );

      this.logger.debug(`Game round processed: ${data.roundId}`);
    } catch (error) {
      this.logger.error(`Failed to process game round: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle deposit completed event
   */
  async handleDepositCompleted(data: {
    playerId: string;
    transactionId: string;
    amount: number;
    currency: string;
    paymentMethod: string;
    timestamp: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing deposit: ${data.transactionId}`);

      // Track deposit for loyalty points
      await this.loyaltyService.trackDeposit(data.playerId, data.amount);

      // Track first deposit achievement
      await this.gamificationService.trackAchievementProgress(
        data.playerId,
        AchievementType.FIRST_DEPOSIT,
        data.amount,
        { paymentMethod: data.paymentMethod },
      );

      // Track mission progress (deposit objectives)
      await this.gamificationService.trackMissionProgress(
        data.playerId,
        'deposit',
        data.amount,
      );

      this.logger.debug(`Deposit processed: ${data.transactionId}`);
    } catch (error) {
      this.logger.error(`Failed to process deposit: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle player registered event
   */
  async handlePlayerRegistered(data: {
    playerId: string;
    tenantId: string;
    registrationDate: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing player registration: ${data.playerId}`);

      // Initialize loyalty program
      await this.loyaltyService.initializePlayerLoyalty(data.playerId, data.tenantId);

      // Track registration achievement
      await this.gamificationService.trackAchievementProgress(
        data.playerId,
        AchievementType.REGISTRATION,
        1,
      );

      // Assign daily missions
      await this.gamificationService.assignMissionsToPlayer(
        data.playerId,
        data.tenantId,
      );

      this.logger.debug(`Player registration processed: ${data.playerId}`);
    } catch (error) {
      this.logger.error(`Failed to process registration: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle win streak event
   */
  async handleWinStreak(data: {
    playerId: string;
    streakCount: number;
    gameId: string;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing win streak: ${data.playerId}`);

      // Track win streak achievement
      await this.gamificationService.trackAchievementProgress(
        data.playerId,
        AchievementType.WIN_STREAK,
        data.streakCount,
        { gameId: data.gameId },
      );

      // Track mission progress (win streak objectives)
      await this.gamificationService.trackMissionProgress(
        data.playerId,
        'streak',
        data.streakCount,
      );

      this.logger.debug(`Win streak processed: ${data.playerId}`);
    } catch (error) {
      this.logger.error(`Failed to process win streak: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle referral completed event
   */
  async handleReferralCompleted(data: {
    referrerId: string;
    referredPlayerId: string;
    timestamp: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing referral: ${data.referrerId}`);

      // Track referral achievement
      await this.gamificationService.trackAchievementProgress(
        data.referrerId,
        AchievementType.REFERRAL,
        1,
        { referredPlayerId: data.referredPlayerId },
      );

      this.logger.debug(`Referral processed: ${data.referrerId}`);
    } catch (error) {
      this.logger.error(`Failed to process referral: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle daily login event
   */
  async handleDailyLogin(data: {
    playerId: string;
    consecutiveDays: number;
    timestamp: Date;
  }): Promise<void> {
    try {
      this.logger.debug(`Processing daily login: ${data.playerId}`);

      // Track daily login achievement
      await this.gamificationService.trackAchievementProgress(
        data.playerId,
        AchievementType.DAILY_LOGIN,
        data.consecutiveDays,
      );

      this.logger.debug(`Daily login processed: ${data.playerId}`);
    } catch (error) {
      this.logger.error(`Failed to process daily login: ${error.message}`, error.stack);
    }
  }
}
