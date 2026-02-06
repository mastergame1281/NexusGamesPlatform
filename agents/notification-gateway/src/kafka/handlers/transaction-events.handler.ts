import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotificationsGateway } from '../../notifications/notifications.gateway';
import { AuditService } from '../../audit/audit.service';
import { KnockWorkflowService } from '../../knock/knock-workflow.service';
import {
  NotificationType,
  NotificationCategory,
} from '../../notifications/entities/notification.entity';

export interface TransactionEventData {
  playerId: string;
  amount?: string;
  currency?: string;
  transactionId?: string;
  method?: string;
  reason?: string;
  tenantId?: string;
  [key: string]: unknown;
}

/**
 * Handles transaction-related Kafka events (deposits, withdrawals)
 * Uses Knock for cross-channel notification delivery
 */
@Injectable()
export class TransactionEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(TransactionEventsHandler.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly auditService: AuditService,
    private readonly knockWorkflow: KnockWorkflowService,
  ) {}

  onModuleInit() {
    this.logger.log('TransactionEventsHandler initialized');
  }

  async handleDepositCompleted(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency, transactionId, method, tenantId } = data;
    if (!playerId) return;

    try {
      // Trigger Knock workflow for cross-channel delivery
      const knockResult = await this.knockWorkflow.notifyDepositConfirmed(playerId, {
        amount: parseFloat(amount || '0'),
        currency: currency || 'USD',
        transactionId: transactionId || '',
        method,
      }, tenantId);

      this.logger.debug(`Knock workflow triggered: ${knockResult.workflowRunId}`);

      // Also store in local DB for history/feed
      const notification = await this.notificationsService.create({
        playerId,
        type: NotificationType.DEPOSIT_SUCCESS,
        title: 'Deposit Successful',
        message: `Deposit of ${currency || ''} ${amount || 'your funds'} completed`.trim(),
        data: { ...data, knockWorkflowRunId: knockResult.workflowRunId },
      });

      // Real-time WebSocket delivery for in-app
      await this.notificationsGateway.sendToPlayer(playerId, notification, {
        category: NotificationCategory.TRANSACTIONAL,
        checkConsent: false,
        checkQuietHours: false,
      });

      await this.auditService.log({
        action: 'deposit_notification_sent',
        playerId,
        metadata: { transactionId, amount, knockWorkflowRunId: knockResult.workflowRunId },
      });
    } catch (error) {
      this.logger.error(`Failed to send deposit notification: ${error.message}`);
      // Fallback to local notification only
      await this.sendLocalNotification(playerId, NotificationType.DEPOSIT_SUCCESS, data);
    }
  }

  async handleWithdrawalApproved(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency, transactionId, method, tenantId } = data;
    if (!playerId) return;

    try {
      // Trigger Knock workflow
      const knockResult = await this.knockWorkflow.notifyWithdrawalConfirmed(playerId, {
        amount: parseFloat(amount || '0'),
        currency: currency || 'USD',
        transactionId: transactionId || '',
        method,
      }, tenantId);

      const notification = await this.notificationsService.create({
        playerId,
        type: NotificationType.WITHDRAWAL_APPROVED,
        title: 'Withdrawal Approved',
        message: `Withdrawal of ${currency || ''} ${amount || 'your funds'} approved`.trim(),
        data: { ...data, knockWorkflowRunId: knockResult.workflowRunId },
      });

      await this.notificationsGateway.sendToPlayer(playerId, notification, {
        category: NotificationCategory.TRANSACTIONAL,
        checkConsent: false,
        checkQuietHours: false,
      });

      await this.auditService.log({
        action: 'withdrawal_approved_notification_sent',
        playerId,
        metadata: { transactionId, amount, knockWorkflowRunId: knockResult.workflowRunId },
      });
    } catch (error) {
      this.logger.error(`Failed to send withdrawal approved notification: ${error.message}`);
      await this.sendLocalNotification(playerId, NotificationType.WITHDRAWAL_APPROVED, data);
    }
  }

  async handleWithdrawalPending(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency, transactionId, method, tenantId } = data;
    if (!playerId) return;

    try {
      const knockResult = await this.knockWorkflow.notifyWithdrawalPending(playerId, {
        amount: parseFloat(amount || '0'),
        currency: currency || 'USD',
        transactionId: transactionId || '',
        method,
      }, tenantId);

      const notification = await this.notificationsService.create({
        playerId,
        type: NotificationType.WITHDRAWAL_PENDING,
        title: 'Withdrawal Pending',
        message: `Withdrawal of ${currency || ''} ${amount || 'your funds'} is being processed`.trim(),
        data: { ...data, knockWorkflowRunId: knockResult.workflowRunId },
      });

      await this.notificationsGateway.sendToPlayer(playerId, notification, {
        category: NotificationCategory.TRANSACTIONAL,
        checkConsent: false,
        checkQuietHours: false,
      });

      await this.auditService.log({
        action: 'withdrawal_pending_notification_sent',
        playerId,
        metadata: { transactionId, amount },
      });
    } catch (error) {
      this.logger.error(`Failed to send withdrawal pending notification: ${error.message}`);
    }
  }

  async handleWithdrawalRejected(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency, reason } = data;
    if (!playerId) return;

    const amountStr = amount ? `${currency || ''} ${amount}`.trim() : '';

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.WITHDRAWAL_REJECTED,
      title: 'Withdrawal Rejected',
      message: `Withdrawal${amountStr ? ` of ${amountStr}` : ''} rejected${reason ? `: ${reason}` : ''}`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
      checkConsent: false,
      checkQuietHours: false,
    });

    await this.auditService.log({
      action: 'withdrawal_rejected_notification_sent',
      playerId,
      metadata: { transactionId: data.transactionId, amount, reason },
    });
  }

  /**
   * Fallback for when Knock is unavailable
   */
  private async sendLocalNotification(
    playerId: string,
    type: NotificationType,
    data: TransactionEventData,
  ): Promise<void> {
    const { amount, currency } = data;
    const amountStr = amount ? `${currency || ''} ${amount}`.trim() : 'your funds';

    const titles: Record<NotificationType, string> = {
      [NotificationType.DEPOSIT_SUCCESS]: 'Deposit Successful',
      [NotificationType.WITHDRAWAL_APPROVED]: 'Withdrawal Approved',
      [NotificationType.WITHDRAWAL_PENDING]: 'Withdrawal Pending',
      [NotificationType.WITHDRAWAL_REJECTED]: 'Withdrawal Rejected',
    } as Record<NotificationType, string>;

    const notification = await this.notificationsService.create({
      playerId,
      type,
      title: titles[type] || 'Transaction Update',
      message: `Transaction of ${amountStr} processed`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
      checkConsent: false,
      checkQuietHours: false,
    });
  }
}
