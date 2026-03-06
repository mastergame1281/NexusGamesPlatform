import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum MobCashWithdrawalStatus {
  PENDING_REGISTRATION = 'pending_registration',
  REGISTERED = 'registered',
  AGENT_CLAIMED = 'agent_claimed',
  CASH_DISPENSED = 'cash_dispensed',
  COMPLETED = 'completed',
  EXPIRED = 'expired',
  FAILED = 'failed',
}

@Entity('mobcash_withdrawals')
@Index(['withdrawalCode'], { unique: true })
@Index(['status', 'codeExpiresAt'])
@Index(['userId', 'createdAt'])
export class MobCashWithdrawal {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'transaction_id' })
  transactionId: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'withdrawal_code', type: 'varchar', length: 12 })
  withdrawalCode: string;

  @Column({ name: 'code_expires_at', type: 'timestamptz' })
  codeExpiresAt: Date;

  @Column({ name: 'nativepay_withdrawal_id', type: 'varchar', nullable: true })
  nativepayWithdrawalId: string;

  @Column({ type: 'decimal', precision: 19, scale: 4 })
  amount: string;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({ type: 'enum', enum: MobCashWithdrawalStatus, default: MobCashWithdrawalStatus.PENDING_REGISTRATION })
  status: MobCashWithdrawalStatus;

  @Column({ name: 'merchant_reference', type: 'varchar', nullable: true })
  merchantReference: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
