import { Entity, Column, ManyToOne, OneToMany, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';

export enum BatchStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  COMPLETED = 'completed',
  FAILED = 'failed',
  PARTIALLY_MATCHED = 'partially_matched',
}

export enum BatchType {
  DAILY = 'daily',
  WEEKLY = 'weekly',
  MONTHLY = 'monthly',
  MANUAL = 'manual',
  REAL_TIME = 'real_time',
}

export enum FileFormat {
  CSV = 'csv',
  JSON = 'json',
  XML = 'xml',
  EXCEL = 'excel',
  CUSTOM = 'custom',
}

@Entity('reconciliation_batches')
@Index(['providerId', 'periodStart', 'periodEnd'])
@Index(['status', 'createdAt'])
export class ReconciliationBatch extends BaseEntity {
  @Column({ name: 'provider_id' })
  @Index()
  providerId: string;

  @ManyToOne(() => PaymentProvider)
  @JoinColumn({ name: 'provider_id' })
  provider: PaymentProvider;

  @Column({ name: 'batch_reference', unique: true })
  batchReference: string;

  @Column({
    type: 'enum',
    enum: BatchStatus,
    default: BatchStatus.PENDING,
  })
  status: BatchStatus;

  @Column({
    type: 'enum',
    enum: BatchType,
    default: BatchType.DAILY,
  })
  type: BatchType;

  @Column({ name: 'period_start', type: 'timestamp' })
  periodStart: Date;

  @Column({ name: 'period_end', type: 'timestamp' })
  periodEnd: Date;

  @Column({
    name: 'file_format',
    type: 'enum',
    enum: FileFormat,
    nullable: true,
  })
  fileFormat: FileFormat;

  @Column({ name: 'source_file_url', nullable: true })
  sourceFileUrl: string;

  @Column({ name: 'source_file_hash', nullable: true })
  sourceFileHash: string;

  @Column({ name: 'tenant_id', nullable: true })
  @Index()
  tenantId: string;

  // Statistics
  @Column({ name: 'total_internal_records', type: 'int', default: 0 })
  totalInternalRecords: number;

  @Column({ name: 'total_external_records', type: 'int', default: 0 })
  totalExternalRecords: number;

  @Column({ name: 'matched_records', type: 'int', default: 0 })
  matchedRecords: number;

  @Column({ name: 'unmatched_internal', type: 'int', default: 0 })
  unmatchedInternal: number;

  @Column({ name: 'unmatched_external', type: 'int', default: 0 })
  unmatchedExternal: number;

  @Column({ name: 'discrepancy_count', type: 'int', default: 0 })
  discrepancyCount: number;

  // Amounts
  @Column({ name: 'internal_total_amount', type: 'decimal', precision: 18, scale: 8, default: 0 })
  internalTotalAmount: string;

  @Column({ name: 'external_total_amount', type: 'decimal', precision: 18, scale: 8, default: 0 })
  externalTotalAmount: string;

  @Column({ name: 'amount_difference', type: 'decimal', precision: 18, scale: 8, default: 0 })
  amountDifference: string;

  @Column()
  currency: string;

  // Match rate
  @Column({ name: 'match_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  matchRate: string;

  // Processing details
  @Column({ name: 'started_at', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', nullable: true })
  completedAt: Date;

  @Column({ name: 'processing_duration_ms', type: 'int', nullable: true })
  processingDurationMs: number;

  @Column({ name: 'error_message', type: 'text', nullable: true })
  errorMessage: string;

  @Column({ name: 'initiated_by', nullable: true })
  initiatedBy: string;

  @Column({ type: 'jsonb', nullable: true })
  parserConfig: {
    delimiter?: string;
    dateFormat?: string;
    amountColumn?: string;
    referenceColumn?: string;
    statusColumn?: string;
    headerRow?: number;
    mapping?: Record<string, string>;
  };

  @Column({ type: 'jsonb', nullable: true })
  summary: {
    byStatus: Record<string, number>;
    byDiscrepancyType: Record<string, number>;
    topDiscrepancies: Array<{
      transactionId: string;
      type: string;
      amount: string;
    }>;
  };

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
