import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { ReconciliationBatch } from './reconciliation-batch.entity';
import { ReconciliationRecord } from './reconciliation-record.entity';

export enum DiscrepancyType {
  MISSING_INTERNAL = 'missing_internal',
  MISSING_EXTERNAL = 'missing_external',
  AMOUNT_MISMATCH = 'amount_mismatch',
  STATUS_MISMATCH = 'status_mismatch',
  DATE_MISMATCH = 'date_mismatch',
  DUPLICATE_INTERNAL = 'duplicate_internal',
  DUPLICATE_EXTERNAL = 'duplicate_external',
  CURRENCY_MISMATCH = 'currency_mismatch',
  TYPE_MISMATCH = 'type_mismatch',
}

export enum DiscrepancyStatus {
  OPEN = 'open',
  UNDER_INVESTIGATION = 'under_investigation',
  PENDING_PROVIDER = 'pending_provider',
  PENDING_INTERNAL = 'pending_internal',
  RESOLVED = 'resolved',
  WRITTEN_OFF = 'written_off',
  ESCALATED = 'escalated',
}

export enum DiscrepancySeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ResolutionType {
  PROVIDER_ADJUSTMENT = 'provider_adjustment',
  INTERNAL_ADJUSTMENT = 'internal_adjustment',
  MANUAL_MATCH = 'manual_match',
  WRITE_OFF = 'write_off',
  REFUND_ISSUED = 'refund_issued',
  DUPLICATE_REMOVED = 'duplicate_removed',
  DATA_CORRECTION = 'data_correction',
  NO_ACTION_REQUIRED = 'no_action_required',
}

@Entity('reconciliation_discrepancies')
@Index(['batchId', 'status'])
@Index(['type', 'status'])
@Index(['severity', 'status'])
@Index(['assignedTo', 'status'])
export class Discrepancy extends BaseEntity {
  @Column({ name: 'batch_id' })
  @Index()
  batchId: string;

  @ManyToOne(() => ReconciliationBatch)
  @JoinColumn({ name: 'batch_id' })
  batch: ReconciliationBatch;

  @Column({ name: 'record_id', nullable: true })
  recordId: string;

  @ManyToOne(() => ReconciliationRecord, { nullable: true })
  @JoinColumn({ name: 'record_id' })
  record: ReconciliationRecord;

  @Column({ name: 'discrepancy_reference', unique: true })
  discrepancyReference: string;

  @Column({
    type: 'enum',
    enum: DiscrepancyType,
  })
  type: DiscrepancyType;

  @Column({
    type: 'enum',
    enum: DiscrepancyStatus,
    default: DiscrepancyStatus.OPEN,
  })
  status: DiscrepancyStatus;

  @Column({
    type: 'enum',
    enum: DiscrepancySeverity,
    default: DiscrepancySeverity.MEDIUM,
  })
  severity: DiscrepancySeverity;

  @Column({ name: 'provider_id' })
  providerId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ type: 'text' })
  description: string;

  // Transaction details
  @Column({ name: 'transaction_id', nullable: true })
  transactionId: string;

  @Column({ name: 'external_reference', nullable: true })
  externalReference: string;

  @Column({ name: 'internal_amount', type: 'decimal', precision: 18, scale: 8, nullable: true })
  internalAmount: string;

  @Column({ name: 'external_amount', type: 'decimal', precision: 18, scale: 8, nullable: true })
  externalAmount: string;

  @Column({ name: 'amount_difference', type: 'decimal', precision: 18, scale: 8, nullable: true })
  amountDifference: string;

  @Column()
  currency: string;

  @Column({ name: 'transaction_date', nullable: true })
  transactionDate: Date;

  // Assignment and tracking
  @Column({ name: 'assigned_to', nullable: true })
  @Index()
  assignedTo: string;

  @Column({ name: 'assigned_at', nullable: true })
  assignedAt: Date;

  @Column({ name: 'due_date', nullable: true })
  dueDate: Date;

  @Column({ name: 'escalated_at', nullable: true })
  escalatedAt: Date;

  @Column({ name: 'escalated_to', nullable: true })
  escalatedTo: string;

  // Resolution
  @Column({
    name: 'resolution_type',
    type: 'enum',
    enum: ResolutionType,
    nullable: true,
  })
  resolutionType: ResolutionType;

  @Column({ name: 'resolved_by', nullable: true })
  resolvedBy: string;

  @Column({ name: 'resolved_at', nullable: true })
  resolvedAt: Date;

  @Column({ name: 'resolution_notes', type: 'text', nullable: true })
  resolutionNotes: string;

  @Column({ name: 'resolution_amount', type: 'decimal', precision: 18, scale: 8, nullable: true })
  resolutionAmount: string;

  // Evidence and attachments
  @Column({ type: 'jsonb', nullable: true })
  evidence: Array<{
    type: string;
    url: string;
    description: string;
    uploadedBy: string;
    uploadedAt: Date;
  }>;

  // Comments and history
  @Column({ type: 'jsonb', nullable: true })
  comments: Array<{
    userId: string;
    userName: string;
    comment: string;
    timestamp: Date;
    isInternal: boolean;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: Array<{
    action: string;
    performedBy: string;
    performedAt: Date;
    previousStatus: string;
    newStatus: string;
    details: Record<string, any>;
  }>;

  // Aging
  @Column({ name: 'age_days', type: 'int', default: 0 })
  ageDays: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
