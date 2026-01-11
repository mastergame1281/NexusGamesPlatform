import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

export enum KafkaTopics {
  // Wallet events
  WALLET_CREDITED = 'gammatrix.wallet.credited',
  WALLET_DEBITED = 'gammatrix.wallet.debited',
  WALLET_LOCKED = 'gammatrix.wallet.locked',
  WALLET_UNLOCKED = 'gammatrix.wallet.unlocked',
  // Transaction events
  TRANSACTION_CREATED = 'gammatrix.transaction.created',
  TRANSACTION_COMPLETED = 'gammatrix.transaction.completed',
  TRANSACTION_FAILED = 'gammatrix.transaction.failed',
  // Player events
  PLAYER_REGISTERED = 'gammatrix.player.registered',
  PLAYER_VERIFIED = 'gammatrix.player.verified',
  PLAYER_SELF_EXCLUDED = 'gammatrix.player.self_excluded',
  PLAYER_FROZEN = 'gammatrix.player.frozen',
  // Session events
  SESSION_STARTED = 'gammatrix.session.started',
  SESSION_ENDED = 'gammatrix.session.ended',
  // Betting events
  BET_PLACED = 'gammatrix.bet.placed',
  BET_WON = 'gammatrix.bet.won',
  BET_REFUNDED = 'gammatrix.bet.refunded',
  ROUND_STARTED = 'gammatrix.round.started',
  ROUND_SETTLED = 'gammatrix.round.settled',
  // Player Limits events (GLI-19 §2.5)
  PLAYER_LIMIT_SET = 'gammatrix.player.limit_set',
  PLAYER_LIMIT_DECREASED = 'gammatrix.player.limit_decreased',
  PLAYER_LIMIT_INCREASE_REQUESTED = 'gammatrix.player.limit_increase_requested',
  PLAYER_LIMIT_INCREASED = 'gammatrix.player.limit_increased',
  PLAYER_LIMIT_CHECKED = 'gammatrix.player.limit_checked',
  PLAYER_LIMIT_REQUEST_CANCELLED = 'gammatrix.player.limit_request_cancelled',
  PLAYER_LIMIT_SET_BY_ADMIN = 'gammatrix.player.limit_set_by_admin',
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka | null = null;
  private producer: Producer | null = null;
  private consumer: Consumer | null = null;
  private isConnected = false;
  private readonly enabled: boolean;
  private readonly enableConsumer: boolean;

  constructor(private config: ConfigService) {
    this.enabled = this.config.get('KAFKA_ENABLED', 'true') === 'true';
    // Consumer is disabled by default for gammatrix-core (it's primarily a producer)
    this.enableConsumer = this.config.get('KAFKA_CONSUMER_ENABLED', 'false') === 'true';
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled (KAFKA_ENABLED=false). Set KAFKA_ENABLED=true to enable.');
      return;
    }

    try {
      const brokers = this.config.get('KAFKA_BROKERS', 'kafka.messaging:9092').split(',');

      this.kafka = new Kafka({
        clientId: this.config.get('KAFKA_CLIENT_ID', 'gammatrix-core'),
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

      // Consumer setup (only if explicitly enabled via KAFKA_CONSUMER_ENABLED=true)
      if (this.enableConsumer) {
        const groupId = this.config.get('KAFKA_GROUP_ID', 'gammatrix-core-group');
        this.consumer = this.kafka.consumer({ groupId });
        await this.consumer.connect();
        this.logger.log(`Kafka consumer connected (group: ${groupId})`);
      } else {
        this.logger.log('Kafka consumer disabled (producer-only mode)');
      }
    } catch (error) {
      this.logger.error(`Failed to connect to Kafka: ${error.message}`);
      this.isConnected = false;
    }
  }

  async onModuleDestroy() {
    if (this.producer) {
      await this.producer.disconnect().catch(() => {});
    }
    if (this.consumer) {
      await this.consumer.disconnect().catch(() => {});
    }
  }

  isHealthy(): boolean {
    return !this.enabled || this.isConnected;
  }

  async publish(topic: string, message: any, key?: string): Promise<boolean> {
    if (!this.enabled || !this.isConnected || !this.producer) {
      this.logger.debug(`Kafka publish skipped (enabled=${this.enabled}, connected=${this.isConnected})`);
      return false;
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
              source: 'gammatrix-core',
            }),
            timestamp: Date.now().toString(),
          },
        ],
      });
      this.logger.debug(`Published to ${topic}: ${key || 'no-key'}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to publish to ${topic}: ${error.message}`);
      return false;
    }
  }

  async publishBatch(topic: string, messages: Array<{ key?: string; value: any }>): Promise<boolean> {
    if (!this.enabled || !this.isConnected || !this.producer) {
      return false;
    }

    try {
      await this.producer.send({
        topic,
        messages: messages.map(msg => ({
          key: msg.key || undefined,
          value: JSON.stringify({
            ...msg.value,
            timestamp: new Date().toISOString(),
            source: 'gammatrix-core',
          }),
          timestamp: Date.now().toString(),
        })),
      });
      this.logger.debug(`Published batch of ${messages.length} to ${topic}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to publish batch to ${topic}: ${error.message}`);
      return false;
    }
  }

  async subscribe(topic: string, callback: (message: any) => Promise<void>): Promise<void> {
    if (!this.enabled || !this.consumer) {
      this.logger.warn(`Cannot subscribe to ${topic}: Kafka not enabled`);
      return;
    }

    try {
      await this.consumer.subscribe({ topic, fromBeginning: false });

      await this.consumer.run({
        eachMessage: async ({ topic, partition, message }) => {
          if (message.value) {
            try {
              const data = JSON.parse(message.value.toString());
              await callback(data);
            } catch (error) {
              this.logger.error(`Error processing message from ${topic}: ${error.message}`);
            }
          }
        },
      });

      this.logger.log(`Subscribed to ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to subscribe to ${topic}: ${error.message}`);
    }
  }
}
