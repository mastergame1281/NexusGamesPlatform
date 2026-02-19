import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

export enum KafkaTopics {
  // Incoming events from gammatrix-core
  PLAYER_REGISTERED = 'gammatrix.player.registered',
  PLAYER_VERIFIED = 'gammatrix.player.verified',
  BET_PLACED = 'gammatrix.bet.placed',
  BET_WON = 'gammatrix.bet.won',
  TRANSACTION_COMPLETED = 'gammatrix.transaction.completed',

  // Incoming events from aggregator/casino-engine
  GAME_BET_PLACED = 'game.bet.placed',

  // Incoming events from money-matrix
  WALLET_WITHDRAWAL = 'wallet.transactions.withdrawal',

  // Outgoing bonus events
  BONUS_CREATED = 'bonus.bonus.created',
  BONUS_CLAIMED = 'bonus.bonus.claimed',
  BONUS_FORFEITED = 'bonus.bonus.forfeited',
  BONUS_EXPIRED = 'bonus.bonus.expired',
  BONUS_COMPLETED = 'bonus.bonus.completed',

  // Wagering events
  WAGERING_UPDATED = 'bonus.wagering.updated',
  WAGERING_COMPLETED = 'bonus.wagering.completed',

  // Withdrawal validation events
  WITHDRAWAL_BLOCKED = 'bonus.withdrawal.blocked',

  // Loyalty events
  LOYALTY_POINTS_AWARDED = 'bonus.loyalty.points_awarded',
  LOYALTY_TIER_UPGRADED = 'bonus.loyalty.tier_upgraded',
  LOYALTY_CASHBACK_REDEEMED = 'bonus.loyalty.cashback_redeemed',

  // Gamification events
  PLAYER_LEVEL_UP = 'bonus.player.level_up',
  ACHIEVEMENT_UNLOCKED = 'bonus.achievement.unlocked',

  // Campaign events
  CAMPAIGN_CREATED = 'bonus.campaign.created',
  CAMPAIGN_OPTIMIZED = 'bonus.campaign.optimized',
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka | null = null;
  private producer: Producer | null = null;
  private consumer: Consumer | null = null;
  private isConnected = false;
  private readonly enabled: boolean;
  private messageHandlers: Map<string, ((message: any) => Promise<void>)[]> = new Map();

  constructor(private config: ConfigService) {
    // Enable Kafka if KAFKA_BROKERS is set
    const broker = this.config.get('KAFKA_BROKERS');
    this.enabled = !!broker;
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled (KAFKA_BROKERS not configured)');
      return;
    }

    try {
      const broker = this.config.get('KAFKA_BROKERS', 'kafka.messaging.svc.cluster.local:9092');
      const brokers = broker.split(',');

      this.kafka = new Kafka({
        clientId: this.config.get('KAFKA_CLIENT_ID', 'bonus-engine'),
        brokers,
        logLevel: logLevel.WARN,
        retry: {
          initialRetryTime: 300,
          retries: 10,
          maxRetryTime: 30000,
          factor: 2,
        },
      });

      // Setup producer
      this.producer = this.kafka.producer({
        allowAutoTopicCreation: false,
        transactionTimeout: 30000,
        retry: { retries: 10 },
      });

      this.producer.on('producer.disconnect', () => {
        this.logger.warn('Kafka producer disconnected, will attempt reconnect');
        this.isConnected = false;
        this.scheduleReconnect();
      });

      await this.producer.connect();
      this.logger.log(`Kafka producer connected to ${brokers.join(', ')}`);

      // Setup consumer
      const groupId = this.config.get('KAFKA_GROUP_ID', 'bonus-engine-group');
      this.consumer = this.kafka.consumer({
        groupId,
        sessionTimeout: 30000,
        heartbeatInterval: 3000,
        retry: { retries: 10 },
      });

      this.consumer.on('consumer.disconnect', () => {
        this.logger.warn('Kafka consumer disconnected, will attempt reconnect');
        this.isConnected = false;
        this.scheduleReconnect();
      });

      this.consumer.on('consumer.crash', (event) => {
        this.logger.error(`Kafka consumer crashed: ${event.payload.error.message}`);
        this.isConnected = false;
        this.scheduleReconnect();
      });

      await this.consumer.connect();
      this.logger.log(`Kafka consumer connected (group: ${groupId})`);

      // Subscribe to incoming topics
      await this.subscribeToTopics();

      this.isConnected = true;
    } catch (error) {
      this.logger.error(`Failed to connect to Kafka: ${error.message}`);
      this.isConnected = false;
      this.scheduleReconnect();
    }
  }

  private async subscribeToTopics() {
    if (!this.consumer) return;

    const incomingTopics = [
      KafkaTopics.PLAYER_REGISTERED,
      KafkaTopics.PLAYER_VERIFIED,
      KafkaTopics.BET_PLACED,
      // NOTE: GAME_BET_PLACED removed — gammatrix.bet.placed is the canonical bet source to avoid double-counting
      KafkaTopics.BET_WON,
      KafkaTopics.TRANSACTION_COMPLETED,
      KafkaTopics.WALLET_WITHDRAWAL,
    ];

    const subscribedTopics: string[] = [];
    for (const topic of incomingTopics) {
      try {
        await this.consumer.subscribe({ topic, fromBeginning: false });
        subscribedTopics.push(topic);
        this.logger.log(`Subscribed to topic: ${topic}`);
      } catch (error) {
        this.logger.error(`Failed to subscribe to topic ${topic}: ${(error as Error).message} - skipping`);
      }
    }

    if (subscribedTopics.length === 0) {
      this.logger.error('No topics subscribed successfully - consumer will not start');
      return;
    }

    this.logger.log(`Successfully subscribed to ${subscribedTopics.length}/${incomingTopics.length} topics`);

    await this.consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (message.value) {
          try {
            const data = JSON.parse(message.value.toString());
            this.logger.debug(`Received message on ${topic}: ${JSON.stringify(data).substring(0, 200)}`);

            const handlers = this.messageHandlers.get(topic) || [];
            for (const handler of handlers) {
              await handler(data);
            }
          } catch (error) {
            this.logger.error(`Error processing message from ${topic}: ${error.message}`);
            // Publish failed message to DLQ
            try {
              await this.producer?.send({
                topic: 'bonus-engine.dlq',
                messages: [
                  {
                    key: message.key?.toString() || undefined,
                    value: JSON.stringify({
                      originalTopic: topic,
                      partition,
                      error: error.message,
                      originalMessage: message.value?.toString(),
                      timestamp: new Date().toISOString(),
                    }),
                  },
                ],
              });
              this.logger.warn(`Sent failed message from ${topic} to DLQ`);
            } catch (dlqError) {
              this.logger.error(`Failed to publish to DLQ: ${(dlqError as Error).message}`);
            }
          }
        }
      },
    });
  }

  async onModuleDestroy() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.producer) {
      await this.producer.disconnect().catch(() => {});
    }
    if (this.consumer) {
      await this.consumer.disconnect().catch(() => {});
    }
  }

  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 20;

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return; // Already scheduled
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error(`Kafka reconnect failed after ${this.maxReconnectAttempts} attempts - manual restart required`);
      return;
    }

    const delay = Math.min(5000 * Math.pow(2, this.reconnectAttempts), 300000); // Max 5 min
    this.reconnectAttempts++;
    this.logger.warn(`Scheduling Kafka reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        if (this.producer) {
          await this.producer.connect();
          this.logger.log('Kafka producer reconnected');
        }
        if (this.consumer) {
          await this.consumer.connect();
          await this.subscribeToTopics();
          this.logger.log('Kafka consumer reconnected');
        }
        this.isConnected = true;
        this.reconnectAttempts = 0;
        this.logger.log('Kafka fully reconnected');
      } catch (error) {
        this.logger.error(`Kafka reconnect attempt ${this.reconnectAttempts} failed: ${(error as Error).message}`);
        this.scheduleReconnect();
      }
    }, delay);
  }

  isHealthy(): boolean {
    return !this.enabled || this.isConnected;
  }

  /**
   * Register a handler for a specific topic
   */
  registerHandler(topic: string, handler: (message: any) => Promise<void>): void {
    const handlers = this.messageHandlers.get(topic) || [];
    handlers.push(handler);
    this.messageHandlers.set(topic, handlers);
    this.logger.log(`Registered handler for topic: ${topic}`);
  }

  /**
   * Publish a message to a topic
   */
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
              source: 'bonus-engine',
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

  /**
   * Publish batch of messages
   */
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
            source: 'bonus-engine',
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

  // Convenience methods for publishing bonus events
  async publishBonusClaimed(data: { playerId: string; bonusId: string; playerBonusId: string; amount: number; tenantId?: string }) {
    return this.publish(KafkaTopics.BONUS_CLAIMED, data, data.playerId);
  }

  async publishBonusForfeited(data: { playerId: string; playerBonusId: string; tenantId?: string }) {
    return this.publish(KafkaTopics.BONUS_FORFEITED, data, data.playerId);
  }

  async publishBonusCompleted(data: { playerId: string; playerBonusId: string; convertedAmount: number }) {
    return this.publish(KafkaTopics.BONUS_COMPLETED, data, data.playerId);
  }

  async publishWageringCompleted(data: { playerId: string; playerBonusId: string; totalWagered: number; convertedAmount: number }) {
    return this.publish(KafkaTopics.WAGERING_COMPLETED, data, data.playerId);
  }

  async publishWithdrawalBlocked(data: {
    playerId: string;
    tenantId: string;
    transactionId: string;
    reason: string;
    incompleteWagering: Array<{
      playerBonusId: string;
      bonusName: string;
      wageringRequired: number;
      wageringCompleted: number;
      remaining: number;
    }>;
  }) {
    return this.publish(KafkaTopics.WITHDRAWAL_BLOCKED, data, data.playerId);
  }

  async publishLoyaltyPointsAwarded(data: { playerId: string; points: number; reason: string }) {
    return this.publish(KafkaTopics.LOYALTY_POINTS_AWARDED, data, data.playerId);
  }

  async publishLoyaltyTierUpgraded(data: { playerId: string; oldTier: string; newTier: string }) {
    return this.publish(KafkaTopics.LOYALTY_TIER_UPGRADED, data, data.playerId);
  }

  async publishPlayerLevelUp(data: { playerId: string; oldLevel: number; newLevel: number }) {
    return this.publish(KafkaTopics.PLAYER_LEVEL_UP, data, data.playerId);
  }

  async publishAchievementUnlocked(data: { playerId: string; achievementId: string; achievementName: string }) {
    return this.publish(KafkaTopics.ACHIEVEMENT_UNLOCKED, data, data.playerId);
  }
}
