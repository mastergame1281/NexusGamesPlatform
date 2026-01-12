import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { KafkaService, KafkaTopics } from '../kafka.service';
import { AmlService } from '../../aml/aml.service';
import { RgService } from '../../responsible-gaming/rg.service';
import { LimitsService } from '../../responsible-gaming/limits/limits.service';

/**
 * Handler for transaction-related Kafka events
 * Triggers AML evaluation and RG limit checks on transactions
 */
@Injectable()
export class TransactionEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(TransactionEventsHandler.name);

  constructor(
    private readonly kafkaService: KafkaService,
    private readonly amlService: AmlService,
    private readonly rgService: RgService,
    private readonly limitsService: LimitsService,
  ) {}

  onModuleInit() {
    // Register handlers for transaction events
    this.kafkaService.registerHandler(
      KafkaTopics.DEPOSIT_COMPLETED,
      this.handleDepositCompleted.bind(this),
    );

    this.kafkaService.registerHandler(
      KafkaTopics.WITHDRAWAL_REQUESTED,
      this.handleWithdrawalRequested.bind(this),
    );

    this.kafkaService.registerHandler(
      KafkaTopics.PLAYER_REGISTERED,
      this.handlePlayerRegistered.bind(this),
    );

    this.logger.log('Transaction event handlers registered');
  }

  /**
   * Handle deposit completed event
   * - Evaluate against AML rules
   * - Update deposit limit usage
   */
  private async handleDepositCompleted(event: {
    tenantId: string;
    playerId: string;
    transactionId: string;
    amount: number;
    currency: string;
    method: string;
    timestamp: string;
    jurisdiction?: string;
    playerData?: {
      kycStatus: string;
      accountAge: number;
      totalDeposits: number;
      totalWithdrawals: number;
      riskScore: number;
      country?: string;
    };
    history?: {
      last24h: number;
      last7d: number;
      last30d: number;
    };
  }): Promise<void> {
    this.logger.log(`Processing deposit event for player ${event.playerId}`);

    try {
      // Record deposit against limits
      await this.limitsService.recordDepositUsage(
        event.tenantId,
        event.playerId,
        event.amount,
      );

      // Skip AML evaluation if we don't have player context
      if (!event.playerData || !event.history) {
        this.logger.debug('Skipping AML evaluation - missing player context');
        return;
      }

      // Run AML evaluation
      const amlResult = await this.amlService.evaluateTransaction(
        event.tenantId,
        {
          playerId: event.playerId,
          tenantId: event.tenantId,
          jurisdiction: event.jurisdiction || 'DEFAULT',
          transaction: {
            id: event.transactionId,
            type: 'deposit',
            amount: event.amount,
            currency: event.currency,
            method: event.method,
            timestamp: new Date(event.timestamp),
          },
          player: event.playerData,
          history: event.history,
        },
      );

      // If alert was created, publish event
      if (amlResult.alertCreated && amlResult.alert) {
        await this.kafkaService.publishAmlAlertCreated({
          tenantId: event.tenantId,
          playerId: event.playerId,
          alertId: amlResult.alert.id,
          alertType: amlResult.alert.alertType,
          severity: amlResult.alert.severity,
          riskScore: amlResult.riskScore,
        });
      }
    } catch (error) {
      this.logger.error(`Error processing deposit event: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle withdrawal request event
   * - Check RG status (exclusions)
   * - Run AML evaluation
   */
  private async handleWithdrawalRequested(event: {
    tenantId: string;
    playerId: string;
    transactionId: string;
    amount: number;
    currency: string;
    method: string;
    timestamp: string;
    jurisdiction?: string;
    playerData?: {
      kycStatus: string;
      accountAge: number;
      totalDeposits: number;
      totalWithdrawals: number;
      riskScore: number;
    };
    history?: {
      last24h: number;
      last7d: number;
      last30d: number;
    };
  }): Promise<void> {
    this.logger.log(`Processing withdrawal request for player ${event.playerId}`);

    try {
      // Check if player can transact (not excluded)
      const canPlay = await this.rgService.canPlay(event.tenantId, event.playerId);
      if (!canPlay.allowed) {
        this.logger.warn(`Player ${event.playerId} blocked from withdrawal: ${canPlay.reason}`);
        // Would typically publish a withdrawal blocked event here
        return;
      }

      // Skip AML evaluation if we don't have player context
      if (!event.playerData || !event.history) {
        return;
      }

      // Run AML evaluation for withdrawal
      const amlResult = await this.amlService.evaluateTransaction(
        event.tenantId,
        {
          playerId: event.playerId,
          tenantId: event.tenantId,
          jurisdiction: event.jurisdiction || 'DEFAULT',
          transaction: {
            id: event.transactionId,
            type: 'withdrawal',
            amount: event.amount,
            currency: event.currency,
            method: event.method,
            timestamp: new Date(event.timestamp),
          },
          player: event.playerData,
          history: event.history,
        },
      );

      if (amlResult.alertCreated && amlResult.alert) {
        await this.kafkaService.publishAmlAlertCreated({
          tenantId: event.tenantId,
          playerId: event.playerId,
          alertId: amlResult.alert.id,
          alertType: amlResult.alert.alertType,
          severity: amlResult.alert.severity,
          riskScore: amlResult.riskScore,
        });
      }
    } catch (error) {
      this.logger.error(`Error processing withdrawal request: ${error.message}`, error.stack);
    }
  }

  /**
   * Handle new player registration
   * - Trigger initial screening if configured
   */
  private async handlePlayerRegistered(event: {
    tenantId: string;
    playerId: string;
    email: string;
    firstName: string;
    lastName: string;
    dateOfBirth?: string;
    nationality?: string;
    jurisdiction?: string;
  }): Promise<void> {
    this.logger.log(`New player registered: ${event.playerId}`);

    // Initial processing could trigger:
    // - PEP/Sanctions screening
    // - Gamstop check (for UK)
    // - KYC initiation

    // For now, just log
    this.logger.debug(`Player ${event.playerId} registered in ${event.jurisdiction || 'unknown'} jurisdiction`);
  }
}
