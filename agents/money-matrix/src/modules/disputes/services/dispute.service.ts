import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between, Like } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { v4 as uuidv4 } from 'uuid';
import {
  Dispute,
  DisputeStatus,
  DisputeType,
  DisputePriority,
  DisputeOutcome,
} from '../entities/dispute.entity';
import { DisputeTimeline, TimelineEventType } from '../entities/dispute-timeline.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export interface CreateDisputeDto {
  transactionId: string;
  playerId: string;
  playerEmail?: string;
  playerName?: string;
  type: DisputeType;
  description: string;
  disputedAmount?: number;
  metadata?: Record<string, any>;
}

export interface DisputeFilterDto {
  status?: DisputeStatus | DisputeStatus[];
  type?: DisputeType;
  priority?: DisputePriority;
  playerId?: string;
  assignedTo?: string;
  fromDate?: Date;
  toDate?: Date;
  slaBreached?: boolean;
  limit?: number;
  offset?: number;
  page?: number;
}

// Valid status transitions
const VALID_TRANSITIONS: Record<DisputeStatus, DisputeStatus[]> = {
  [DisputeStatus.OPEN]: [
    DisputeStatus.UNDER_INVESTIGATION,
    DisputeStatus.PENDING_EVIDENCE,
    DisputeStatus.CANCELLED,
  ],
  [DisputeStatus.UNDER_INVESTIGATION]: [
    DisputeStatus.PENDING_EVIDENCE,
    DisputeStatus.PENDING_PROVIDER,
    DisputeStatus.PENDING_REVIEW,
    DisputeStatus.ESCALATED,
    DisputeStatus.RESOLVED_PLAYER_FAVOR,
    DisputeStatus.RESOLVED_PLATFORM_FAVOR,
    DisputeStatus.RESOLVED_PARTIAL,
  ],
  [DisputeStatus.PENDING_EVIDENCE]: [
    DisputeStatus.UNDER_INVESTIGATION,
    DisputeStatus.CANCELLED,
  ],
  [DisputeStatus.PENDING_PROVIDER]: [
    DisputeStatus.UNDER_INVESTIGATION,
    DisputeStatus.PENDING_REVIEW,
    DisputeStatus.ESCALATED,
  ],
  [DisputeStatus.PENDING_REVIEW]: [
    DisputeStatus.RESOLVED_PLAYER_FAVOR,
    DisputeStatus.RESOLVED_PLATFORM_FAVOR,
    DisputeStatus.RESOLVED_PARTIAL,
    DisputeStatus.ESCALATED,
  ],
  [DisputeStatus.ESCALATED]: [
    DisputeStatus.UNDER_INVESTIGATION,
    DisputeStatus.RESOLVED_PLAYER_FAVOR,
    DisputeStatus.RESOLVED_PLATFORM_FAVOR,
    DisputeStatus.RESOLVED_PARTIAL,
  ],
  [DisputeStatus.RESOLVED_PLAYER_FAVOR]: [DisputeStatus.CLOSED],
  [DisputeStatus.RESOLVED_PLATFORM_FAVOR]: [DisputeStatus.CLOSED],
  [DisputeStatus.RESOLVED_PARTIAL]: [DisputeStatus.CLOSED],
  [DisputeStatus.CLOSED]: [DisputeStatus.OPEN], // Can be reopened
  [DisputeStatus.CANCELLED]: [],
};

// SLA configurations by priority (in hours)
const SLA_HOURS: Record<DisputePriority, number> = {
  [DisputePriority.LOW]: 72,
  [DisputePriority.MEDIUM]: 48,
  [DisputePriority.HIGH]: 24,
  [DisputePriority.URGENT]: 4,
};

@Injectable()
export class DisputeService {
  private readonly logger = new Logger(DisputeService.name);

  constructor(
    @InjectRepository(Dispute)
    private readonly disputeRepo: Repository<Dispute>,
    @InjectRepository(DisputeTimeline)
    private readonly timelineRepo: Repository<DisputeTimeline>,
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Create a new dispute
   */
  async createDispute(dto: CreateDisputeDto, tenantId?: string): Promise<Dispute> {
    // Verify transaction exists (and belongs to tenant if tenantId provided)
    const txWhere: any = { id: dto.transactionId };
    if (tenantId) {
      txWhere.tenantId = tenantId;
    }
    const transaction = await this.transactionRepo.findOne({
      where: txWhere,
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction ${dto.transactionId} not found`);
    }

    // Check for existing open dispute on same transaction
    const existingDispute = await this.disputeRepo.findOne({
      where: {
        transactionId: dto.transactionId,
        status: In([
          DisputeStatus.OPEN,
          DisputeStatus.UNDER_INVESTIGATION,
          DisputeStatus.PENDING_EVIDENCE,
          DisputeStatus.PENDING_PROVIDER,
          DisputeStatus.PENDING_REVIEW,
          DisputeStatus.ESCALATED,
        ]),
      },
    });

    if (existingDispute) {
      throw new BadRequestException(
        `An active dispute (${existingDispute.disputeReference}) already exists for this transaction`,
      );
    }

    // Determine priority based on amount and type
    const priority = this.determinePriority(dto.type, dto.disputedAmount || Number(transaction.amount));

    const dispute = this.disputeRepo.create({
      disputeReference: `DSP-${uuidv4().substring(0, 8).toUpperCase()}`,
      transactionId: dto.transactionId,
      playerId: dto.playerId,
      playerEmail: dto.playerEmail,
      playerName: dto.playerName,
      type: dto.type,
      description: dto.description,
      disputedAmount: dto.disputedAmount || Number(transaction.amount),
      currency: transaction.currency,
      originalAmount: Number(transaction.amount),
      status: DisputeStatus.OPEN,
      priority,
      slaDeadline: new Date(Date.now() + SLA_HOURS[priority] * 60 * 60 * 1000),
      responseDeadline: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours initial response
      statusHistory: [
        {
          status: DisputeStatus.OPEN,
          changedAt: new Date(),
          changedBy: dto.playerId,
          reason: 'Dispute created',
        },
      ],
      metadata: dto.metadata,
    });

    const saved = await this.disputeRepo.save(dispute);

    // Create timeline entry
    await this.addTimelineEvent(saved.id, {
      eventType: TimelineEventType.DISPUTE_CREATED,
      title: 'Dispute Created',
      description: `Dispute ${saved.disputeReference} created for transaction ${dto.transactionId}`,
      actorId: dto.playerId,
      actorName: dto.playerName || dto.playerId,
      actorType: 'PLAYER',
      isVisibleToPlayer: true,
    });

    // Emit event
    this.eventEmitter.emit('dispute.created', {
      disputeId: saved.id,
      disputeReference: saved.disputeReference,
      transactionId: dto.transactionId,
      playerId: dto.playerId,
      type: dto.type,
      priority,
    });

    // Send notification
    await this.sendNotification(saved, 'DISPUTE_CREATED');

    this.logger.log(`Created dispute ${saved.disputeReference} for transaction ${dto.transactionId}`);

    return saved;
  }

  /**
   * Get dispute by ID
   */
  async getDispute(disputeId: string, tenantId?: string): Promise<Dispute> {
    const dispute = await this.disputeRepo.findOne({
      where: { id: disputeId },
      relations: ['transaction'],
    });

    if (!dispute) {
      throw new NotFoundException(`Dispute ${disputeId} not found`);
    }

    if (tenantId && dispute.transaction?.tenantId !== tenantId) {
      throw new NotFoundException(`Dispute ${disputeId} not found`);
    }

    return dispute;
  }

  /**
   * Get dispute by reference
   */
  async getDisputeByReference(reference: string, tenantId?: string): Promise<Dispute> {
    const dispute = await this.disputeRepo.findOne({
      where: { disputeReference: reference },
      relations: ['transaction'],
    });

    if (!dispute) {
      throw new NotFoundException(`Dispute ${reference} not found`);
    }

    if (tenantId && dispute.transaction?.tenantId !== tenantId) {
      throw new NotFoundException(`Dispute ${reference} not found`);
    }

    return dispute;
  }

  /**
   * Get disputes with filters
   */
  async getDisputes(filter: DisputeFilterDto, tenantId?: string): Promise<{ disputes: Dispute[]; total: number; page: number; limit: number }> {
    const where: any = {};

    if (filter.status) {
      where.status = Array.isArray(filter.status) ? In(filter.status) : filter.status;
    }
    if (filter.type) {
      where.type = filter.type;
    }
    if (filter.priority) {
      where.priority = filter.priority;
    }
    if (filter.playerId) {
      where.playerId = filter.playerId;
    }
    if (filter.assignedTo) {
      where.assignedTo = filter.assignedTo;
    }
    if (filter.slaBreached !== undefined) {
      where.slaBreached = filter.slaBreached;
    }
    if (filter.fromDate && filter.toDate) {
      where.createdAt = Between(filter.fromDate, filter.toDate);
    }
    if (tenantId) {
      where.transaction = { tenantId };
    }

    const limit = filter.limit || 50;
    // Support both page (0-indexed) and offset for backward compatibility
    const skip = filter.page !== undefined
      ? filter.page * limit
      : (filter.offset || 0);

    const [disputes, total] = await this.disputeRepo.findAndCount({
      where,
      relations: ['transaction'],
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });

    return { disputes, total, page: filter.page ?? Math.floor(skip / limit), limit };
  }

  /**
   * Update dispute status
   */
  async updateStatus(
    disputeId: string,
    newStatus: DisputeStatus,
    userId: string,
    reason?: string,
    tenantId?: string,
  ): Promise<Dispute> {
    const dispute = await this.getDispute(disputeId, tenantId);

    // Validate transition
    const validTransitions = VALID_TRANSITIONS[dispute.status];
    if (!validTransitions.includes(newStatus)) {
      throw new BadRequestException(
        `Invalid status transition from ${dispute.status} to ${newStatus}`,
      );
    }

    const oldStatus = dispute.status;
    dispute.status = newStatus;
    dispute.statusHistory.push({
      status: newStatus,
      changedAt: new Date(),
      changedBy: userId,
      reason,
    });

    // Handle specific status changes
    if (newStatus === DisputeStatus.UNDER_INVESTIGATION && !dispute.investigationStartedAt) {
      dispute.investigationStartedAt = new Date();
    }

    if (
      newStatus === DisputeStatus.RESOLVED_PLAYER_FAVOR ||
      newStatus === DisputeStatus.RESOLVED_PLATFORM_FAVOR ||
      newStatus === DisputeStatus.RESOLVED_PARTIAL
    ) {
      dispute.resolvedAt = new Date();
      dispute.resolvedBy = userId;
    }

    const saved = await this.disputeRepo.save(dispute);

    // Timeline event
    await this.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.STATUS_CHANGED,
      title: 'Status Changed',
      description: `Status changed from ${oldStatus} to ${newStatus}`,
      actorId: userId,
      actorType: 'STAFF',
      oldValue: { status: oldStatus },
      newValue: { status: newStatus },
      isVisibleToPlayer: true,
    });

    this.eventEmitter.emit('dispute.status_changed', {
      disputeId,
      oldStatus,
      newStatus,
      changedBy: userId,
    });

    return saved;
  }

  /**
   * Assign dispute to staff
   */
  async assignDispute(
    disputeId: string,
    assignedTo: string,
    assignedBy: string,
    tenantId?: string,
  ): Promise<Dispute> {
    const dispute = await this.getDispute(disputeId, tenantId);

    const previousAssignee = dispute.assignedTo;
    dispute.assignedTo = assignedTo;
    dispute.assignedAt = new Date();

    const saved = await this.disputeRepo.save(dispute);

    await this.addTimelineEvent(disputeId, {
      eventType: previousAssignee ? TimelineEventType.DISPUTE_REASSIGNED : TimelineEventType.DISPUTE_ASSIGNED,
      title: previousAssignee ? 'Dispute Reassigned' : 'Dispute Assigned',
      description: `Dispute assigned to ${assignedTo}`,
      actorId: assignedBy,
      actorType: 'STAFF',
      oldValue: { assignedTo: previousAssignee },
      newValue: { assignedTo },
      isVisibleToPlayer: false,
    });

    return saved;
  }

  /**
   * Escalate dispute
   */
  async escalateDispute(
    disputeId: string,
    escalatedTo: string,
    escalatedBy: string,
    reason: string,
    tenantId?: string,
  ): Promise<Dispute> {
    const dispute = await this.getDispute(disputeId, tenantId);

    dispute.status = DisputeStatus.ESCALATED;
    dispute.escalatedTo = escalatedTo;
    dispute.escalatedAt = new Date();
    dispute.escalationReason = reason;
    dispute.priority = DisputePriority.URGENT;
    dispute.statusHistory.push({
      status: DisputeStatus.ESCALATED,
      changedAt: new Date(),
      changedBy: escalatedBy,
      reason,
    });

    const saved = await this.disputeRepo.save(dispute);

    await this.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.ESCALATED,
      title: 'Dispute Escalated',
      description: `Escalated to ${escalatedTo}: ${reason}`,
      actorId: escalatedBy,
      actorType: 'STAFF',
      isVisibleToPlayer: false,
    });

    await this.sendNotification(saved, 'DISPUTE_ESCALATED');

    return saved;
  }

  /**
   * Resolve dispute
   */
  async resolveDispute(
    disputeId: string,
    resolvedBy: string,
    outcome: DisputeOutcome,
    resolutionNotes: string,
    refundAmount?: number,
    tenantId?: string,
  ): Promise<Dispute> {
    const dispute = await this.getDispute(disputeId, tenantId);

    // Determine resolution status based on outcome
    let newStatus: DisputeStatus;
    switch (outcome) {
      case DisputeOutcome.REFUND_FULL:
      case DisputeOutcome.CHARGEBACK_ACCEPTED:
        newStatus = DisputeStatus.RESOLVED_PLAYER_FAVOR;
        break;
      case DisputeOutcome.NO_ACTION:
      case DisputeOutcome.CHARGEBACK_DISPUTED:
        newStatus = DisputeStatus.RESOLVED_PLATFORM_FAVOR;
        break;
      default:
        newStatus = DisputeStatus.RESOLVED_PARTIAL;
    }

    dispute.status = newStatus;
    dispute.outcome = outcome;
    dispute.resolvedAt = new Date();
    dispute.resolvedBy = resolvedBy;
    dispute.resolutionNotes = resolutionNotes;
    if (refundAmount !== undefined) {
      dispute.refundAmount = refundAmount;
    }
    dispute.statusHistory.push({
      status: newStatus,
      changedAt: new Date(),
      changedBy: resolvedBy,
      reason: resolutionNotes,
    });

    const saved = await this.disputeRepo.save(dispute);

    await this.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.RESOLVED,
      title: 'Dispute Resolved',
      description: `Resolved with outcome: ${outcome}`,
      actorId: resolvedBy,
      actorType: 'STAFF',
      newValue: { outcome, refundAmount },
      isVisibleToPlayer: true,
    });

    this.eventEmitter.emit('dispute.resolved', {
      disputeId,
      outcome,
      refundAmount,
      resolvedBy,
    });

    // Trigger refund if applicable
    if (refundAmount && refundAmount > 0) {
      await this.initiateRefund(dispute, refundAmount);
    }

    await this.sendNotification(saved, 'DISPUTE_RESOLVED');

    return saved;
  }

  /**
   * Close dispute
   */
  async closeDispute(disputeId: string, closedBy: string, tenantId?: string): Promise<Dispute> {
    const dispute = await this.getDispute(disputeId, tenantId);

    if (
      dispute.status !== DisputeStatus.RESOLVED_PLAYER_FAVOR &&
      dispute.status !== DisputeStatus.RESOLVED_PLATFORM_FAVOR &&
      dispute.status !== DisputeStatus.RESOLVED_PARTIAL
    ) {
      throw new BadRequestException('Dispute must be resolved before closing');
    }

    dispute.status = DisputeStatus.CLOSED;
    dispute.statusHistory.push({
      status: DisputeStatus.CLOSED,
      changedAt: new Date(),
      changedBy: closedBy,
    });

    const saved = await this.disputeRepo.save(dispute);

    await this.addTimelineEvent(disputeId, {
      eventType: TimelineEventType.CLOSED,
      title: 'Dispute Closed',
      description: 'Dispute has been closed',
      actorId: closedBy,
      actorType: 'STAFF',
      isVisibleToPlayer: true,
    });

    return saved;
  }

  /**
   * Get dispute timeline
   */
  async getTimeline(disputeId: string, playerView = false, tenantId?: string): Promise<DisputeTimeline[]> {
    // Verify the dispute belongs to the tenant
    if (tenantId) {
      await this.getDispute(disputeId, tenantId);
    }

    const where: any = { disputeId };
    if (playerView) {
      where.isVisibleToPlayer = true;
    }

    return this.timelineRepo.find({
      where,
      order: { createdAt: 'ASC' },
    });
  }

  /**
   * Add timeline event
   */
  async addTimelineEvent(
    disputeId: string,
    data: {
      eventType: TimelineEventType;
      title: string;
      description?: string;
      actorId?: string;
      actorName?: string;
      actorType: 'PLAYER' | 'STAFF' | 'SYSTEM' | 'PROVIDER';
      oldValue?: any;
      newValue?: any;
      isVisibleToPlayer?: boolean;
      metadata?: Record<string, any>;
    },
  ): Promise<DisputeTimeline> {
    const event = this.timelineRepo.create({
      disputeId,
      ...data,
      isVisibleToPlayer: data.isVisibleToPlayer ?? false,
    });

    return this.timelineRepo.save(event);
  }

  /**
   * Get dashboard statistics
   */
  async getStatistics(tenantId?: string): Promise<{
    total: number;
    byStatus: Record<DisputeStatus, number>;
    byPriority: Record<DisputePriority, number>;
    byType: Record<DisputeType, number>;
    slaBreached: number;
    avgResolutionTimeHours: number;
    openDisputes: number;
  }> {
    const where: any = {};
    if (tenantId) {
      where.transaction = { tenantId };
    }
    const disputes = await this.disputeRepo.find({
      where,
      relations: tenantId ? ['transaction'] : [],
    });

    const byStatus = Object.values(DisputeStatus).reduce((acc, status) => {
      acc[status] = disputes.filter(d => d.status === status).length;
      return acc;
    }, {} as Record<DisputeStatus, number>);

    const byPriority = Object.values(DisputePriority).reduce((acc, priority) => {
      acc[priority] = disputes.filter(d => d.priority === priority).length;
      return acc;
    }, {} as Record<DisputePriority, number>);

    const byType = Object.values(DisputeType).reduce((acc, type) => {
      acc[type] = disputes.filter(d => d.type === type).length;
      return acc;
    }, {} as Record<DisputeType, number>);

    const openStatuses = [
      DisputeStatus.OPEN,
      DisputeStatus.UNDER_INVESTIGATION,
      DisputeStatus.PENDING_EVIDENCE,
      DisputeStatus.PENDING_PROVIDER,
      DisputeStatus.PENDING_REVIEW,
      DisputeStatus.ESCALATED,
    ];

    const resolved = disputes.filter(d => d.resolvedAt);
    let avgResolutionTimeHours = 0;
    if (resolved.length > 0) {
      const totalHours = resolved.reduce((sum, d) => {
        return sum + (d.resolvedAt!.getTime() - d.createdAt.getTime()) / (1000 * 60 * 60);
      }, 0);
      avgResolutionTimeHours = Math.round(totalHours / resolved.length);
    }

    return {
      total: disputes.length,
      byStatus,
      byPriority,
      byType,
      slaBreached: disputes.filter(d => d.slaBreached).length,
      avgResolutionTimeHours,
      openDisputes: disputes.filter(d => openStatuses.includes(d.status)).length,
    };
  }

  /**
   * Determine priority based on type and amount
   */
  private determinePriority(type: DisputeType, amount: number): DisputePriority {
    // Fraud and unauthorized transactions are high priority
    if (type === DisputeType.FRAUD || type === DisputeType.UNAUTHORIZED_TRANSACTION) {
      return amount >= 1000 ? DisputePriority.URGENT : DisputePriority.HIGH;
    }

    // Amount-based priority
    if (amount >= 5000) return DisputePriority.URGENT;
    if (amount >= 1000) return DisputePriority.HIGH;
    if (amount >= 100) return DisputePriority.MEDIUM;
    return DisputePriority.LOW;
  }

  /**
   * Initiate refund for resolved dispute
   */
  private async initiateRefund(dispute: Dispute, amount: number): Promise<void> {
    await this.addTimelineEvent(dispute.id, {
      eventType: TimelineEventType.REFUND_INITIATED,
      title: 'Refund Initiated',
      description: `Refund of ${amount} ${dispute.currency} initiated`,
      actorType: 'SYSTEM',
      isVisibleToPlayer: true,
    });

    // Emit event for refund processing
    this.eventEmitter.emit('dispute.refund.requested', {
      disputeId: dispute.id,
      transactionId: dispute.transactionId,
      playerId: dispute.playerId,
      amount,
      currency: dispute.currency,
    });
  }

  /**
   * Send notification
   */
  private async sendNotification(dispute: Dispute, notificationType: string): Promise<void> {
    try {
      await this.kafkaProducer.emit('notifications.dispute', dispute.id, {
        type: notificationType,
        disputeId: dispute.id,
        disputeReference: dispute.disputeReference,
        playerId: dispute.playerId,
        playerEmail: dispute.playerEmail,
        status: dispute.status,
        outcome: dispute.outcome,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      this.logger.error(`Failed to send notification: ${error.message}`);
    }
  }
}
