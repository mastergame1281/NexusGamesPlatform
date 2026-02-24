import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, In } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Dispute, DisputeStatus } from '../entities/dispute.entity';
import { DisputeService } from './dispute.service';
import { TimelineEventType } from '../entities/dispute-timeline.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

@Injectable()
export class SlaMonitorService {
  private readonly logger = new Logger(SlaMonitorService.name);

  constructor(
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    private readonly disputeService: DisputeService,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Check SLA compliance every 15 minutes
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async checkSlaCompliance(): Promise<void> {
    this.logger.log('Running SLA compliance check');

    const now = new Date();
    const activeStatuses = [
      DisputeStatus.OPEN,
      DisputeStatus.UNDER_INVESTIGATION,
      DisputeStatus.PENDING_EVIDENCE,
      DisputeStatus.PENDING_PROVIDER,
      DisputeStatus.PENDING_REVIEW,
      DisputeStatus.ESCALATED,
    ];

    // Find disputes approaching SLA deadline (within 2 hours)
    const warningThreshold = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    const approachingDeadline = await this.disputeRepo.find({
      where: {
        status: In(activeStatuses),
        slaBreached: false,
        slaDeadline: LessThan(warningThreshold),
      },
    });

    for (const dispute of approachingDeadline) {
      if (dispute.slaDeadline <= now) {
        // SLA breached
        await this.handleSlaBreached(dispute);
      } else {
        // SLA warning
        await this.handleSlaWarning(dispute);
      }
    }

    // Check response deadline
    const responseDeadlinePassed = await this.disputeRepo.find({
      where: {
        status: DisputeStatus.OPEN,
        responseDeadline: LessThan(now),
      },
    });

    for (const dispute of responseDeadlinePassed) {
      await this.handleResponseDeadlineMissed(dispute);
    }

    this.logger.log(`SLA check complete. Warnings: ${approachingDeadline.length}, Response missed: ${responseDeadlinePassed.length}`);
  }

  /**
   * Handle SLA breach
   */
  private async handleSlaBreached(dispute: Dispute): Promise<void> {
    if (dispute.slaBreached) return; // Already marked

    dispute.slaBreached = true;
    await this.disputeRepo.save(dispute);

    // Add timeline event
    await this.disputeService.addTimelineEvent(dispute.id, {
      eventType: TimelineEventType.SLA_BREACHED,
      title: 'SLA Breached',
      description: `Dispute has exceeded its SLA deadline`,
      actorType: 'SYSTEM',
      isVisibleToPlayer: false,
      metadata: {
        slaDeadline: dispute.slaDeadline,
        breachedAt: new Date(),
      },
    });

    // Emit event
    this.eventEmitter.emit('dispute.sla.breached', {
      disputeId: dispute.id,
      disputeReference: dispute.disputeReference,
      slaDeadline: dispute.slaDeadline,
      assignedTo: dispute.assignedTo,
    });

    // Send notification
    await this.sendSlaNotification(dispute, 'SLA_BREACHED');

    this.logger.warn(`SLA breached for dispute ${dispute.disputeReference}`);
  }

  /**
   * Handle SLA warning
   */
  private async handleSlaWarning(dispute: Dispute): Promise<void> {
    // Check if warning was already sent (check timeline)
    const existingWarning = await this.disputeService.getTimeline(dispute.id);
    const hasWarning = existingWarning.some(
      e => e.eventType === TimelineEventType.SLA_WARNING &&
           new Date(e.createdAt).getTime() > Date.now() - 2 * 60 * 60 * 1000
    );

    if (hasWarning) return;

    // Add timeline event
    await this.disputeService.addTimelineEvent(dispute.id, {
      eventType: TimelineEventType.SLA_WARNING,
      title: 'SLA Warning',
      description: `Dispute approaching SLA deadline in ${this.getTimeRemaining(dispute.slaDeadline)}`,
      actorType: 'SYSTEM',
      isVisibleToPlayer: false,
      metadata: {
        slaDeadline: dispute.slaDeadline,
        timeRemaining: dispute.slaDeadline.getTime() - Date.now(),
      },
    });

    // Send warning notification
    await this.sendSlaNotification(dispute, 'SLA_WARNING');

    this.logger.log(`SLA warning sent for dispute ${dispute.disputeReference}`);
  }

  /**
   * Handle response deadline missed
   */
  private async handleResponseDeadlineMissed(dispute: Dispute): Promise<void> {
    // Auto-escalate if no response
    if (!dispute.assignedTo) {
      await this.disputeService.escalateDispute(
        dispute.id,
        'SUPERVISOR',
        'SYSTEM',
        'Initial response deadline missed - no assignment',
      );
    }

    await this.sendSlaNotification(dispute, 'RESPONSE_DEADLINE_MISSED');
  }

  /**
   * Get time remaining in human readable format
   */
  private getTimeRemaining(deadline: Date): string {
    const remaining = deadline.getTime() - Date.now();
    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    return `${minutes}m`;
  }

  /**
   * Send SLA notification
   */
  private async sendSlaNotification(dispute: Dispute, type: string): Promise<void> {
    try {
      await this.kafkaProducer.emit('notifications.internal', dispute.id, {
        type,
        title: `Dispute ${dispute.disputeReference} - ${type.replace(/_/g, ' ')}`,
        message: this.getSlaNotificationMessage(dispute, type),
        data: {
          disputeId: dispute.id,
          disputeReference: dispute.disputeReference,
          playerId: dispute.playerId,
          assignedTo: dispute.assignedTo,
          slaDeadline: dispute.slaDeadline,
          priority: dispute.priority,
        },
        priority: 'high',
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Failed to send SLA notification: ${error.message}`);
    }
  }

  /**
   * Get notification message
   */
  private getSlaNotificationMessage(dispute: Dispute, type: string): string {
    switch (type) {
      case 'SLA_WARNING':
        return `Dispute ${dispute.disputeReference} is approaching its SLA deadline. Time remaining: ${this.getTimeRemaining(dispute.slaDeadline)}`;
      case 'SLA_BREACHED':
        return `Dispute ${dispute.disputeReference} has exceeded its SLA deadline. Immediate action required.`;
      case 'RESPONSE_DEADLINE_MISSED':
        return `Dispute ${dispute.disputeReference} has not received initial response within the required timeframe.`;
      default:
        return `SLA alert for dispute ${dispute.disputeReference}`;
    }
  }

  /**
   * Get SLA metrics
   */
  async getSlaMetrics(fromDate?: Date, toDate?: Date, tenantId?: string): Promise<{
    totalDisputes: number;
    withinSla: number;
    breached: number;
    slaComplianceRate: number;
    avgResolutionTimeHours: number;
    currentAtRisk: number;
  }> {
    const where: any = {};
    if (fromDate && toDate) {
      where.createdAt = {
        $gte: fromDate,
        $lte: toDate,
      };
    }
    if (tenantId) {
      where.transaction = { tenantId };
    }

    const disputes = await this.disputeRepo.find({
      where,
      relations: tenantId ? ['transaction'] : [],
    });

    const resolved = disputes.filter(d => d.resolvedAt);
    const breached = disputes.filter(d => d.slaBreached);

    let avgResolutionTimeHours = 0;
    if (resolved.length > 0) {
      const totalHours = resolved.reduce((sum, d) => {
        return sum + (d.resolvedAt!.getTime() - d.createdAt.getTime()) / (1000 * 60 * 60);
      }, 0);
      avgResolutionTimeHours = Math.round(totalHours / resolved.length);
    }

    // Current at-risk disputes
    const now = new Date();
    const warningThreshold = new Date(now.getTime() + 4 * 60 * 60 * 1000);
    const activeStatuses = [
      DisputeStatus.OPEN,
      DisputeStatus.UNDER_INVESTIGATION,
      DisputeStatus.PENDING_EVIDENCE,
      DisputeStatus.PENDING_PROVIDER,
      DisputeStatus.PENDING_REVIEW,
    ];

    const atRisk = disputes.filter(
      d => activeStatuses.includes(d.status) &&
           !d.slaBreached &&
           d.slaDeadline <= warningThreshold
    );

    return {
      totalDisputes: disputes.length,
      withinSla: disputes.length - breached.length,
      breached: breached.length,
      slaComplianceRate: disputes.length > 0
        ? Math.round(((disputes.length - breached.length) / disputes.length) * 100)
        : 100,
      avgResolutionTimeHours,
      currentAtRisk: atRisk.length,
    };
  }
}
