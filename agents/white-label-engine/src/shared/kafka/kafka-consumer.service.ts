import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, EachMessagePayload, logLevel } from 'kafkajs';

export interface MessageHandler {
  topic: string;
  handler: (payload: any) => Promise<void>;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer;
  private connected = false;
  private handlers: Map<string, (payload: any) => Promise<void>> = new Map();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 20;
  private isEnabled = false;

  private readonly TOPICS = [
    'white-label-engine.tenant.updated',
    'white-label-engine.billing.webhook',
  ];

  constructor(private config: ConfigService) {
    const brokers = this.config.get<string>('KAFKA_BROKERS', 'localhost:9092').split(',');
    const clientId = this.config.get<string>('KAFKA_CLIENT_ID', 'white-label-engine');
    const groupId = this.config.get<string>('KAFKA_GROUP_ID', 'white-label-engine-group');

    this.kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.WARN,
    });

    this.consumer = this.kafka.consumer({ groupId });

    this.consumer.on('consumer.disconnect', () => {
      this.logger.warn('Kafka consumer disconnected, scheduling reconnect');
      this.connected = false;
      this.scheduleReconnect();
    });

    this.consumer.on('consumer.crash', (event) => {
      this.logger.error(`Kafka consumer crashed: ${event.payload.error.message}`);
      this.connected = false;
      this.scheduleReconnect();
    });
  }

  async onModuleInit() {
    this.isEnabled = this.config.get<string>('KAFKA_ENABLED', 'false') === 'true';
    if (!this.isEnabled) {
      this.logger.warn('Kafka consumer is disabled');
      return;
    }

    await this.connectAndSubscribe();
  }

  private async connectAndSubscribe(): Promise<void> {
    try {
      await this.consumer.connect();
      this.connected = true;
      this.logger.log('Kafka consumer connected');

      for (const topic of this.TOPICS) {
        await this.consumer.subscribe({ topic, fromBeginning: false });
      }

      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });

      this.reconnectAttempts = 0;
      this.logger.log(`Subscribed to topics: ${this.TOPICS.join(', ')}`);
    } catch (error) {
      this.logger.error(`Failed to start Kafka consumer: ${error.message}`);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.isEnabled) return;
    if (this.reconnectTimer) return;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.logger.error(`Kafka reconnect failed after ${this.maxReconnectAttempts} attempts - manual restart required`);
      return;
    }

    const delay = Math.min(5000 * Math.pow(2, this.reconnectAttempts), 300000);
    this.reconnectAttempts++;
    this.logger.warn(`Scheduling Kafka reconnect attempt ${this.reconnectAttempts} in ${delay}ms`);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      try {
        try { await this.consumer.disconnect(); } catch {}
        this.connected = false;
        await this.connectAndSubscribe();
      } catch (error) {
        this.logger.error(`Kafka reconnect attempt ${this.reconnectAttempts} failed: ${error.message}`);
        this.scheduleReconnect();
      }
    }, delay);
  }

  async onModuleDestroy() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connected) {
      await this.consumer.disconnect();
      this.logger.log('Kafka consumer disconnected');
    }
  }

  registerHandler(topic: string, handler: (payload: any) => Promise<void>) {
    this.handlers.set(topic, handler);
  }

  private async handleMessage(payload: EachMessagePayload) {
    const { topic, message } = payload;

    if (!message.value) {
      return;
    }

    try {
      const data = JSON.parse(message.value.toString());
      this.logger.debug(`Received message from ${topic}: ${JSON.stringify(data)}`);

      const handler = this.handlers.get(topic);
      if (handler) {
        await handler(data);
      } else {
        this.logger.warn(`No handler registered for topic: ${topic}`);
      }
    } catch (error) {
      this.logger.error(`Error processing message from ${topic}: ${error.message}`);
    }
  }
}
