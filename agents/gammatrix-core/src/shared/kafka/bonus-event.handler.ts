import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { KafkaService } from './kafka.service';
import { WalletService } from '../../modules/wallet/wallet.service';
import { TransactionType } from '../../modules/transaction/entities/transaction.entity';
import { WalletType } from '../../modules/wallet/entities/wallet.entity';
import { Player } from '../../modules/player/entities/player.entity';

export interface WageringCompletedEvent {
  playerId: string;
  playerBonusId: string;
  totalWagered: number;
  convertedAmount: number;
  currency?: string;
  timestamp?: string;
}

@Injectable()
export class BonusEventHandler implements OnModuleInit {
  private readonly logger = new Logger(BonusEventHandler.name);
  private readonly enabled: boolean;
  private readonly processedEvents = new Set<string>();

  constructor(
    private readonly kafkaService: KafkaService,
    private readonly walletService: WalletService,
    private readonly config: ConfigService,
    @InjectRepository(Player)
    private readonly playerRepo: Repository<Player>,
  ) {
    this.enabled = this.config.get('KAFKA_CONSUMER_ENABLED', 'false') === 'true';
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.log('Bonus event handler disabled (KAFKA_CONSUMER_ENABLED=false)');
      return;
    }

    this.logger.log('Initializing bonus event handler...');

    // Subscribe to bonus wagering completed events
    await this.kafkaService.subscribe(
      'bonus.wagering.completed',
      this.handleWageringCompleted.bind(this),
    );

    this.logger.log('Subscribed to bonus.wagering.completed topic');
  }

  async handleWageringCompleted(event: WageringCompletedEvent): Promise<void> {
    const eventKey = `${event.playerBonusId}`;

    // Idempotency check - prevent double processing
    if (this.processedEvents.has(eventKey)) {
      this.logger.warn(`Duplicate event for playerBonusId ${event.playerBonusId}, skipping`);
      return;
    }

    this.logger.log(
      `Processing wagering completion: player=${event.playerId}, bonus=${event.playerBonusId}, amount=${event.convertedAmount}`,
    );

    try {
      // Get player's currency from player record if not in event
      let currency = event.currency;
      if (!currency) {
        const player = await this.playerRepo.findOne({
          where: { id: event.playerId },
          select: ['id', 'currency'],
        });
        currency = player?.currency || 'USD';
      }

      // Find player's real money wallet
      const wallet = await this.walletService.findByPlayerAndCurrency(
        event.playerId,
        currency,
        WalletType.REAL_MONEY,
      );

      // Credit the converted bonus amount
      await this.walletService.credit(
        wallet.id,
        event.convertedAmount,
        TransactionType.BONUS_CONVERT,
        {
          source: 'bonus-engine',
          playerBonusId: event.playerBonusId,
          totalWagered: event.totalWagered,
          description: `Bonus wagering completed - converted ${event.convertedAmount} ${currency}`,
          eventTimestamp: event.timestamp,
        },
      );

      // Mark as processed (keep last 10000 events in memory)
      this.processedEvents.add(eventKey);
      if (this.processedEvents.size > 10000) {
        const firstKey = this.processedEvents.values().next().value;
        this.processedEvents.delete(firstKey);
      }

      this.logger.log(
        `Successfully credited ${event.convertedAmount} ${currency} to player ${event.playerId} wallet ${wallet.id}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to credit wallet for player ${event.playerId}: ${error.message}`,
        error.stack,
      );
      // Don't mark as processed so it can be retried
      throw error;
    }
  }
}
