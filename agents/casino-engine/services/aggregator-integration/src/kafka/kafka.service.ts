import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, logLevel } from 'kafkajs';

export enum GameEventTopics {
  BET_PLACED = 'game.bet.placed',
  ROUND_COMPLETED = 'game.round.completed',
}

export interface BetPlacedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
}

export interface RoundCompletedEvent {
  playerId: string;
  memberAccount: string;
  wagerCode: string;
  roundId?: string;
  betAmount: number;
  validBetAmount: number;
  prizeAmount: number;
  tipAmount: number;
  currency: string;
  gameCode: string;
  gameType: string;
  productCode: number;
  provider: string;
  winAmount: number;
  netResult: number;
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka | null = null;
  private producer: Producer | null = null;
  private isConnected = false;
  private readonly enabled: boolean;

  constructor(private config: ConfigService) {
    this.enabled = this.config.get('KAFKA_ENABLED', 'false') === 'true';
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled (KAFKA_ENABLED=false)');
      return;
    }

    try {
      const brokers = this.config.get('KAFKA_BROKERS', 'kafka.messaging:9092').split(',');

      this.kafka = new Kafka({
        clientId: this.config.get('KAFKA_CLIENT_ID', 'aggregator-integration'),
        brokers,
        logLevel: logLevel.WARN,
        retry: {
          initialRetryTime: 100,
          retries: 5,
        },
      });

      this.producer = this.kafka.producer({
        allowAutoTopicCreation: true,
        transactionTimeout: 30000,
      });

      await this.producer.connect();
      this.isConnected = true;
      this.logger.log(`Kafka producer connected to ${brokers.join(', ')}`);

      this.producer.on(this.producer.events.CONNECT, () => {
        this.isConnected = true;
        this.logger.log('Kafka producer connected');
      });

      this.producer.on(this.producer.events.DISCONNECT, () => {
        this.isConnected = false;
        this.logger.warn('Kafka producer disconnected');
      });
    } catch (error) {
      this.logger.error(`Failed to connect to Kafka: ${error.message}`);
      this.isConnected = false;
    }
  }

  async onModuleDestroy() {
    if (this.producer) {
      await this.producer.disconnect().catch(() => {});
    }
  }

  isHealthy(): boolean {
    return !this.enabled || this.isConnected;
  }

  async publishBetPlaced(event: BetPlacedEvent): Promise<boolean> {
    // Transform to format expected by gammatrix-core WageringListener
    const payload = {
      playerId: event.playerId,
      transactionId: event.wagerCode,
      gameId: event.gameCode,
      category: event.gameType.toLowerCase(),
      betAmount: event.betAmount,
      currency: event.currency,
      // Include extra fields for traceability
      memberAccount: event.memberAccount,
      roundId: event.roundId,
      productCode: event.productCode,
      provider: event.provider,
    };
    return this.publish(GameEventTopics.BET_PLACED, payload, event.playerId);
  }

  async publishRoundCompleted(event: RoundCompletedEvent): Promise<boolean> {
    // Transform to format expected by gammatrix-core WageringListener
    const payload = {
      playerId: event.playerId,
      gameId: event.gameCode,
      roundId: event.roundId || event.wagerCode,
      betAmount: event.betAmount,
      winAmount: event.winAmount,
      currency: event.currency,
      // Include extra fields for traceability
      memberAccount: event.memberAccount,
      wagerCode: event.wagerCode,
      validBetAmount: event.validBetAmount,
      prizeAmount: event.prizeAmount,
      tipAmount: event.tipAmount,
      gameType: event.gameType,
      productCode: event.productCode,
      provider: event.provider,
      netResult: event.netResult,
    };
    return this.publish(GameEventTopics.ROUND_COMPLETED, payload, event.playerId);
  }

  private async reconnect(): Promise<boolean> {
    if (!this.enabled || !this.producer) return false;
    try {
      this.logger.log('Attempting Kafka producer reconnection...');
      await this.producer.connect();
      this.isConnected = true;
      this.logger.log('Kafka producer reconnected successfully');
      return true;
    } catch (error) {
      this.logger.error(`Kafka producer reconnection failed: ${error.message}`);
      return false;
    }
  }

  private async publish(topic: string, message: any, key?: string): Promise<boolean> {
    if (!this.enabled || !this.producer) {
      this.logger.debug(`Kafka publish skipped (enabled=${this.enabled}, connected=${this.isConnected})`);
      return false;
    }

    if (!this.isConnected) {
      const reconnected = await this.reconnect();
      if (!reconnected) {
        this.logger.debug(`Kafka publish skipped — reconnection failed`);
        return false;
      }
    }

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key: key || undefined,
            value: JSON.stringify({
              ...message,
              timestamp: new Date().toISOString(),
              source: 'aggregator-integration',
            }),
            timestamp: Date.now().toString(),
          },
        ],
      });
      this.logger.debug(`Published to ${topic}: ${key || 'no-key'}`);
      return true;
    } catch (error) {
      this.isConnected = false;
      this.logger.error(`Failed to publish to ${topic}: ${error.message}`);
      return false;
    }
  }
}
