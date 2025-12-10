import {
  Entity,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

export enum DisputeStatus {
  OPEN = 'OPEN',
  UNDER_INVESTIGATION = 'UNDER_INVESTIGATION',
  PENDING_EVIDENCE = 'PENDING_EVIDENCE',
  PENDING_PROVIDER = 'PENDING_PROVIDER',
  PENDING_REVIEW = 'PENDING_REVIEW',
  ESCALATED = 'ESCALATED',
  RESOLVED_PLAYER_FAVOR = 'RESOLVED_PLAYER_FAVOR',
  RESOLVED_PLATFORM_FAVOR = 'RESOLVED_PLATFORM_FAVOR',
  RESOLVED_PARTIAL = 'RESOLVED_PARTIAL',
  CLOSED = 'CLOSED',
  CANCELLED = 'CANCELLED',
}

export enum DisputeType {
  UNAUTHORIZED_TRANSACTION = 'UNAUTHORIZED_TRANSACTION',
  DUPLICATE_CHARGE = 'DUPLICATE_CHARGE',
  INCORRECT_AMOUNT = 'INCORRECT_AMOUNT',
  SERVICE_NOT_RECEIVED = 'SERVICE_NOT_RECEIVED',
  PROCESSING_ERROR = 'PROCESSING_ERROR',
  REFUND_NOT_RECEIVED = 'REFUND_NOT_RECEIVED',
  FRAUD = 'FRAUD',
  OTHER = 'OTHER',
}

export enum DisputePriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum DisputeOutcome {
  REFUND_FULL = 'REFUND_FULL',
  REFUND_PARTIAL = 'REFUND_PARTIAL',
  CREDIT_ISSUED = 'CREDIT_ISSUED',
  NO_ACTION = 'NO_ACTION',
  CHARGEBACK_ACCEPTED = 'CHARGEBACK_ACCEPTED',
  CHARGEBACK_DISPUTED = 'CHARGEBACK_DISPUTED',
}

@Entity('disputes')
@Index(['playerId', 'status'])
@Index(['status', 'priority'])
@Index(['assignedTo', 'status'])
@Index(['createdAt'])
export class Dispute extends BaseEntity {
  @Column({ name: 'dispute_reference', unique: true })
  disputeReference: string;

  @Column({ name: 'transaction_id' })
  transactionId: string;

  @ManyToOne(() => Transaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction: Transaction;

  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'player_email', nullable: true })
  playerEmail: string;

  @Column({ name: 'player_name', nullable: true })
  playerName: string;

  @Column({
    type: 'enum',
    enum: DisputeType,
    default: DisputeType.OTHER,
  })
  type: DisputeType;

  @Column({
    type: 'enum',
    enum: DisputeStatus,
    default: DisputeStatus.OPEN,
  })
  status: DisputeStatus;

  @Column({
    type: 'enum',
    enum: DisputePriority,
    default: DisputePriority.MEDIUM,
  })
  priority: DisputePriority;

  @Column({ type: 'text' })
  description: string;

  @Column({ name: 'disputed_amount', type: 'decimal', precision: 18, scale: 2 })
  disputedAmount: number;

  @Column({ length: 3 })
  currency: string;

  @Column({ name: 'original_amount', type: 'decimal', precision: 18, scale: 2 })
  originalAmount: number;

  @Column({ name: 'refund_amount', type: 'decimal', precision: 18, scale: 2, nullable: true })
  refundAmount: number;

  @Column({ name: 'assigned_to', nullable: true })
  assignedTo: string;

  @Column({ name: 'assigned_at', type: 'timestamp', nullable: true })
  assignedAt: Date;

  @Column({ name: 'escalated_to', nullable: true })
  escalatedTo: string;

  @Column({ name: 'escalated_at', type: 'timestamp', nullable: true })
  escalatedAt: Date;

  @Column({ name: 'escalation_reason', type: 'text', nullable: true })
  escalationReason: string;

  @Column({ name: 'investigation_started_at', type: 'timestamp', nullable: true })
  investigationStartedAt: Date;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy: string;

  @Column({
    type: 'enum',
    enum: DisputeOutcome,
    nullable: true,
  })
  outcome: DisputeOutcome;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ name: 'provider_dispute_id', nullable: true })
  providerDisputeId: string;

  @Column({ name: 'provider_status', nullable: true })
  providerStatus: string;

  @Column({ name: 'provider_response', type: 'jsonb', nullable: true })
  providerResponse: Record<string, any>;

  @Column({ name: 'sla_deadline', type: 'timestamp', nullable: true })
  slaDeadline: Date;

  @Column({ name: 'sla_breached', default: false })
  slaBreached: boolean;

  @Column({ name: 'response_deadline', type: 'timestamp', nullable: true })
  responseDeadline: Date;

  @Column({ name: 'evidence_count', default: 0 })
  evidenceCount: number;

  @Column({ name: 'internal_notes', type: 'text', nullable: true })
  internalNotes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'status_history', type: 'jsonb', default: [] })
  statusHistory: Array<{
    status: DisputeStatus;
    changedAt: Date;
    changedBy: string;
    reason?: string;
  }>;

  @Column({ name: 'tags', type: 'simple-array', nullable: true })
  tags: string[];
}
