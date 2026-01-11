import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer, Consumer, logLevel } from 'kafkajs';

export enum KafkaTopics {
  // Incoming events to process
  TRANSACTION_CREATED = 'wallet.transactions.created',
  TRANSACTION_COMPLETED = 'wallet.transactions.completed',
  DEPOSIT_COMPLETED = 'wallet.transactions.deposit',
  WITHDRAWAL_REQUESTED = 'wallet.transactions.withdrawal',
  PLAYER_REGISTERED = 'gammatrix.player.registered',
  PLAYER_UPDATED = 'gammatrix.player.updated',

  // Outgoing compliance events
  AML_ALERT_CREATED = 'compliance.aml.alert_created',
  AML_ALERT_ESCALATED = 'compliance.aml.alert_escalated',
  KYC_VERIFICATION_STARTED = 'compliance.kyc.verification_started',
  KYC_VERIFICATION_COMPLETED = 'compliance.kyc.verification_completed',
  KYC_VERIFICATION_FAILED = 'compliance.kyc.verification_failed',
  SCREENING_MATCH_FOUND = 'compliance.screening.match_found',
  SOF_VERIFICATION_REQUIRED = 'compliance.sof.required',
  PLAYER_BLOCKED = 'compliance.player.blocked',
  PLAYER_UNBLOCKED = 'compliance.player.unblocked',
  SELF_EXCLUSION_ACTIVATED = 'compliance.rg.self_exclusion',
  GAMSTOP_EXCLUSION_FOUND = 'compliance.rg.gamstop_exclusion',
  DEPOSIT_LIMIT_EXCEEDED = 'compliance.rg.limit_exceeded',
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
    const broker = this.config.get('compliance.kafka.brokers');
    this.enabled = !!broker && broker !== 'kafka:9092';
  }

  async onModuleInit() {
    if (!this.enabled) {
      this.logger.warn('Kafka is disabled (KAFKA_BROKERS not configured)');
      return;
    }

    try {
      const brokerStr = this.config.get('compliance.kafka.brokers', 'kafka:9092');
      const brokers = brokerStr.split(',');

      this.kafka = new Kafka({
        clientId: this.config.get('compliance.kafka.clientId', 'compliance-engine'),
        brokers,
        logLevel: logLevel.WARN,
        retry: {
          initialRetryTime: 100,
          retries: 5,
        },
      });

      // Setup producer
      this.producer = this.kafka.producer({
        allowAutoTopicCreation: true,
        transactionTimeout: 30000,
      });
      await this.producer.connect();
      this.logger.log(`Kafka producer connected to ${brokers.join(', ')}`);

      // Setup consumer
      const groupId = this.config.get('compliance.kafka.groupId', 'compliance-engine-group');
      this.consumer = this.kafka.consumer({ groupId });
      await this.consumer.connect();
      this.logger.log(`Kafka consumer connected (group: ${groupId})`);

      // Subscribe to incoming topics
      await this.subscribeToTopics();

      this.isConnected = true;
    } catch (error) {
      this.logger.error(`Failed to connect to Kafka: ${error.message}`);
      this.isConnected = false;
    }
  }

  private async subscribeToTopics() {
    if (!this.consumer) return;

    const incomingTopics = [
      KafkaTopics.TRANSACTION_CREATED,
      KafkaTopics.TRANSACTION_COMPLETED,
      KafkaTopics.DEPOSIT_COMPLETED,
      KafkaTopics.WITHDRAWAL_REQUESTED,
      KafkaTopics.PLAYER_REGISTERED,
      KafkaTopics.PLAYER_UPDATED,
    ];

    for (const topic of incomingTopics) {
      try {
        await this.consumer.subscribe({ topic, fromBeginning: false });
        this.logger.log(`Subscribed to topic: ${topic}`);
      } catch (error) {
        this.logger.warn(`Failed to subscribe to ${topic}: ${error.message}`);
      }
    }

    await this.consumer.run({
      eachMessage: async ({ topic, partition, message }) => {
        if (message.value) {
          try {
            const data = JSON.parse(message.value.toString());
            this.logger.debug(`Received message on ${topic}`);

            const handlers = this.messageHandlers.get(topic) || [];
            for (const handler of handlers) {
              await handler(data);
            }
          } catch (error) {
            this.logger.error(`Error processing message from ${topic}: ${error.message}`);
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
              source: 'compliance-engine',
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

  // Convenience methods for compliance events
  async publishAmlAlertCreated(data: {
    tenantId: string;
    playerId: string;
    alertId: string;
    alertType: string;
    severity: string;
    riskScore: number;
  }) {
    return this.publish(KafkaTopics.AML_ALERT_CREATED, data, data.playerId);
  }

  async publishKycVerificationCompleted(data: {
    tenantId: string;
    playerId: string;
    verificationId: string;
    status: string;
    level: string;
  }) {
    return this.publish(KafkaTopics.KYC_VERIFICATION_COMPLETED, data, data.playerId);
  }

  async publishScreeningMatchFound(data: {
    tenantId: string;
    playerId: string;
    screeningType: 'PEP' | 'SANCTIONS';
    matchScore: number;
    status: string;
  }) {
    return this.publish(KafkaTopics.SCREENING_MATCH_FOUND, data, data.playerId);
  }

  async publishSofRequired(data: {
    tenantId: string;
    playerId: string;
    verificationId: string;
    triggerAmount: number;
    triggerCurrency: string;
  }) {
    return this.publish(KafkaTopics.SOF_VERIFICATION_REQUIRED, data, data.playerId);
  }

  async publishPlayerBlocked(data: {
    tenantId: string;
    playerId: string;
    reason: string;
    blockType: 'AML' | 'SANCTIONS' | 'GAMSTOP' | 'SELF_EXCLUSION';
    expiresAt?: Date;
  }) {
    return this.publish(KafkaTopics.PLAYER_BLOCKED, data, data.playerId);
  }

  async publishSelfExclusionActivated(data: {
    tenantId: string;
    playerId: string;
    exclusionId: string;
    type: string;
    durationDays: number;
    expiresAt: Date;
  }) {
    return this.publish(KafkaTopics.SELF_EXCLUSION_ACTIVATED, data, data.playerId);
  }

  async publishGamstopExclusionFound(data: {
    tenantId: string;
    playerId: string;
    referenceId: string;
    exclusionEndDate?: Date;
  }) {
    return this.publish(KafkaTopics.GAMSTOP_EXCLUSION_FOUND, data, data.playerId);
  }

  async publishDepositLimitExceeded(data: {
    tenantId: string;
    playerId: string;
    limitType: string;
    limitValue: number;
    attemptedAmount: number;
  }) {
    return this.publish(KafkaTopics.DEPOSIT_LIMIT_EXCEEDED, data, data.playerId);
  }
}
