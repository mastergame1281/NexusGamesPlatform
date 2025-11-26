import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface PlayerCreatedEvent {
  playerId: string;
  tenantId: string;
  email: string;
  username: string;
  country?: string;
  currency: string;
  createdAt: string;
}

export interface PlayerVerifiedEvent {
  playerId: string;
  tenantId: string;
  kycLevel: string;
  verifiedAt: string;
}

export interface PlayerSuspendedEvent {
  playerId: string;
  tenantId: string;
  reason: string;
  suspendedAt: string;
}

export interface PlayerLimitsUpdatedEvent {
  playerId: string;
  tenantId: string;
  limits: {
    dailyDeposit?: number;
    weeklyDeposit?: number;
    monthlyDeposit?: number;
    dailyWithdrawal?: number;
    weeklyWithdrawal?: number;
    monthlyWithdrawal?: number;
  };
  updatedAt: string;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer;
  private isConnected = false;

  // Topics to subscribe to
  private readonly TOPICS = {
    PLAYER_CREATED: 'player.created',
    PLAYER_VERIFIED: 'player.verified',
    PLAYER_SUSPENDED: 'player.suspended',
    PLAYER_LIMITS_UPDATED: 'player.limits.updated',
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    const brokers = this.configService.get<string>('KAFKA_BROKERS', 'localhost:9092');

    this.kafka = new Kafka({
      clientId: 'money-matrix-consumer',
      brokers: brokers.split(','),
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });

    this.consumer = this.kafka.consumer({
      groupId: 'money-matrix-group',
    });
  }

  async onModuleInit(): Promise<void> {
    try {
      await this.consumer.connect();
      this.isConnected = true;
      this.logger.log('Kafka consumer connected');

      // Subscribe to all player-related topics
      await this.consumer.subscribe({
        topics: Object.values(this.TOPICS),
        fromBeginning: false,
      });

      // Start consuming
      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });

      this.logger.log(`Subscribed to topics: ${Object.values(this.TOPICS).join(', ')}`);
    } catch (error) {
      this.logger.error(`Failed to connect Kafka consumer: ${error.message}`);
      // Don't throw - allow app to start without Kafka
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.isConnected) {
      await this.consumer.disconnect();
      this.logger.log('Kafka consumer disconnected');
    }
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;

    if (!message.value) {
      this.logger.warn(`Received empty message on ${topic}`);
      return;
    }

    try {
      const value = JSON.parse(message.value.toString());
      this.logger.debug(`Received message on ${topic}: ${JSON.stringify(value)}`);

      switch (topic) {
        case this.TOPICS.PLAYER_CREATED:
          await this.handlePlayerCreated(value);
          break;

        case this.TOPICS.PLAYER_VERIFIED:
          await this.handlePlayerVerified(value);
          break;

        case this.TOPICS.PLAYER_SUSPENDED:
          await this.handlePlayerSuspended(value);
          break;

        case this.TOPICS.PLAYER_LIMITS_UPDATED:
          await this.handlePlayerLimitsUpdated(value);
          break;

        default:
          this.logger.warn(`Unknown topic: ${topic}`);
      }
    } catch (error) {
      this.logger.error(
        `Error processing message from ${topic}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Handle player created event
   * Could initialize player payment limits, fraud profile, etc.
   */
  private async handlePlayerCreated(event: PlayerCreatedEvent): Promise<void> {
    this.logger.log(`Player created: ${event.playerId} (tenant: ${event.tenantId})`);

    // Emit local event for other services to handle
    this.eventEmitter.emit('player.created', event);

    // TODO: Initialize player payment limits based on country/currency
    // TODO: Create initial fraud profile
  }

  /**
   * Handle player verified event
   * Update limits based on KYC level
   */
  private async handlePlayerVerified(event: PlayerVerifiedEvent): Promise<void> {
    this.logger.log(
      `Player verified: ${event.playerId} (KYC level: ${event.kycLevel})`,
    );

    this.eventEmitter.emit('player.verified', event);

    // TODO: Update payment limits based on KYC level
    // KYC levels typically allow higher deposit/withdrawal limits
  }

  /**
   * Handle player suspended event
   * Block all payment operations
   */
  private async handlePlayerSuspended(event: PlayerSuspendedEvent): Promise<void> {
    this.logger.warn(
      `Player suspended: ${event.playerId} (reason: ${event.reason})`,
    );

    this.eventEmitter.emit('player.suspended', event);

    // TODO: Cancel any pending transactions
    // TODO: Block new payment operations
  }

  /**
   * Handle player limits updated event
   * Sync payment limits with player service
   */
  private async handlePlayerLimitsUpdated(event: PlayerLimitsUpdatedEvent): Promise<void> {
    this.logger.log(`Player limits updated: ${event.playerId}`);

    this.eventEmitter.emit('player.limits.updated', event);

    // TODO: Store limits locally for fast validation
    // TODO: Update compliance checks
  }
}
