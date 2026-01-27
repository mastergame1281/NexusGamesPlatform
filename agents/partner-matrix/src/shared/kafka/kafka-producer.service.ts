import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, ProducerRecord, SASLOptions } from 'kafkajs';
import {
  CommissionCalculatedEvent,
  CommissionApprovedEvent,
  PaymentInitiatedEvent,
  PaymentCompletedEvent,
  FraudDetectedEvent,
} from './events';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private kafka: Kafka | null = null;
  private producer: Producer | null = null;
  private isConnected = false;
  private isEnabled = false;

  constructor(private configService: ConfigService) {
    const brokersConfig = this.configService.get<string>('KAFKA_BROKERS', '');
    const enabled = this.configService.get<string>('KAFKA_ENABLED', 'false') === 'true';

    // Skip Kafka initialization if not configured or disabled
    if (!enabled || !brokersConfig || brokersConfig === 'localhost:9092') {
      this.logger.warn('Kafka is disabled (KAFKA_ENABLED not set or KAFKA_BROKERS not configured)');
      return;
    }

    this.isEnabled = true;
    const brokers = brokersConfig.split(',');

    this.kafka = new Kafka({
      clientId: 'partner-matrix-producer',
      brokers,
      ssl: this.configService.get<string>('KAFKA_SSL', 'false') === 'true',
      sasl: this.getSaslConfig(),
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.producer = this.kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: 30000,
    });
  }

  private getSaslConfig(): SASLOptions | undefined {
    const mechanism = this.configService.get<string>('KAFKA_SASL_MECHANISM');
    const username = this.configService.get<string>('KAFKA_SASL_USERNAME');
    const password = this.configService.get<string>('KAFKA_SASL_PASSWORD');

    if (mechanism && username && password) {
      if (mechanism === 'plain') {
        return { mechanism: 'plain', username, password };
      } else if (mechanism === 'scram-sha-256') {
        return { mechanism: 'scram-sha-256', username, password };
      } else if (mechanism === 'scram-sha-512') {
        return { mechanism: 'scram-sha-512', username, password };
      }
    }
    return undefined;
  }

  async onModuleInit() {
    if (!this.isEnabled || !this.producer) {
      return;
    }

    try {
      await this.producer.connect();
      this.isConnected = true;
      this.logger.log('Kafka producer connected');
    } catch (error) {
      this.logger.error('Failed to connect Kafka producer', error);
    }
  }

  async onModuleDestroy() {
    if (this.isConnected && this.producer) {
      await this.producer.disconnect();
      this.logger.log('Kafka producer disconnected');
    }
  }

  private async send(record: ProducerRecord): Promise<void> {
    if (!this.isConnected || !this.producer) {
      this.logger.warn('Kafka producer not connected, skipping message');
      return;
    }

    try {
      await this.producer.send(record);
      this.logger.debug(`Message sent to topic ${record.topic}`);
    } catch (error) {
      this.logger.error(`Failed to send message to ${record.topic}`, error);
      throw error;
    }
  }

  async publishCommissionCalculated(event: CommissionCalculatedEvent): Promise<void> {
    await this.send({
      topic: 'partner.commission.calculated',
      messages: [
        {
          key: event.affiliateId,
          value: JSON.stringify(event),
          headers: {
            eventType: event.eventType,
            timestamp: new Date().toISOString(),
          },
        },
      ],
    });
  }

  async publishCommissionApproved(event: CommissionApprovedEvent): Promise<void> {
    await this.send({
      topic: 'partner.commission.approved',
      messages: [
        {
          key: event.affiliateId,
          value: JSON.stringify(event),
          headers: {
            eventType: event.eventType,
            timestamp: new Date().toISOString(),
          },
        },
      ],
    });
  }

  async publishPaymentInitiated(event: PaymentInitiatedEvent): Promise<void> {
    await this.send({
      topic: 'partner.payment.initiated',
      messages: [
        {
          key: event.affiliateId,
          value: JSON.stringify(event),
          headers: {
            eventType: event.eventType,
            timestamp: new Date().toISOString(),
          },
        },
      ],
    });
  }

  async publishPaymentCompleted(event: PaymentCompletedEvent): Promise<void> {
    await this.send({
      topic: 'partner.payment.completed',
      messages: [
        {
          key: event.affiliateId,
          value: JSON.stringify(event),
          headers: {
            eventType: event.eventType,
            timestamp: new Date().toISOString(),
          },
        },
      ],
    });
  }

  async publishFraudDetected(event: FraudDetectedEvent): Promise<void> {
    await this.send({
      topic: 'partner.fraud.detected',
      messages: [
        {
          key: event.affiliateId,
          value: JSON.stringify(event),
          headers: {
            eventType: event.eventType,
            severity: event.severity,
            timestamp: new Date().toISOString(),
          },
        },
      ],
    });
  }
}
