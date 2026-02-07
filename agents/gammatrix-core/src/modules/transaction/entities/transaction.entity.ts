import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Wallet } from '../../wallet/entities/wallet.entity';

export enum TransactionType {
  DEPOSIT = 'DEPOSIT',
  WITHDRAWAL = 'WITHDRAWAL',
  BET = 'BET',
  WIN = 'WIN',
  BONUS_AWARD = 'BONUS_AWARD',
  BONUS_CANCEL = 'BONUS_CANCEL',
  BONUS_CONVERT = 'BONUS_CONVERT',
  REFUND = 'REFUND',
  ADJUSTMENT = 'ADJUSTMENT',
  FEE = 'FEE',
  TRANSFER = 'TRANSFER',
  RESERVE = 'RESERVE',
  RELEASE = 'RELEASE',
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
  REVERSED = 'REVERSED',
}

@Entity('transactions')
@Index(['walletId', 'createdAt'])
@Index(['externalId'], { unique: true, where: 'external_id IS NOT NULL' })
@Index(['referenceId'])
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'wallet_id' })
  walletId: string;

  @Column({ type: 'varchar', name: 'external_id', nullable: true })
  externalId: string;

  @Column({ type: 'varchar', name: 'reference_id', nullable: true })
  referenceId: string;

  @Column({ type: 'enum', enum: TransactionType })
  type: TransactionType;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  amount: number;

  @Column({ length: 3 })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'balance_before' })
  balanceBefore: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'balance_after' })
  balanceAfter: number;

  @Column({ type: 'enum', enum: TransactionStatus, default: TransactionStatus.PENDING })
  status: TransactionStatus;

  @Column({ type: 'varchar', nullable: true })
  description: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'varchar', name: 'payment_method', nullable: true })
  paymentMethod: string;

  @Column({ type: 'varchar', name: 'payment_provider', nullable: true })
  paymentProvider: string;

  @Column({ type: 'varchar', name: 'provider_transaction_id', nullable: true })
  providerTransactionId: string;

  @Column({ type: 'varchar', nullable: true, name: 'error_code' })
  errorCode: string;

  @Column({ type: 'varchar', nullable: true, name: 'error_message' })
  errorMessage: string;

  @Column({ type: 'timestamp', nullable: true, name: 'processed_at' })
  processedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @ManyToOne(() => Wallet, wallet => wallet.transactions)
  @JoinColumn({ name: 'wallet_id' })
  wallet: Wallet;
}
