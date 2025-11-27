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
  }

  async onModuleInit() {
    const enabled = this.config.get<string>('KAFKA_ENABLED', 'false') === 'true';
    if (!enabled) {
      this.logger.warn('Kafka consumer is disabled');
      return;
    }

    try {
      await this.consumer.connect();
      this.connected = true;
      this.logger.log('Kafka consumer connected');

      // Subscribe to white-label-engine topics
      const topics = [
        'white-label-engine.tenant.updated',
        'white-label-engine.billing.webhook',
      ];

      for (const topic of topics) {
        await this.consumer.subscribe({ topic, fromBeginning: false });
      }

      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });
    } catch (error) {
      this.logger.error(`Failed to start Kafka consumer: ${error.message}`);
    }
  }

  async onModuleDestroy() {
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
