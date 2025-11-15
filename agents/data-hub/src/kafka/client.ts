import { Kafka, Producer, Consumer, Admin, CompressionTypes, logLevel } from 'kafkajs';
import { config } from '../config';
import { logger } from '../utils/logger';

class KafkaClient {
  private kafka: Kafka;
  private producer: Producer | null = null;
  private consumers: Map<string, Consumer> = new Map();
  private admin: Admin | null = null;

  constructor() {
    this.kafka = new Kafka({
      clientId: config.kafka.clientId,
      brokers: config.kafka.brokers,
      connectionTimeout: config.kafka.connectionTimeout,
      requestTimeout: config.kafka.requestTimeout,
      retry: config.kafka.retry,
      logLevel: logLevel.INFO,
    });
  }

  async getProducer(): Promise<Producer> {
    if (!this.producer) {
      this.producer = this.kafka.producer({
        allowAutoTopicCreation: false,
        transactionalId: `${config.kafka.clientId}-transactional`,
        maxInFlightRequests: 5,
        idempotent: true,
      });

      await this.producer.connect();
      logger.info('Kafka producer connected');
    }
    return this.producer;
  }

  async createConsumer(groupId: string = config.kafka.groupId): Promise<Consumer> {
    const consumer = this.kafka.consumer({
      groupId,
      sessionTimeout: 30000,
      heartbeatInterval: 3000,
      maxBytesPerPartition: 1048576,
      retry: config.kafka.retry,
    });

    await consumer.connect();
    this.consumers.set(groupId, consumer);
    logger.info(`Kafka consumer connected: ${groupId}`);

    return consumer;
  }

  async getAdmin(): Promise<Admin> {
    if (!this.admin) {
      this.admin = this.kafka.admin();
      await this.admin.connect();
      logger.info('Kafka admin connected');
    }
    return this.admin;
  }

  async createTopics(topics: Array<{
    topic: string;
    numPartitions?: number;
    replicationFactor?: number;
  }>) {
    const admin = await this.getAdmin();

    await admin.createTopics({
      topics: topics.map(t => ({
        topic: t.topic,
        numPartitions: t.numPartitions || 12,
        replicationFactor: t.replicationFactor || 3,
        configEntries: [
          { name: 'compression.type', value: 'snappy' },
          { name: 'retention.ms', value: '604800000' }, // 7 days
          { name: 'segment.ms', value: '86400000' }, // 1 day
        ],
      })),
    });

    logger.info(`Created topics: ${topics.map(t => t.topic).join(', ')}`);
  }

  async send(topic: string, messages: Array<{ key?: string; value: Buffer; headers?: any }>) {
    const producer = await this.getProducer();

    await producer.send({
      topic,
      messages,
      compression: CompressionTypes.Snappy,
    });
  }

  async sendBatch(topicMessages: Array<{ topic: string; messages: Array<any> }>) {
    const producer = await this.getProducer();
    await producer.sendBatch({ topicMessages });
  }

  async sendTransactional(
    topic: string,
    messages: Array<{ key?: string; value: Buffer }>,
    transaction: any
  ) {
    const producer = await this.getProducer();
    const txn = await producer.transaction();

    try {
      await txn.send({ topic, messages });
      await txn.commit();
    } catch (error) {
      await txn.abort();
      throw error;
    }
  }

  async disconnect() {
    if (this.producer) {
      await this.producer.disconnect();
      logger.info('Kafka producer disconnected');
    }

    for (const [groupId, consumer] of this.consumers) {
      await consumer.disconnect();
      logger.info(`Kafka consumer disconnected: ${groupId}`);
    }

    if (this.admin) {
      await this.admin.disconnect();
      logger.info('Kafka admin disconnected');
    }
  }
}

export const kafkaClient = new KafkaClient();
