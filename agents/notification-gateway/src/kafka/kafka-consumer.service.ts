import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, logLevel, EachMessagePayload } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';

import { PlayerEventsHandler } from './handlers/player-events.handler';
import { TransactionEventsHandler } from './handlers/transaction-events.handler';
import { RGEventsHandler } from './handlers/rg-events.handler';
import { SmsEventsHandler, SmsEventData } from './handlers/sms-events.handler';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/entities/notification.entity';

/**
 * Kafka topics to consume
 */
const NOTIFICATION_TOPICS = [
  // Bonus events
  'bonus.bonus.claimed',
  'bonus.bonus.completed',
  'bonus.bonus.expired',
  'bonus.wagering.completed',
  'bonus.loyalty.tier_upgraded',
  'bonus.loyalty.cashback_redeemed',
  'bonus.player.level_up',
  'bonus.achievement.unlocked',
  // Transaction events
  'money.deposit.completed',
  'money.withdrawal.approved',
  'money.withdrawal.rejected',
  // Account events
  'gammatrix.player.verified',
  // System events
  'system.announcement',
  // Responsible Gaming events
  'rg.session.reminder',
  'rg.limit.deposit_warning',
  'rg.limit.loss_warning',
  'rg.exclusion.activated',
  'rg.reality_check',
  'rg.limit.time_warning',
  'rg.limit.wager_warning',
  'rg.cooloff.activated',
  // SMS events
  'sms.send',
  'sms.delivered',
  'sms.failed',
];

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 20;

  constructor(
    private readonly configService: ConfigService,
    private readonly playerEventsHandler: PlayerEventsHandler,
    private readonly transactionEventsHandler: TransactionEventsHandler,
    private readonly rgEventsHandler: RGEventsHandler,
    private readonly smsEventsHandler: SmsEventsHandler,
    private readonly notificationsGateway: NotificationsGateway,
  ) {
    const brokers = this.configService.get<string[]>('kafka.brokers') || [
      'localhost:9092',
    ];
    const clientId =
      this.configService.get<string>('kafka.clientId') || 'notification-gateway';

    this.kafka = new Kafka({
      clientId,
      brokers,
      logLevel: logLevel.WARN,
    });
  }

  async onModuleInit() {
    await this.startConsumer();
  }

  async onModuleDestroy() {
    await this.stopConsumer();
  }

  private async startConsumer(): Promise<void> {
    try {
      const groupId =
        this.configService.get<string>('kafka.groupId') || 'notification-gateway';

      this.consumer = this.kafka.consumer({ groupId });

      this.consumer.on('consumer.disconnect', () => {
        this.logger.warn('Kafka consumer disconnected, scheduling reconnect');
        this.scheduleReconnect();
      });

      this.consumer.on('consumer.crash', (event) => {
        this.logger.error(`Kafka consumer crashed: ${event.payload.error.message}`);
        this.scheduleReconnect();
      });

      await this.connectAndSubscribe();
    } catch (err) {
      this.logger.error(`Failed to start Kafka consumer: ${(err as Error).message}`);
      this.scheduleReconnect();
    }
  }

  private async connectAndSubscribe(): Promise<void> {
    if (!this.consumer) return;

    await this.consumer.connect();
    this.logger.log('Kafka consumer connected');

    for (const topic of NOTIFICATION_TOPICS) {
      try {
        await this.consumer.subscribe({ topic, fromBeginning: false });
      } catch (err) {
        this.logger.warn(`Failed to subscribe to topic ${topic}: ${(err as Error).message}`);
      }
    }

    await this.consumer.run({
      eachMessage: async (payload: EachMessagePayload) => {
        await this.handleMessage(payload);
      },
    });

    this.reconnectAttempts = 0;
    this.logger.log(
      `Subscribed to ${NOTIFICATION_TOPICS.length} notification topics`,
    );
  }

  private scheduleReconnect(): void {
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
        if (this.consumer) {
          try { await this.consumer.disconnect(); } catch {}
        }
        await this.connectAndSubscribe();
      } catch (error) {
        this.logger.error(`Kafka reconnect attempt ${this.reconnectAttempts} failed: ${(error as Error).message}`);
        this.scheduleReconnect();
      }
    }, delay);
  }

  private async stopConsumer(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.consumer) {
      try {
        await this.consumer.disconnect();
        this.logger.log('Kafka consumer disconnected');
      } catch (err) {
        this.logger.error(`Error disconnecting Kafka consumer: ${(err as Error).message}`);
      }
    }
  }

  private async handleMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, message } = payload;

    if (!message.value) {
      return;
    }

    try {
      const data = JSON.parse(message.value.toString());
      this.logger.debug(`Received message on topic ${topic}`);

      await this.routeMessage(topic, data);
    } catch (err) {
      this.logger.error(
        `Failed to process message from ${topic}: ${(err as Error).message}`,
      );
    }
  }

  private async routeMessage(
    topic: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    switch (topic) {
      // Player/Bonus events
      case 'bonus.bonus.claimed':
        await this.playerEventsHandler.handleBonusClaimed(data as { playerId: string });
        break;
      case 'bonus.bonus.completed':
        await this.playerEventsHandler.handleBonusCompleted(data as { playerId: string });
        break;
      case 'bonus.bonus.expired':
        await this.playerEventsHandler.handleBonusExpired(data as { playerId: string });
        break;
      case 'bonus.wagering.completed':
        await this.playerEventsHandler.handleWageringCompleted(data as { playerId: string });
        break;
      case 'bonus.loyalty.tier_upgraded':
        await this.playerEventsHandler.handleTierUpgraded(data as { playerId: string });
        break;
      case 'bonus.loyalty.cashback_redeemed':
        await this.playerEventsHandler.handleCashbackRedeemed(data as { playerId: string });
        break;
      case 'bonus.player.level_up':
        await this.playerEventsHandler.handleLevelUp(data as { playerId: string });
        break;
      case 'bonus.achievement.unlocked':
        await this.playerEventsHandler.handleAchievementUnlocked(data as { playerId: string });
        break;
      case 'gammatrix.player.verified':
        await this.playerEventsHandler.handleAccountVerified(data as { playerId: string });
        break;

      // Transaction events
      case 'money.deposit.completed':
        await this.transactionEventsHandler.handleDepositCompleted(data as { playerId: string });
        break;
      case 'money.withdrawal.approved':
        await this.transactionEventsHandler.handleWithdrawalApproved(data as { playerId: string });
        break;
      case 'money.withdrawal.rejected':
        await this.transactionEventsHandler.handleWithdrawalRejected(data as { playerId: string });
        break;

      // System announcements
      case 'system.announcement':
        await this.handleSystemAnnouncement(data);
        break;

      // Responsible Gaming events
      case 'rg.session.reminder':
        await this.rgEventsHandler.handleSessionReminder(data as { playerId: string });
        break;
      case 'rg.limit.deposit_warning':
        await this.rgEventsHandler.handleDepositLimitWarning(data as { playerId: string });
        break;
      case 'rg.limit.loss_warning':
        await this.rgEventsHandler.handleLossLimitWarning(data as { playerId: string });
        break;
      case 'rg.exclusion.activated':
        await this.rgEventsHandler.handleSelfExclusionActivated(data as { playerId: string });
        break;
      case 'rg.reality_check':
        await this.rgEventsHandler.handleRealityCheck(data as { playerId: string });
        break;
      case 'rg.limit.time_warning':
        await this.rgEventsHandler.handleTimeLimitWarning(data as { playerId: string });
        break;
      case 'rg.limit.wager_warning':
        await this.rgEventsHandler.handleWagerLimitWarning(data as { playerId: string });
        break;
      case 'rg.cooloff.activated':
        await this.rgEventsHandler.handleCoolOffActivated(data as { playerId: string });
        break;

      // SMS events
      case 'sms.send':
        await this.smsEventsHandler.handleSmsSend(data as { to: string; message: string });
        break;
      case 'sms.delivered':
        await this.smsEventsHandler.handleSmsDelivered(data as SmsEventData);
        break;
      case 'sms.failed':
        await this.smsEventsHandler.handleSmsFailed(data as SmsEventData);
        break;

      default:
        this.logger.warn(`Unknown topic: ${topic}`);
    }
  }

  private async handleSystemAnnouncement(
    data: Record<string, unknown>,
  ): Promise<void> {
    const notification = {
      id: uuidv4(),
      type: NotificationType.SYSTEM_ANNOUNCEMENT,
      title: (data.title as string) || 'Announcement',
      message: (data.message as string) || 'System announcement',
      data,
      isRead: false,
      createdAt: new Date(),
    };

    await this.notificationsGateway.broadcast(notification);
    this.logger.log('Broadcasted system announcement');
  }
}
