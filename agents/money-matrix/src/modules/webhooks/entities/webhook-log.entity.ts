import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';

export enum WebhookStatus {
  RECEIVED = 'received',
  VERIFIED = 'verified',
  PROCESSING = 'processing',
  PROCESSED = 'processed',
  FAILED = 'failed',
  DUPLICATE = 'duplicate',
}

@Entity('webhook_logs')
@Index(['providerCode', 'receivedAt'])
@Index(['externalEventId'])
export class WebhookLog extends BaseEntity {
  @Column({ name: 'provider_code' })
  providerCode: string;

  @Column({ name: 'event_type' })
  eventType: string;

  @Column({ name: 'external_event_id', nullable: true })
  @Index()
  externalEventId: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, any>;

  @Column({ nullable: true })
  signature: string;

  @Column({
    type: 'enum',
    enum: WebhookStatus,
    default: WebhookStatus.RECEIVED,
  })
  status: WebhookStatus;

  @Column({ name: 'verified', default: false })
  verified: boolean;

  @Column({ name: 'processing_error', nullable: true })
  processingError: string;

  @Column({ name: 'related_transaction_id', nullable: true })
  relatedTransactionId: string;

  @ManyToOne(() => Transaction, { nullable: true })
  @JoinColumn({ name: 'related_transaction_id' })
  relatedTransaction: Transaction;

  @Column({ name: 'received_at', type: 'timestamp', default: () => 'NOW()' })
  receivedAt: Date;

  @Column({ name: 'processed_at', type: 'timestamp', nullable: true })
  processedAt: Date;

  @Column({ name: 'ip_address', nullable: true })
  ipAddress: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
