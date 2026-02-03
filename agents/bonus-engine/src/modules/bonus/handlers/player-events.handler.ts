import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { BonusService } from '../bonus.service';
import { KafkaService, KafkaTopics } from '../../../shared/kafka/kafka.service';
import { BonusType, BonusStatus } from '../entities/bonus.entity';

interface PlayerRegisteredEvent {
  playerId: string;
  tenantId: string;
  email?: string;
  affiliateCode?: string;
  country?: string;
}

interface PlayerDepositedEvent {
  playerId: string;
  tenantId: string;
  amount: number;
  currency: string;
  transactionId: string;
  isFirstDeposit: boolean;
  walletId?: string;
}

interface BetPlacedEvent {
  playerId: string;
  tenantId?: string;
  betId?: string;
  transactionId?: string;  // Alternative to betId from aggregator
  amount?: number;
  betAmount?: number;      // Alternative field name from aggregator
  gameId?: string;
  gameType?: string;
  gameCategory?: string;
  category?: string;       // Alternative field name from aggregator
}

@Injectable()
export class PlayerEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(PlayerEventsHandler.name);

  constructor(
    private readonly bonusService: BonusService,
    private readonly kafkaService: KafkaService,
  ) {}

  async onModuleInit() {
    // Register handlers for incoming Kafka events
    this.kafkaService.registerHandler(
      KafkaTopics.PLAYER_REGISTERED,
      this.handlePlayerRegistered.bind(this),
    );

    this.kafkaService.registerHandler(
      KafkaTopics.TRANSACTION_COMPLETED,
      this.handleTransactionCompleted.bind(this),
    );

    this.kafkaService.registerHandler(
      KafkaTopics.BET_PLACED,
      this.handleBetPlaced.bind(this),
    );

    // Handle bet placed from aggregator/casino-engine
    this.kafkaService.registerHandler(
      KafkaTopics.GAME_BET_PLACED,
      this.handleBetPlaced.bind(this),
    );

    this.logger.log('Player event handlers registered');
  }

  /**
   * Handle player registration - auto-assign welcome bonuses
   */
  async handlePlayerRegistered(data: PlayerRegisteredEvent): Promise<void> {
    const { playerId, tenantId, affiliateCode } = data;

    if (!tenantId) {
      this.logger.warn(`Player registered event missing tenantId: ${playerId}`);
      return;
    }

    this.logger.log(`Processing player.registered for ${playerId} (tenant: ${tenantId})`);

    try {
      // Find welcome bonuses for this tenant that are auto-claim
      const welcomeBonuses = await this.bonusService.findAutoclaimBonuses(tenantId, BonusType.WELCOME);

      for (const bonus of welcomeBonuses) {
        try {
          await this.bonusService.claimBonus(tenantId, {
            playerId,
            bonusId: bonus.id,
            playerTenantId: tenantId, // Player's tenant from registration event
          });
          this.logger.log(`Auto-assigned welcome bonus ${bonus.id} to player ${playerId} (tenant: ${tenantId})`);
        } catch (error) {
          // Log but don't fail - player might not be eligible
          this.logger.debug(`Could not auto-assign welcome bonus ${bonus.id}: ${error.message}`);
        }
      }

      // Handle affiliate-specific bonuses if affiliateCode provided
      if (affiliateCode) {
        await this.handleAffiliateBonus(tenantId, playerId, affiliateCode);
      }
    } catch (error) {
      this.logger.error(`Error processing player.registered: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle transaction completed (deposits) - trigger deposit bonuses
   */
  async handleTransactionCompleted(data: any): Promise<void> {
    // Only process deposits
    if (data.type !== 'DEPOSIT' || data.status !== 'SUCCESS') {
      return;
    }

    const { playerId, tenantId, amount, isFirstDeposit } = data as PlayerDepositedEvent;

    if (!tenantId) {
      this.logger.warn(`Deposit event missing tenantId: ${playerId}`);
      return;
    }

    this.logger.log(`Processing deposit for ${playerId} (tenant: ${tenantId}), amount: ${amount}, firstDeposit: ${isFirstDeposit}`);

    try {
      // Find deposit bonuses for this tenant
      const depositBonuses = await this.bonusService.findAll(tenantId, {
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        activeOnly: true,
      });

      for (const bonus of depositBonuses) {
        // Check eligibility criteria
        const criteria = bonus.eligibilityCriteria || {};

        // Check if first deposit required
        if (criteria.firstDepositOnly && !isFirstDeposit) {
          continue;
        }

        // Check minimum deposit
        if (bonus.minDeposit && amount < bonus.minDeposit) {
          continue;
        }

        // Only auto-claim bonuses
        if (!bonus.isAutoClaim) {
          continue;
        }

        try {
          await this.bonusService.claimBonus(tenantId, {
            playerId,
            bonusId: bonus.id,
            depositAmount: amount,
            playerTenantId: tenantId, // Player's tenant from deposit event
          });
          this.logger.log(`Auto-assigned deposit bonus ${bonus.id} to player ${playerId} (tenant: ${tenantId})`);
        } catch (error) {
          this.logger.debug(`Could not auto-assign deposit bonus ${bonus.id}: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Error processing deposit event: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle bet placed - for wagering contribution tracking
   */
  async handleBetPlaced(data: BetPlacedEvent): Promise<void> {
    // Normalize field names (handle both aggregator and gammatrix-core formats)
    const normalizedEvent = {
      playerId: data.playerId,
      tenantId: data.tenantId,
      betId: data.betId || data.transactionId || 'unknown',
      amount: data.amount ?? data.betAmount ?? 0,
      gameId: data.gameId,
      gameType: data.gameType || data.gameCategory || data.category || 'slots',
    };

    if (!normalizedEvent.tenantId) {
      this.logger.warn(`Bet placed event missing tenantId: ${normalizedEvent.playerId}`);
      return;
    }

    // This would trigger wagering contribution updates
    // Implementation depends on wagering service
    this.logger.debug(`Bet placed by ${normalizedEvent.playerId} (tenant: ${normalizedEvent.tenantId}), amount: ${normalizedEvent.amount}, gameType: ${normalizedEvent.gameType}`);
  }

  /**
   * Handle affiliate-specific bonus assignment
   */
  private async handleAffiliateBonus(tenantId: string, playerId: string, affiliateCode: string): Promise<void> {
    try {
      // Find referral bonuses for this tenant
      const referralBonuses = await this.bonusService.findAll(tenantId, {
        type: BonusType.REFERRAL,
        status: BonusStatus.ACTIVE,
        activeOnly: true,
      });

      for (const bonus of referralBonuses) {
        if (bonus.isAutoClaim) {
          try {
            await this.bonusService.claimBonus(tenantId, {
              playerId,
              bonusId: bonus.id,
              playerTenantId: tenantId, // Player's tenant
            });
            this.logger.log(`Auto-assigned referral bonus ${bonus.id} to player ${playerId} via affiliate ${affiliateCode}`);
          } catch (error) {
            this.logger.debug(`Could not auto-assign referral bonus: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Error handling affiliate bonus: ${error.message}`);
    }
  }
}
