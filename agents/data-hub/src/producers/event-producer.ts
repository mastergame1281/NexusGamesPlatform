import { v4 as uuidv4 } from 'uuid';
import { kafkaClient } from '../kafka/client';
import { schemaRegistry } from '../schema/registry';
import { config } from '../config';
import { logger } from '../utils/logger';
import { GameEvent, TransactionEvent, PlayerSessionEvent, MetricEvent } from '../models/events';

export class EventProducer {
  async publishGameEvent(event: Omit<GameEvent, 'eventId' | 'timestamp' | 'version'>): Promise<void> {
    const fullEvent: GameEvent = {
      eventId: uuidv4(),
      timestamp: Date.now(),
      version: '1.0.0',
      ...event,
    };

    await this.sendEvent(config.topics.gameEvents, fullEvent, fullEvent.playerId);
  }

  async publishTransaction(event: TransactionEvent): Promise<void> {
    await this.sendEvent(config.topics.transactions, event, event.transactionId);
  }

  async publishPlayerSession(event: PlayerSessionEvent): Promise<void> {
    await this.sendEvent(config.topics.playerSessions, event, event.sessionId);
  }

  async publishMetric(event: MetricEvent): Promise<void> {
    await this.sendEvent(config.topics.metrics, event, event.metricId);
  }

  private async sendEvent(topic: string, event: any, key: string): Promise<void> {
    try {
      const subject = `${topic}-value`;
      const encodedValue = await schemaRegistry.encode(subject, event);

      await kafkaClient.send(topic, [{
        key,
        value: encodedValue,
        headers: {
          'event-type': event.eventType || 'unknown',
          'timestamp': Date.now().toString(),
          'producer-id': config.kafka.clientId,
        },
      }]);

      logger.debug(`Published event to ${topic}:`, { key, eventType: event.eventType });
    } catch (error) {
      logger.error(`Failed to publish event to ${topic}:`, error);

      // Send to dead letter queue
      await this.sendToDeadLetter(topic, event, key, error);
      throw error;
    }
  }

  async publishBatch(events: Array<{
    topic: string;
    event: any;
    key: string;
  }>): Promise<void> {
    const topicMessages = new Map<string, any[]>();

    for (const { topic, event, key } of events) {
      const subject = `${topic}-value`;
      const encodedValue = await schemaRegistry.encode(subject, event);

      if (!topicMessages.has(topic)) {
        topicMessages.set(topic, []);
      }

      topicMessages.get(topic)!.push({
        key,
        value: encodedValue,
        headers: {
          'event-type': event.eventType || 'unknown',
          'timestamp': Date.now().toString(),
        },
      });
    }

    const batch = Array.from(topicMessages.entries()).map(([topic, messages]) => ({
      topic,
      messages,
    }));

    await kafkaClient.sendBatch(batch);
    logger.debug(`Published batch of ${events.length} events`);
  }

  private async sendToDeadLetter(topic: string, event: any, key: string, error: any): Promise<void> {
    try {
      await kafkaClient.send(config.topics.deadLetter, [{
        key,
        value: Buffer.from(JSON.stringify({
          originalTopic: topic,
          event,
          error: error.message,
          timestamp: Date.now(),
        })),
      }]);
    } catch (dlqError) {
      logger.error('Failed to send to dead letter queue:', dlqError);
    }
  }
}

export const eventProducer = new EventProducer();
