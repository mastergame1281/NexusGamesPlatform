import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { NotificationsService } from '../../notifications/notifications.service';
import { NotificationsGateway } from '../../notifications/notifications.gateway';
import { AuditService } from '../../audit/audit.service';
import {
  NotificationType,
  NotificationCategory,
} from '../../notifications/entities/notification.entity';

export interface TransactionEventData {
  playerId: string;
  amount?: string;
  currency?: string;
  transactionId?: string;
  reason?: string;
  [key: string]: unknown;
}

/**
 * Handles transaction-related Kafka events (deposits, withdrawals)
 */
@Injectable()
export class TransactionEventsHandler implements OnModuleInit {
  private readonly logger = new Logger(TransactionEventsHandler.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly notificationsGateway: NotificationsGateway,
    private readonly auditService: AuditService,
  ) {}

  onModuleInit() {
    this.logger.log('TransactionEventsHandler initialized');
  }

  async handleDepositCompleted(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency } = data;
    if (!playerId) return;

    const amountStr = amount ? `${currency || ''} ${amount}`.trim() : '';

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.DEPOSIT_SUCCESS,
      title: 'Deposit Successful',
      message: `Deposit of ${amountStr || 'your funds'} completed`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
      checkConsent: false, // Transactional notifications don't require consent
      checkQuietHours: false, // Transactional notifications bypass quiet hours
    });

    await this.auditService.log({
      action: 'deposit_notification_sent',
      playerId,
      metadata: { transactionId: data.transactionId, amount },
    });
  }

  async handleWithdrawalApproved(data: TransactionEventData): Promise<void> {
    const { playerId, amount, currency } = data;
    if (!playerId) return;

    const amountStr = amount ? `${currency || ''} ${amount}`.trim() : '';

    const notification = await this.notificationsService.create({
      playerId,
      type: NotificationType.WITHDRAWAL_APPROVED,
      title: 'Withdrawal Approved',
      message: `Withdrawal of ${amountStr || 'your funds'} approved`,
      data,
    });

    await this.notificationsGateway.sendToPlayer(playerId, notification, {
      category: NotificationCategory.TRANSACTIONAL,
      checkConsent: false,
      checkQuietHours: false,
    });

    await this.auditService.log({
      action: 'withdrawal_approved_notification_sent',
      playerId,
      metadata: { transactionId: data.transactionId, amount },
    });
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
}
