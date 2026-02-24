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

    // NOTE: BET_PLACED and GAME_BET_PLACED handlers are in kafka.listener.ts (full wagering tracking logic)
    // Do NOT register duplicate handlers here to avoid double-counting bets.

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

    const { playerId, tenantId, amount, isFirstDeposit, transactionId } = data as PlayerDepositedEvent;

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

        // Dedup: skip if a player_bonus already exists for this player+bonus with the same transactionId
        if (transactionId) {
          const existingForDeposit = await this.bonusService.findPlayerBonusByDepositTransaction(
            tenantId, playerId, bonus.id, transactionId,
          );
          if (existingForDeposit) {
            this.logger.debug(`Duplicate deposit event: player_bonus already exists for player=${playerId}, bonus=${bonus.id}, txn=${transactionId}`);
            continue;
          }
        }

        try {
          await this.bonusService.claimBonus(tenantId, {
            playerId,
            bonusId: bonus.id,
            depositAmount: amount,
            depositTransactionId: transactionId,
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
