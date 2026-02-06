import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { KafkaService, KafkaTopics } from './kafka.service';
import { BonusService } from '../../modules/bonus/bonus.service';
import { WageringService } from '../../modules/wagering/wagering.service';
import { LoyaltyService } from '../../modules/loyalty/loyalty.service';
import { GamificationService } from '../../modules/gamification/gamification.service';
import { normalizePlayerId } from '../../common/utils/player-id.util';

interface PlayerRegisteredEvent {
  playerId: string;
  email: string;
  tenantId: string;
  timestamp: string;
}

interface BetPlacedEvent {
  playerId: string;
  roundId?: string;
  betId?: string;
  transactionId?: string;  // Alternative to betId from aggregator
  amount?: number;
  betAmount?: number;      // Alternative field name from aggregator
  currency?: string;
  gameId?: string;
  gameCategory?: string;
  category?: string;       // Alternative field name from aggregator
  provider?: string;
  tenantId?: string;
  timestamp?: string;
}

interface BetWonEvent {
  playerId: string;
  roundId: string;
  betId: string;
  winAmount: number;
  currency: string;
  timestamp: string;
}

interface TransactionCompletedEvent {
  playerId: string;
  transactionId: string;
  type: 'DEPOSIT' | 'WITHDRAWAL' | 'BET' | 'WIN' | 'BONUS';
  amount: number;
  currency: string;
  timestamp: string;
}

interface WalletWithdrawalEvent {
  eventId: string;
  eventType: 'wallet.transactions.withdrawal';
  timestamp: string;
  payload: {
    transactionId: string;
    playerId: string;
    tenantId: string;
    walletId: string;
    amount: string;
    netAmount: string;
    feeAmount: string;
    currency: string;
    status: 'INITIATED' | 'PENDING_APPROVAL' | 'APPROVED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REJECTED';
    paymentMethod: string;
    providerCode: string;
    externalTransactionId?: string;
    initiatedAt: string;
    completedAt?: string;
    metadata: Record<string, any>;
  };
}

@Injectable()
export class KafkaListener implements OnModuleInit {
  private readonly logger = new Logger(KafkaListener.name);

  constructor(
    private readonly kafkaService: KafkaService,
    private readonly bonusService: BonusService,
    private readonly wageringService: WageringService,
    private readonly loyaltyService: LoyaltyService,
    private readonly gamificationService: GamificationService,
  ) {}

  async onModuleInit() {
    this.registerHandlers();
  }

  private registerHandlers() {
    // Handle player registration - check for welcome bonuses
    this.kafkaService.registerHandler(
      KafkaTopics.PLAYER_REGISTERED,
      this.handlePlayerRegistered.bind(this),
    );

    // Handle bet placed from gammatrix-core - track wagering progress
    this.kafkaService.registerHandler(
      KafkaTopics.BET_PLACED,
      this.handleBetPlaced.bind(this),
    );

    // Handle bet placed from aggregator/casino-engine - track wagering progress
    this.kafkaService.registerHandler(
      KafkaTopics.GAME_BET_PLACED,
      this.handleBetPlaced.bind(this),
    );

    // Handle bet won - award loyalty points
    this.kafkaService.registerHandler(
      KafkaTopics.BET_WON,
      this.handleBetWon.bind(this),
    );

    // Handle deposit completed - check for deposit bonuses
    this.kafkaService.registerHandler(
      KafkaTopics.TRANSACTION_COMPLETED,
      this.handleTransactionCompleted.bind(this),
    );

    // Handle withdrawal requests - validate wagering requirements
    this.kafkaService.registerHandler(
      KafkaTopics.WALLET_WITHDRAWAL,
      this.handleWithdrawalRequest.bind(this),
    );
  }

  /**
   * Handle new player registration
   * - Check for auto-claim welcome bonuses
   * - Initialize loyalty profile
   * - Initialize gamification profile
   */
  private async handlePlayerRegistered(event: PlayerRegisteredEvent) {
    const playerId = normalizePlayerId(event.playerId);
    this.logger.log(`Processing player registration: ${playerId}`);

    try {
      // Initialize loyalty for new player
      await this.loyaltyService.getOrCreatePlayerLoyalty(playerId);

      // Initialize gamification level
      await this.gamificationService.getOrCreatePlayerLevel(playerId);

      // Check for auto-claim welcome bonuses
      const welcomeBonuses = await this.bonusService.findAutoclaimBonuses(event.tenantId, 'WELCOME');
      for (const bonus of welcomeBonuses) {
        try {
          await this.bonusService.claimBonus(event.tenantId, {
            playerId,
            bonusId: bonus.id,
            playerTenantId: event.tenantId, // Player's tenant from registration event
          });
          this.logger.log(`Auto-claimed welcome bonus ${bonus.id} for player ${playerId}`);
        } catch (error) {
          this.logger.warn(`Failed to auto-claim bonus ${bonus.id}: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Error handling player registration: ${error.message}`);
    }
  }

  /**
   * Handle bet placed
   * - Track wagering progress for active bonuses
   * - Award gamification points
   */
  private async handleBetPlaced(event: BetPlacedEvent) {
    // Normalize field names (handle both aggregator and gammatrix-core formats)
    const normalizedEvent = {
      playerId: normalizePlayerId(event.playerId),
      betId: event.betId || event.transactionId || 'unknown',
      roundId: event.roundId,
      amount: event.amount ?? event.betAmount ?? 0,
      currency: event.currency,
      gameId: event.gameId,
      gameCategory: event.gameCategory || event.category || 'slots',
      provider: event.provider,
      tenantId: event.tenantId,
      timestamp: event.timestamp,
    };

    this.logger.debug(`Processing bet placed: ${normalizedEvent.betId} for player ${normalizedEvent.playerId}`);

    try {
      // Resolve tenantId - from event or from player's active bonuses
      const tenantId = await this.resolveTenantId(normalizedEvent.playerId, normalizedEvent.tenantId);

      if (!tenantId) {
        this.logger.warn(`Could not resolve tenantId for player ${normalizedEvent.playerId}, skipping gamification`);
      }

      // Get game contribution percentage based on category
      const contributionPercent = this.getGameContribution(normalizedEvent.gameCategory);

      // Track wagering for active bonuses
      await this.wageringService.trackWagering({
        playerId: normalizedEvent.playerId,
        betAmount: normalizedEvent.amount,
        gameId: normalizedEvent.gameId,
        gameCategory: normalizedEvent.gameCategory,
        contributionPercent,
      });

      // Award gamification points for betting (only if tenantId resolved)
      if (tenantId) {
        await this.gamificationService.awardPoints(
          normalizedEvent.playerId,
          tenantId,
          Math.floor(normalizedEvent.amount * 0.1),
          'bet_placed',
        );
      }

    } catch (error) {
      this.logger.error(`Error handling bet placed: ${error.message}`);
    }
  }

  /**
   * Resolve tenantId from event or by looking up player's bonus records
   */
  private async resolveTenantId(playerId: string, eventTenantId?: string): Promise<string | null> {
    if (eventTenantId) {
      return eventTenantId;
    }

    // Try to get tenantId from player's bonus records
    try {
      return await this.wageringService.getPlayerTenantId(playerId);
    } catch (error) {
      this.logger.debug(`Could not resolve tenantId from player bonuses: ${error.message}`);
    }

    return null;
  }

  /**
   * Handle bet won
   * - Award loyalty points
   * - Check achievements
   */
  private async handleBetWon(event: BetWonEvent) {
    const playerId = normalizePlayerId(event.playerId);
    this.logger.debug(`Processing bet won: ${event.betId} for player ${playerId}`);

    try {
      // Award loyalty points based on win
      await this.loyaltyService.awardPoints(
        playerId,
        Math.floor(event.winAmount * 0.05),
        'bet_win',
      );

      // Check achievements
      await this.gamificationService.checkAchievementsByType(playerId, 'WIN', {
        amount: event.winAmount,
      });

    } catch (error) {
      this.logger.error(`Error handling bet won: ${error.message}`);
    }
  }

  /**
   * Handle transaction completed
   * - Check for deposit bonuses
   * - Award loyalty points for deposits
   */
  private async handleTransactionCompleted(event: TransactionCompletedEvent) {
    if (event.type !== 'DEPOSIT') {
      return; // Only process deposits
    }

    const playerId = normalizePlayerId(event.playerId);
    this.logger.log(`Processing deposit: ${event.transactionId} for player ${playerId}`);

    try {
      // Award loyalty points for deposit
      await this.loyaltyService.awardPoints(
        playerId,
        Math.floor(event.amount * 0.1),
        'deposit',
      );

      // Check for auto-claim deposit bonuses (tenantId may not be available in all events)
      const tenantId = (event as any).tenantId || 'default';
      const depositBonuses = await this.bonusService.findAutoclaimBonuses(tenantId, 'DEPOSIT');
      for (const bonus of depositBonuses) {
        // Check if deposit meets minimum requirement
        if (bonus.minDeposit && event.amount < bonus.minDeposit) {
          continue;
        }

        try {
          await this.bonusService.claimBonus(tenantId, {
            playerId,
            bonusId: bonus.id,
            depositAmount: event.amount,
            playerTenantId: tenantId, // Player's tenant from deposit event
          });
          this.logger.log(`Auto-claimed deposit bonus ${bonus.id} for player ${playerId}`);
        } catch (error) {
          this.logger.warn(`Failed to auto-claim deposit bonus ${bonus.id}: ${error.message}`);
        }
      }

    } catch (error) {
      this.logger.error(`Error handling deposit: ${error.message}`);
    }
  }

  /**
   * Handle withdrawal request
   * - Check if player has incomplete wagering requirements
   * - Block withdrawal if wagering is not complete
   */
  private async handleWithdrawalRequest(event: WalletWithdrawalEvent) {
    const { payload } = event;

    // Only validate on INITIATED or PENDING_APPROVAL status
    if (!['INITIATED', 'PENDING_APPROVAL'].includes(payload.status)) {
      return;
    }

    const playerId = normalizePlayerId(payload.playerId);
    this.logger.log(`Validating withdrawal ${payload.transactionId} for player ${playerId}`);

    try {
      // Get all active/wagering bonuses for this player
      const wageringProgress = await this.wageringService.getPlayerWageringProgress(
        playerId,
        payload.tenantId,
      );

      // Filter to only incomplete bonuses
      const incompleteWagering = wageringProgress.filter(
        (bonus) => bonus.remaining > 0,
      );

      if (incompleteWagering.length > 0) {
        this.logger.warn(
          `Withdrawal blocked for player ${playerId}: ${incompleteWagering.length} bonus(es) with incomplete wagering`,
        );

        // Publish withdrawal blocked event for money-matrix to handle
        await this.kafkaService.publishWithdrawalBlocked({
          playerId,
          tenantId: payload.tenantId,
          transactionId: payload.transactionId,
          reason: 'INCOMPLETE_WAGERING',
          incompleteWagering: incompleteWagering.map((bonus) => ({
            playerBonusId: bonus.playerBonusId,
            bonusName: bonus.bonusName,
            wageringRequired: bonus.wageringRequired,
            wageringCompleted: bonus.wageringCompleted,
            remaining: bonus.remaining,
          })),
        });

        this.logger.log(
          `Published withdrawal blocked event for transaction ${payload.transactionId}`,
        );
      } else {
        this.logger.debug(
          `Withdrawal ${payload.transactionId} passed wagering validation`,
        );
      }
    } catch (error) {
      this.logger.error(`Error validating withdrawal: ${error.message}`);
    }
  }

  /**
   * Get game contribution percentage based on category
   */
  private getGameContribution(gameCategory?: string): number {
    const contributions: Record<string, number> = {
      'slots': 100,
      'slot': 100,
      'table-games': 10,
      'table_games': 10,
      'blackjack': 10,
      'roulette': 20,
      'poker': 10,
      'live-casino': 10,
      'live_casino': 10,
      'video-poker': 10,
      'scratch-cards': 100,
      'lottery': 0,
      'sports': 0,
    };

    return contributions[gameCategory?.toLowerCase() || 'slots'] ?? 100;
  }
}
