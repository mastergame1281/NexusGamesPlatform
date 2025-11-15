import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { WageringListener } from './wagering.listener';

@Injectable()
export class KafkaConsumerService implements OnModuleInit {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer;

  constructor(
    private readonly configService: ConfigService,
    private readonly wageringListener: WageringListener,
  ) {
    const brokers = this.configService.get<string>('KAFKA_BROKERS')?.split(',') || ['localhost:9092'];
    const clientId = this.configService.get<string>('KAFKA_CLIENT_ID') || 'gammatrix-core';
    const groupId = this.configService.get<string>('KAFKA_GROUP_ID') || 'bonus-engine-group';

    this.kafka = new Kafka({
      clientId,
      brokers,
    });

    this.consumer = this.kafka.consumer({ groupId });
  }

  async onModuleInit() {
    await this.connect();
  }

  private async connect() {
    try {
      await this.consumer.connect();
      this.logger.log('Kafka consumer connected');

      // Subscribe to relevant topics
      await this.consumer.subscribe({
        topics: [
          'game.bet.placed',
          'game.round.completed',
          'transaction.deposit.completed',
          'player.registered',
          'player.win.streak',
          'player.referral.completed',
          'player.daily.login',
        ],
        fromBeginning: false,
      });

      // Start consuming messages
      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });

      this.logger.log('Kafka consumer is running');
    } catch (error) {
      this.logger.error('Failed to connect Kafka consumer:', error);
      // Retry connection after 5 seconds
      setTimeout(() => this.connect(), 5000);
    }
  }

  private async handleMessage(payload: EachMessagePayload) {
    const { topic, partition, message } = payload;

    try {
      const value = message.value?.toString();
      if (!value) return;

      const data = JSON.parse(value);
      this.logger.debug(`Received message from ${topic}: ${message.key}`);

      // Route message to appropriate handler
      switch (topic) {
        case 'game.bet.placed':
          await this.wageringListener.handleBetPlaced(data);
          break;

        case 'game.round.completed':
          await this.wageringListener.handleGameRoundCompleted(data);
          break;

        case 'transaction.deposit.completed':
          await this.wageringListener.handleDepositCompleted(data);
          break;

        case 'player.registered':
          await this.wageringListener.handlePlayerRegistered(data);
          break;

        case 'player.win.streak':
          await this.wageringListener.handleWinStreak(data);
          break;

        case 'player.referral.completed':
          await this.wageringListener.handleReferralCompleted(data);
          break;

        case 'player.daily.login':
          await this.wageringListener.handleDailyLogin(data);
          break;

        default:
          this.logger.warn(`Unhandled topic: ${topic}`);
      }
    } catch (error) {
      this.logger.error(`Failed to process message from ${topic}:`, error);
      // Message will not be committed, will be retried
    }
  }

  async onModuleDestroy() {
    try {
      await this.consumer.disconnect();
      this.logger.log('Kafka consumer disconnected');
    } catch (error) {
      this.logger.error('Error disconnecting Kafka consumer:', error);
    }
  }
}
