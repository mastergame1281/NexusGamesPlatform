import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum ReconciliationStatus {
  PENDING = 'pending',
  MATCHED = 'matched',
  UNMATCHED = 'unmatched',
  DISPUTED = 'disputed',
  RESOLVED = 'resolved'
}

@Entity('reconciliations')
@Index(['providerId', 'reconciliationDate'])
@Index(['status'])
export class Reconciliation extends BaseEntity {
  @Column({ name: 'provider_id' })
  providerId: string;

  @Column({ name: 'reconciliation_date', type: 'date' })
  reconciliationDate: Date;

  @Column({
    type: 'enum',
    enum: ReconciliationStatus,
    default: ReconciliationStatus.PENDING
  })
  status: ReconciliationStatus;

  @Column({ name: 'total_transactions', type: 'int' })
  totalTransactions: number;

  @Column({ name: 'matched_transactions', type: 'int', default: 0 })
  matchedTransactions: number;

  @Column({ name: 'unmatched_transactions', type: 'int', default: 0 })
  unmatchedTransactions: number;

  @Column({ name: 'our_total_amount', type: 'decimal', precision: 18, scale: 8 })
  ourTotalAmount: string;

  @Column({ name: 'provider_total_amount', type: 'decimal', precision: 18, scale: 8 })
  providerTotalAmount: string;

  @Column({ name: 'difference_amount', type: 'decimal', precision: 18, scale: 8 })
  differenceAmount: string;

  @Column({ name: 'provider_statement_url', nullable: true })
  providerStatementUrl: string;

  @Column({ type: 'jsonb', nullable: true })
  unmatchedOurTransactions: string[];

  @Column({ type: 'jsonb', nullable: true })
  unmatchedProviderTransactions: any[];

  @Column({ name: 'reconciled_by', nullable: true })
  reconciledBy: string;

  @Column({ name: 'reconciled_at', nullable: true })
  reconciledAt: Date;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
