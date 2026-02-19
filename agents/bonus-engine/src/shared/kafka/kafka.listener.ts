import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KafkaService, KafkaTopics } from './kafka.service';
import { WageringService } from '../../modules/wagering/wagering.service';
import { LoyaltyService } from '../../modules/loyalty/loyalty.service';
import { GamificationService } from '../../modules/gamification/gamification.service';
import { DepositWagering, DepositWageringStatus } from '../../modules/bonus/entities/deposit-wagering.entity';
import { normalizePlayerId } from '../../common/utils/player-id.util';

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
  amount?: number;       // Alternative field name from gammatrix-core
  currency: string;
  tenantId?: string;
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
    private readonly wageringService: WageringService,
    private readonly loyaltyService: LoyaltyService,
    private readonly gamificationService: GamificationService,
    @InjectRepository(DepositWagering)
    private readonly depositWageringRepo: Repository<DepositWagering>,
  ) {}

  async onModuleInit() {
    this.registerHandlers();
  }

  private registerHandlers() {
    // NOTE: PLAYER_REGISTERED handler is in player-events.handler.ts (more complete logic with affiliate handling)
    // Do NOT register a duplicate handler here to avoid double welcome bonus claims.

    // Handle bet placed from gammatrix-core (canonical source) - track wagering progress
    this.kafkaService.registerHandler(
      KafkaTopics.BET_PLACED,
      this.handleBetPlaced.bind(this),
    );

    // NOTE: GAME_BET_PLACED (game.bet.placed) is NOT subscribed here to avoid double-counting bets.
    // gammatrix.bet.placed is the canonical bet source.

    // Handle bet won - award loyalty points
    this.kafkaService.registerHandler(
      KafkaTopics.BET_WON,
      this.handleBetWon.bind(this),
    );

    // NOTE: TRANSACTION_COMPLETED handler is in player-events.handler.ts (more complete logic)
    // Do NOT register a duplicate handler here to avoid double-processing deposits.

    // Handle withdrawal requests - validate wagering requirements
    this.kafkaService.registerHandler(
      KafkaTopics.WALLET_WITHDRAWAL,
      this.handleWithdrawalRequest.bind(this),
    );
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

      // Track wagering for active bonuses
      // Contribution rate is resolved by wagering.service.ts (single source of truth)
      const wageringTracked = await this.wageringService.trackWagering({
        playerId: normalizedEvent.playerId,
        tenantId: tenantId || undefined,
        betAmount: normalizedEvent.amount,
        gameId: normalizedEvent.gameId,
        gameCategory: normalizedEvent.gameCategory,
        betId: normalizedEvent.betId,
      });

      // Award gamification points only if wagering was actually tracked (not a duplicate)
      if (wageringTracked && tenantId) {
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
    const winAmount = event.winAmount ?? event.amount ?? 0;
    this.logger.debug(`Processing bet won: ${event.betId} for player ${playerId}`);

    try {
      // Resolve tenantId - from event or from player's existing records
      const tenantId = await this.resolveTenantId(playerId, event.tenantId);

      if (!tenantId) {
        this.logger.warn(`Could not resolve tenantId for player ${playerId}, skipping bet won processing`);
        return;
      }

      // Award loyalty points based on win
      await this.loyaltyService.awardPoints(
        playerId,
        Math.floor(winAmount * 0.05),
        'bet_win',
        tenantId,
      );

      // Check achievements
      await this.gamificationService.checkAchievementsByType(playerId, 'WIN', {
        amount: winAmount,
      });

    } catch (error) {
      this.logger.error(`Error handling bet won: ${error.message}`);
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

      // Also check for pending deposit wagering (1x AML requirement)
      const pendingDepositWagering = await this.depositWageringRepo.find({
        where: {
          playerId,
          status: DepositWageringStatus.PENDING,
        },
      });

      const hasIncompleteBonus = incompleteWagering.length > 0;
      const hasIncompleteDeposit = pendingDepositWagering.length > 0;

      if (hasIncompleteBonus || hasIncompleteDeposit) {
        const reasons: string[] = [];
        if (hasIncompleteBonus) reasons.push('INCOMPLETE_WAGERING');
        if (hasIncompleteDeposit) reasons.push('INCOMPLETE_DEPOSIT_WAGERING');

        this.logger.warn(
          `Withdrawal blocked for player ${playerId}: ${incompleteWagering.length} bonus(es) with incomplete wagering, ${pendingDepositWagering.length} pending deposit wagering(s)`,
        );

        // Publish withdrawal blocked event for money-matrix to handle
        await this.kafkaService.publishWithdrawalBlocked({
          playerId,
          tenantId: payload.tenantId,
          transactionId: payload.transactionId,
          reason: reasons.join(','),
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

}
