import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { ReconciliationBatch } from './reconciliation-batch.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

export enum RecordMatchStatus {
  PENDING = 'pending',
  MATCHED = 'matched',
  PARTIAL_MATCH = 'partial_match',
  UNMATCHED = 'unmatched',
  DISCREPANCY = 'discrepancy',
  MANUALLY_MATCHED = 'manually_matched',
  WRITTEN_OFF = 'written_off',
}

export enum RecordSource {
  INTERNAL = 'internal',
  EXTERNAL = 'external',
}

@Entity('reconciliation_records')
@Index(['batchId', 'matchStatus'])
@Index(['transactionId'])
@Index(['externalReference'])
export class ReconciliationRecord extends BaseEntity {
  @Column({ name: 'batch_id' })
  @Index()
  batchId: string;

  @ManyToOne(() => ReconciliationBatch)
  @JoinColumn({ name: 'batch_id' })
  batch: ReconciliationBatch;

  @Column({ name: 'transaction_id', nullable: true })
  transactionId: string;

  @ManyToOne(() => Transaction, { nullable: true })
  @JoinColumn({ name: 'transaction_id' })
  transaction: Transaction;

  @Column({
    type: 'enum',
    enum: RecordSource,
  })
  source: RecordSource;

  @Column({
    name: 'match_status',
    type: 'enum',
    enum: RecordMatchStatus,
    default: RecordMatchStatus.PENDING,
  })
  matchStatus: RecordMatchStatus;

  @Column({ name: 'matched_record_id', nullable: true })
  matchedRecordId: string;

  // Internal record data
  @Column({ name: 'internal_reference', nullable: true })
  internalReference: string;

  @Column({ name: 'internal_amount', type: 'decimal', precision: 18, scale: 8, nullable: true })
  internalAmount: string;

  @Column({ name: 'internal_currency', nullable: true })
  internalCurrency: string;

  @Column({ name: 'internal_status', nullable: true })
  internalStatus: string;

  @Column({ name: 'internal_date', nullable: true })
  internalDate: Date;

  @Column({ name: 'internal_type', nullable: true })
  internalType: string;

  // External record data
  @Column({ name: 'external_reference', nullable: true })
  @Index()
  externalReference: string;

  @Column({ name: 'external_amount', type: 'decimal', precision: 18, scale: 8, nullable: true })
  externalAmount: string;

  @Column({ name: 'external_currency', nullable: true })
  externalCurrency: string;

  @Column({ name: 'external_status', nullable: true })
  externalStatus: string;

  @Column({ name: 'external_date', nullable: true })
  externalDate: Date;

  @Column({ name: 'external_type', nullable: true })
  externalType: string;

  // Match details
  @Column({ name: 'match_confidence', type: 'decimal', precision: 5, scale: 2, nullable: true })
  matchConfidence: string;

  @Column({ name: 'match_method', nullable: true })
  matchMethod: string;

  @Column({ name: 'matched_at', nullable: true })
  matchedAt: Date;

  @Column({ name: 'matched_by', nullable: true })
  matchedBy: string;

  // Discrepancy details
  @Column({ name: 'amount_difference', type: 'decimal', precision: 18, scale: 8, nullable: true })
  amountDifference: string;

  @Column({ name: 'date_difference_hours', type: 'int', nullable: true })
  dateDifferenceHours: number;

  @Column({ name: 'status_mismatch', default: false })
  statusMismatch: boolean;

  @Column({ type: 'jsonb', nullable: true })
  discrepancyDetails: {
    type: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    description: string;
    suggestedAction: string;
  };

  // Raw data
  @Column({ name: 'raw_internal_data', type: 'jsonb', nullable: true })
  rawInternalData: Record<string, any>;

  @Column({ name: 'raw_external_data', type: 'jsonb', nullable: true })
  rawExternalData: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
