import { Consumer, EachMessagePayload } from 'kafkajs';
import { kafkaClient } from '../kafka/client';
import { schemaRegistry } from '../schema/registry';
import { logger } from '../utils/logger';
import { config } from '../config';

export type MessageHandler = (payload: {
  topic: string;
  partition: number;
  message: any;
  key: string | null;
  headers: Record<string, string>;
}) => Promise<void>;

export class EventConsumer {
  private consumer: Consumer | null = null;
  private handlers: Map<string, MessageHandler> = new Map();

  async start(groupId: string = config.kafka.groupId): Promise<void> {
    this.consumer = await kafkaClient.createConsumer(groupId);

    await this.consumer.subscribe({
      topics: Object.values(config.topics),
      fromBeginning: false,
    });

    await this.consumer.run({
      partitionsConsumedConcurrently: 3,
      eachMessage: this.handleMessage.bind(this),
    });

    logger.info(`Event consumer started: ${groupId}`);
  }

  registerHandler(topic: string, handler: MessageHandler): void {
    this.handlers.set(topic, handler);
    logger.info(`Registered handler for topic: ${topic}`);
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;

    try {
      // Decode message
      const decodedValue = message.value
        ? await schemaRegistry.decode(message.value)
        : null;

      const key = message.key?.toString() || null;
      const headers = this.parseHeaders(message.headers);

      logger.debug(`Received message from ${topic}:${partition}`, {
        key,
        offset: message.offset,
      });

      // Get handler for topic
      const handler = this.handlers.get(topic);

      if (handler) {
        await handler({
          topic,
          partition,
          message: decodedValue,
          key,
          headers,
        });
      } else {
        logger.warn(`No handler registered for topic: ${topic}`);
      }
    } catch (error) {
      logger.error(`Error processing message from ${topic}:${partition}`, {
        error,
        offset: message.offset,
      });

      // Could implement retry logic or send to DLQ here
      throw error;
    }
  }

  private parseHeaders(headers: any): Record<string, string> {
    const parsed: Record<string, string> = {};

    if (headers) {
      for (const [key, value] of Object.entries(headers)) {
        if (value) {
          parsed[key] = Buffer.isBuffer(value)
            ? value.toString()
            : String(value);
        }
      }
    }

    return parsed;
  }

  async stop(): Promise<void> {
    if (this.consumer) {
      await this.consumer.disconnect();
      logger.info('Event consumer stopped');
    }
  }

  async commitOffsets(offsets?: any): Promise<void> {
    if (this.consumer) {
      await this.consumer.commitOffsets(offsets || []);
    }
  }

  async pause(topics: string[]): Promise<void> {
    if (this.consumer) {
      this.consumer.pause(topics.map(topic => ({ topic })));
      logger.info(`Paused consumption for topics: ${topics.join(', ')}`);
    }
  }

  async resume(topics: string[]): Promise<void> {
    if (this.consumer) {
      this.consumer.resume(topics.map(topic => ({ topic })));
      logger.info(`Resumed consumption for topics: ${topics.join(', ')}`);
    }
  }
}
