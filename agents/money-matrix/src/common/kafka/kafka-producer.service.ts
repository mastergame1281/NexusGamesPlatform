import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, logLevel } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import {
  WalletDepositEvent,
  WalletWithdrawalEvent,
  TransactionFailedEvent,
  FraudAlertEvent,
} from './events';

export enum KafkaTopic {
  WALLET_TRANSACTIONS = 'wallet.transactions',
  WALLET_DEPOSIT = 'wallet.transactions.deposit',
  WALLET_WITHDRAWAL = 'wallet.transactions.withdrawal',
  FRAUD_ALERTS = 'fraud.alerts',
  PAYMENT_EVENTS = 'payment.events',
}

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private producer: Producer;
  private isConnected = false;
  private readonly enabled: boolean;

  constructor(private readonly configService: ConfigService) {
    this.enabled = this.configService.get<string>('KAFKA_ENABLED', 'true') === 'true';

    const brokers = this.configService.get<string>('KAFKA_BROKERS', 'localhost:9092').split(',');
    const clientId = this.configService.get<string>('KAFKA_CLIENT_ID', 'money-matrix');

    const kafka = new Kafka({
      clientId,
      brokers,
      connectionTimeout: 10000,
      retry: {
        initialRetryTime: 100,
        retries: 5,
      },
      logLevel: logLevel.WARN,
    });

    this.producer = kafka.producer({
      allowAutoTopicCreation: false,
      idempotent: true,
    });
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled. Events will not be published.');
      return;
    }

    try {
      await this.producer.connect();
      this.isConnected = true;
      this.logger.log('Kafka producer connected successfully');
    } catch (error) {
      this.logger.error(`Failed to connect Kafka producer: ${error.message}`);
      this.isConnected = false;
    }
  }

  async onModuleDestroy() {
    if (this.isConnected) {
      await this.producer.disconnect();
      this.logger.log('Kafka producer disconnected');
    }
  }

  /**
   * Emit a deposit event
   */
  async emitDepositEvent(event: Omit<WalletDepositEvent, 'eventId' | 'eventType' | 'timestamp'>): Promise<void> {
    const fullEvent: WalletDepositEvent = {
      eventId: uuidv4(),
      eventType: 'wallet.transactions.deposit',
      timestamp: new Date().toISOString(),
      ...event,
    };

    await this.emit(KafkaTopic.WALLET_DEPOSIT, fullEvent.payload.transactionId, fullEvent);
  }

  /**
   * Emit a withdrawal event
   */
  async emitWithdrawalEvent(event: Omit<WalletWithdrawalEvent, 'eventId' | 'eventType' | 'timestamp'>): Promise<void> {
    const fullEvent: WalletWithdrawalEvent = {
      eventId: uuidv4(),
      eventType: 'wallet.transactions.withdrawal',
      timestamp: new Date().toISOString(),
      ...event,
    };

    await this.emit(KafkaTopic.WALLET_WITHDRAWAL, fullEvent.payload.transactionId, fullEvent);
  }

  /**
   * Emit a transaction failed event
   */
  async emitTransactionFailedEvent(event: Omit<TransactionFailedEvent, 'eventId' | 'eventType' | 'timestamp'>): Promise<void> {
    const fullEvent: TransactionFailedEvent = {
      eventId: uuidv4(),
      eventType: 'wallet.transactions.failed',
      timestamp: new Date().toISOString(),
      ...event,
    };

    await this.emit(KafkaTopic.WALLET_TRANSACTIONS, fullEvent.payload.transactionId, fullEvent);
  }

  /**
   * Emit a fraud alert event
   */
  async emitFraudAlert(event: Omit<FraudAlertEvent, 'eventId' | 'eventType' | 'timestamp'>): Promise<void> {
    const fullEvent: FraudAlertEvent = {
      eventId: uuidv4(),
      eventType: 'fraud.alerts.high_risk',
      timestamp: new Date().toISOString(),
      ...event,
    };

    await this.emit(KafkaTopic.FRAUD_ALERTS, fullEvent.payload.transactionId, fullEvent);
  }

  /**
   * Generic emit method
   */
  async emit<T>(topic: string, key: string, message: T): Promise<void> {
    if (!this.enabled) {
      this.logger.debug(`Kafka disabled - would emit to ${topic}: ${key}`);
      return;
    }

    if (!this.isConnected) {
      this.logger.warn(`Kafka not connected - buffering message to ${topic}`);
      // In production, implement a dead letter queue or retry mechanism
      return;
    }

    try {
      await this.producer.send({
        topic,
        messages: [
          {
            key,
            value: JSON.stringify(message),
            headers: {
              'content-type': 'application/json',
              'event-source': 'money-matrix',
              'correlation-id': key,
            },
          },
        ],
      });

      this.logger.debug(`Emitted to ${topic}: ${key}`);
    } catch (error) {
      this.logger.error(`Failed to emit to ${topic}: ${error.message}`);
      // Non-blocking: Kafka events are for observability/downstream processing.
      // Never let Kafka failures kill payment-critical flows.
    }
  }

  /**
   * Check if Kafka is connected
   */
  isKafkaConnected(): boolean {
    return this.isConnected;
  }
}
