import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

export enum KafkaTopics {
  // Outgoing odds events
  ODDS_UPDATED = 'odds.updated',
  ODDS_SUSPENDED = 'odds.suspended',
  ODDS_RESUMED = 'odds.resumed',
  ODDS_BULK_UPDATED = 'odds.bulk.updated',

  // Event lifecycle events
  EVENT_CREATED = 'odds.event.created',
  EVENT_STARTED = 'odds.event.started',
  EVENT_COMPLETED = 'odds.event.completed',
  EVENT_CANCELLED = 'odds.event.cancelled',

  // Market events
  MARKET_OPENED = 'odds.market.opened',
  MARKET_SUSPENDED = 'odds.market.suspended',
  MARKET_SETTLED = 'odds.market.settled',

  // Feed events
  FEED_SYNC_COMPLETED = 'odds.feed.sync.completed',
  FEED_ERROR = 'odds.feed.error',

  // Incoming events from other services
  BET_PLACED = 'gammatrix.bet.placed',
  BET_SETTLED = 'gammatrix.bet.settled',
}

@Injectable()
export class KafkaService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaService.name);
  private kafka: Kafka | null = null;
  private producer: Producer | null = null;
  private consumer: Consumer | null = null;
  private isConnected = false;
  private readonly enabled: boolean;
  private messageHandlers: Map<
    string,
    ((message: Record<string, unknown>) => Promise<void>)[]
  > = new Map();

  constructor(private config: ConfigService) {
    const broker = this.config.get('KAFKA_BROKERS');
    this.enabled = !!broker;
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled (KAFKA_BROKERS not configured)');
      return;
    }

    try {
      const broker = this.config.get(
        'KAFKA_BROKERS',
        'kafka.messaging.svc.cluster.local:9092',
      );
      const brokers = broker.split(',');

      this.kafka = new Kafka({
        clientId: this.config.get('KAFKA_CLIENT_ID', 'odds-matrix'),
        brokers,
        logLevel: logLevel.WARN,
        retry: { initialRetryTime: 100, retries: 5 },
      });

      this.producer = this.kafka.producer({
        allowAutoTopicCreation: true,
        transactionTimeout: 30000,
      });
      await this.producer.connect();
      this.logger.log(`Kafka producer connected to ${brokers.join(', ')}`);

      const groupId = this.config.get(
        'KAFKA_GROUP_ID',
        'odds-matrix-group',
      );
      this.consumer = this.kafka.consumer({ groupId });
      await this.consumer.connect();
      this.logger.log(`Kafka consumer connected (group: ${groupId})`);

      await this.subscribeToTopics();
      this.isConnected = true;
    } catch (error) {
      this.logger.error(
        `Failed to connect to Kafka: ${(error as Error).message}`,
      );
      this.isConnected = false;
    }
  }

  private async subscribeToTopics() {
    if (!this.consumer) return;

    const incomingTopics = [
      KafkaTopics.BET_PLACED,
      KafkaTopics.BET_SETTLED,
    ];

    for (const topic of incomingTopics) {
      await this.consumer.subscribe({ topic, fromBeginning: false });
      this.logger.log(`Subscribed to topic: ${topic}`);
    }

    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        if (message.value) {
          try {
            const data = JSON.parse(message.value.toString());
            const handlers = this.messageHandlers.get(topic) || [];
            for (const handler of handlers) {
              await handler(data);
            }
          } catch (error) {
            this.logger.error(
              `Error processing message from ${topic}: ${(error as Error).message}`,
            );
          }
        }
      },
    });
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

  registerHandler(
    topic: string,
    handler: (message: Record<string, unknown>) => Promise<void>,
  ): void {
    const handlers = this.messageHandlers.get(topic) || [];
    handlers.push(handler);
    this.messageHandlers.set(topic, handlers);
    this.logger.log(`Registered handler for topic: ${topic}`);
  }

  async publish(
    topic: string,
    message: Record<string, unknown>,
    key?: string,
  ): Promise<boolean> {
    if (!this.enabled || !this.isConnected || !this.producer) {
      this.logger.debug(
        `Kafka publish skipped (enabled=${this.enabled}, connected=${this.isConnected})`,
      );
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
              source: 'odds-matrix',
            }),
            timestamp: Date.now().toString(),
          },
        ],
      });
      this.logger.debug(`Published to ${topic}: ${key || 'no-key'}`);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to publish to ${topic}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  async publishBatch(
    topic: string,
    messages: Array<{ key?: string; value: Record<string, unknown> }>,
  ): Promise<boolean> {
    if (!this.enabled || !this.isConnected || !this.producer) {
      return false;
    }

    try {
      await this.producer.send({
        topic,
        messages: messages.map((msg) => ({
          key: msg.key || undefined,
          value: JSON.stringify({
            ...msg.value,
            timestamp: new Date().toISOString(),
            source: 'odds-matrix',
          }),
          timestamp: Date.now().toString(),
        })),
      });
      this.logger.debug(
        `Published batch of ${messages.length} to ${topic}`,
      );
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to publish batch to ${topic}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  // Convenience methods
  async publishOddsUpdated(data: {
    marketId: string;
    selection: string;
    oldOdds: number;
    newOdds: number;
    tenantId: string;
  }): Promise<boolean> {
    return this.publish(KafkaTopics.ODDS_UPDATED, data, data.marketId);
  }

  async publishOddsSuspended(data: {
    marketId: string;
    reason: string;
    tenantId: string;
  }): Promise<boolean> {
    return this.publish(KafkaTopics.ODDS_SUSPENDED, data, data.marketId);
  }

  async publishEventStarted(data: {
    eventId: string;
    tenantId: string;
  }): Promise<boolean> {
    return this.publish(KafkaTopics.EVENT_STARTED, data, data.eventId);
  }

  async publishEventCompleted(data: {
    eventId: string;
    result: Record<string, unknown>;
    tenantId: string;
  }): Promise<boolean> {
    return this.publish(KafkaTopics.EVENT_COMPLETED, data, data.eventId);
  }

  async publishMarketSettled(data: {
    marketId: string;
    winningSelection: string;
    tenantId: string;
  }): Promise<boolean> {
    return this.publish(KafkaTopics.MARKET_SETTLED, data, data.marketId);
  }
}
