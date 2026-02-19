import {
  Injectable,
  OnModuleInit,
  OnModuleDestroy,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PlayerLimitsService } from '@modules/player-limits/services/player-limits.service';
import { PlayerFraudProfileService } from '@modules/player-limits/services/player-fraud-profile.service';
import { TransactionManagementService } from '@modules/player-limits/services/transaction-management.service';
import { ApprovalQueueService } from '@modules/withdrawal-approval/services/approval-queue.service';
import { RejectionReason } from '@modules/withdrawal-approval/entities/withdrawal-approval.entity';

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

export interface WithdrawalBlockedEvent {
  playerId: string;
  tenantId: string;
  transactionId: string;
  reason: string;
  incompleteWagering: Array<{
    playerBonusId: string;
    bonusName: string;
    wageringRequired: number;
    wageringCompleted: number;
    remaining: number;
  }>;
  timestamp: string;
  source: string;
}

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private kafka: Kafka;
  private consumer: Consumer;
  private isConnected = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 20;

  // Topics to subscribe to
  private readonly TOPICS = {
    PLAYER_CREATED: 'player.created',
    PLAYER_VERIFIED: 'player.verified',
    PLAYER_SUSPENDED: 'player.suspended',
    PLAYER_LIMITS_UPDATED: 'player.limits.updated',
    WITHDRAWAL_BLOCKED: 'bonus.withdrawal.blocked',
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly eventEmitter: EventEmitter2,
    private readonly playerLimitsService: PlayerLimitsService,
    private readonly fraudProfileService: PlayerFraudProfileService,
    private readonly transactionManagementService: TransactionManagementService,
    private readonly approvalQueueService: ApprovalQueueService,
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
    this.consumer.on('consumer.disconnect', () => {
      this.logger.warn('Kafka consumer disconnected, scheduling reconnect');
      this.isConnected = false;
      this.scheduleReconnect();
    });

    this.consumer.on('consumer.crash', (event) => {
      this.logger.error(`Kafka consumer crashed: ${event.payload.error.message}`);
      this.isConnected = false;
      this.scheduleReconnect();
    });

    await this.connectAndSubscribe();
  }

  private async connectAndSubscribe(): Promise<void> {
    try {
      await this.consumer.connect();
      this.isConnected = true;
      this.logger.log('Kafka consumer connected');

      await this.consumer.subscribe({
        topics: Object.values(this.TOPICS),
        fromBeginning: false,
      });

      await this.consumer.run({
        eachMessage: async (payload: EachMessagePayload) => {
          await this.handleMessage(payload);
        },
      });

      this.reconnectAttempts = 0;
      this.logger.log(`Subscribed to topics: ${Object.values(this.TOPICS).join(', ')}`);
    } catch (error) {
      this.logger.error(`Failed to connect Kafka consumer: ${error.message}`);
      this.scheduleReconnect();
    }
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
        try { await this.consumer.disconnect(); } catch {}
        this.isConnected = false;
        await this.connectAndSubscribe();
      } catch (error) {
        this.logger.error(`Kafka reconnect attempt ${this.reconnectAttempts} failed: ${error.message}`);
        this.scheduleReconnect();
      }
    }, delay);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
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

        case this.TOPICS.WITHDRAWAL_BLOCKED:
          await this.handleWithdrawalBlocked(value);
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
   * Initializes player payment limits and fraud profile
   */
  private async handlePlayerCreated(event: PlayerCreatedEvent): Promise<void> {
    this.logger.log(`Player created: ${event.playerId} (tenant: ${event.tenantId})`);

    // Emit local event for other services to handle
    this.eventEmitter.emit('player.created', event);

    try {
      // Initialize player payment limits based on country/currency
      await this.playerLimitsService.initializePlayerLimits(
        event.playerId,
        event.tenantId,
        event.country,
        event.currency,
      );
      this.logger.log(`Initialized payment limits for player ${event.playerId}`);

      // Create initial fraud profile
      await this.fraudProfileService.createFraudProfile(
        event.playerId,
        event.tenantId,
      );
      this.logger.log(`Created fraud profile for player ${event.playerId}`);
    } catch (error) {
      this.logger.error(
        `Failed to initialize player ${event.playerId}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Handle player verified event
   * Updates payment limits based on KYC level
   */
  private async handlePlayerVerified(event: PlayerVerifiedEvent): Promise<void> {
    this.logger.log(
      `Player verified: ${event.playerId} (KYC level: ${event.kycLevel})`,
    );

    this.eventEmitter.emit('player.verified', event);

    try {
      // Update payment limits based on KYC level
      // Higher KYC levels allow higher deposit/withdrawal limits
      const updatedLimits = await this.playerLimitsService.updateLimitsForKycLevel(
        event.playerId,
        event.tenantId,
        event.kycLevel,
      );

      if (updatedLimits) {
        this.logger.log(
          `Updated limits for player ${event.playerId} to KYC level ${event.kycLevel}`,
        );
      } else {
        this.logger.warn(
          `Could not update limits for player ${event.playerId} - player not found`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Failed to update limits for player ${event.playerId}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Handle player suspended event
   * Cancels pending transactions and blocks payment operations
   */
  private async handlePlayerSuspended(event: PlayerSuspendedEvent): Promise<void> {
    this.logger.warn(
      `Player suspended: ${event.playerId} (reason: ${event.reason})`,
    );

    this.eventEmitter.emit('player.suspended', event);

    try {
      // Cancel any pending transactions
      const cancellationResult = await this.transactionManagementService.cancelPendingTransactions(
        event.playerId,
        event.tenantId,
        `Player suspended: ${event.reason}`,
      );

      if (cancellationResult.cancelledCount > 0) {
        this.logger.log(
          `Cancelled ${cancellationResult.cancelledCount} pending transactions for player ${event.playerId}`,
        );
      }

      if (cancellationResult.errors.length > 0) {
        this.logger.warn(
          `Failed to cancel ${cancellationResult.errors.length} transactions for player ${event.playerId}`,
        );
      }

      // Block new payment operations by updating player status
      await this.playerLimitsService.suspendPlayer(
        event.playerId,
        event.tenantId,
        event.reason,
      );

      // Block in fraud profile as well
      await this.fraudProfileService.blockPlayer(
        event.playerId,
        event.tenantId,
        `Suspended: ${event.reason}`,
      );

      // Emit blocked event for any other services that need to know
      await this.transactionManagementService.blockPaymentOperations(
        event.playerId,
        event.tenantId,
        event.reason,
      );

      this.logger.warn(`Payment operations blocked for player ${event.playerId}`);
    } catch (error) {
      this.logger.error(
        `Failed to process suspension for player ${event.playerId}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Handle player limits updated event
   * Syncs payment limits with player service for fast local validation
   */
  private async handlePlayerLimitsUpdated(event: PlayerLimitsUpdatedEvent): Promise<void> {
    this.logger.log(`Player limits updated: ${event.playerId}`);

    this.eventEmitter.emit('player.limits.updated', event);

    try {
      // Store limits locally for fast validation
      const updatedLimits = await this.playerLimitsService.updateLimitsFromEvent(
        event.playerId,
        event.tenantId,
        event.limits,
      );

      if (updatedLimits) {
        this.logger.log(`Stored updated limits for player ${event.playerId}`);
      } else {
        // If player doesn't exist locally, initialize them
        this.logger.warn(
          `Player ${event.playerId} not found locally, initializing...`,
        );
        await this.playerLimitsService.initializePlayerLimits(
          event.playerId,
          event.tenantId,
        );
        // Then update with the received limits
        await this.playerLimitsService.updateLimitsFromEvent(
          event.playerId,
          event.tenantId,
          event.limits,
        );
      }

      // Emit event for compliance service to update checks
      this.eventEmitter.emit('compliance.limits.updated', {
        playerId: event.playerId,
        tenantId: event.tenantId,
        limits: event.limits,
        updatedAt: event.updatedAt,
      });

      this.logger.log(`Compliance checks updated for player ${event.playerId}`);
    } catch (error) {
      this.logger.error(
        `Failed to update limits for player ${event.playerId}: ${error.message}`,
        error.stack,
      );
    }
  }

  /**
   * Handle withdrawal blocked event from bonus-engine
   * Rejects the withdrawal due to incomplete wagering requirements
   */
  private async handleWithdrawalBlocked(event: WithdrawalBlockedEvent): Promise<void> {
    this.logger.warn(
      `Withdrawal blocked for player ${event.playerId}: ${event.reason}`,
    );

    this.eventEmitter.emit('withdrawal.blocked', event);

    try {
      // Find the approval record by transaction ID
      const approval = await this.approvalQueueService.findByTransactionId(
        event.transactionId,
      );

      if (!approval) {
        this.logger.warn(
          `No approval found for transaction ${event.transactionId} - may already be processed`,
        );
        return;
      }

      // Build details message with wagering info
      const wageringDetails = event.incompleteWagering
        .map(
          (w) =>
            `${w.bonusName}: ${w.wageringCompleted.toFixed(2)}/${w.wageringRequired.toFixed(2)} (${w.remaining.toFixed(2)} remaining)`,
        )
        .join('; ');

      // Reject the withdrawal
      await this.approvalQueueService.rejectWithdrawal({
        approvalId: approval.id,
        rejectedBy: 'bonus-engine-system',
        reason: RejectionReason.WAGERING_INCOMPLETE,
        details: wageringDetails,
        comment: `Automatic rejection: Player has ${event.incompleteWagering.length} bonus(es) with incomplete wagering requirements.`,
      });

      this.logger.log(
        `Rejected withdrawal ${event.transactionId} due to incomplete wagering`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to process withdrawal blocked event for ${event.transactionId}: ${error.message}`,
        error.stack,
      );
    }
  }
}
