import { Entity, Column, ManyToOne, JoinColumn, Index, VersionColumn } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';

export enum TransactionType {
  DEPOSIT = 'deposit',
  WITHDRAWAL = 'withdrawal',
  P2P_TRANSFER = 'p2p_transfer',
  REFUND = 'refund',
  CHARGEBACK = 'chargeback'
}

export enum TransactionStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  AUTHORIZED = 'authorized',
  CAPTURED = 'captured',
  SUCCESS = 'success',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
  REFUNDED = 'refunded'
}

export enum Currency {
  USD = 'USD',
  EUR = 'EUR',
  GBP = 'GBP',
  BTC = 'BTC',
  ETH = 'ETH',
  USDT = 'USDT',
  BDT = 'BDT'
}

@Entity('transactions')
@Index(['userId', 'createdAt'])
@Index(['status', 'createdAt'])
@Index(['externalTransactionId'])
export class Transaction extends BaseEntity {
  @Column({ name: 'user_id' })
  @Index()
  userId: string;

  @Column({ name: 'provider_id', nullable: true })
  providerId: string;

  @ManyToOne(() => PaymentProvider)
  @JoinColumn({ name: 'provider_id' })
  provider: PaymentProvider;

  @Column({
    type: 'enum',
    enum: TransactionType
  })
  type: TransactionType;

  @Column({
    type: 'enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING
  })
  status: TransactionStatus;

  @Column({ type: 'decimal', precision: 18, scale: 8 })
  amount: string;

  @Column({
    type: 'enum',
    enum: Currency,
    default: Currency.USD
  })
  currency: Currency;

  @Column({ type: 'decimal', precision: 18, scale: 8, default: 0 })
  fee: string;

  @Column({ name: 'net_amount', type: 'decimal', precision: 18, scale: 8 })
  netAmount: string;

  @Column({ name: 'payment_method' })
  paymentMethod: string;

  @Column({ name: 'payment_details', type: 'jsonb', nullable: true })
  paymentDetails: Record<string, any>;

  @Column({ name: 'external_transaction_id', nullable: true })
  externalTransactionId: string;

  @Column({ name: 'parent_transaction_id', nullable: true })
  parentTransactionId: string;

  @Column({ name: 'idempotency_key', nullable: true })
  @Index({ unique: true, where: '"idempotency_key" IS NOT NULL' })
  idempotencyKey: string;

  @Column({ name: 'tenant_id', nullable: true })
  @Index()
  tenantId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'user_ip', nullable: true })
  userIp: string;

  @Column({ name: 'user_agent', nullable: true })
  userAgent: string;

  @Column({ name: 'device_fingerprint', nullable: true })
  deviceFingerprint: string;

  @Column({ name: 'fraud_score', type: 'int', nullable: true })
  fraudScore: number;

  @Column({ name: 'is_flagged', default: false })
  isFlagged: boolean;

  @Column({ name: 'flagged_reason', nullable: true })
  flaggedReason: string;

  @Column({ name: 'processed_at', nullable: true })
  processedAt: Date;

  @Column({ name: 'completed_at', nullable: true })
  completedAt: Date;

  @Column({ name: 'error_code', nullable: true })
  errorCode: string;

  @Column({ name: 'error_message', nullable: true })
  errorMessage: string;

  @Column({ name: 'reconciled', default: false })
  reconciled: boolean;

  @Column({ name: 'reconciled_at', nullable: true })
  reconciledAt: Date;

  @VersionColumn()
  version: number;
}
