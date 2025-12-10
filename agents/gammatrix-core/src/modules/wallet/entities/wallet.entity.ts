import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { Transaction } from '../../transaction/entities/transaction.entity';

export enum WalletType {
  REAL_MONEY = 'REAL_MONEY',
  BONUS = 'BONUS',
  PENDING_WITHDRAWAL = 'PENDING_WITHDRAWAL',
  TOURNAMENT = 'TOURNAMENT',
}

export enum WalletStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  LOCKED = 'LOCKED',
  CLOSED = 'CLOSED',
}

@Entity('wallets')
@Index(['playerId', 'walletType', 'currency'], { unique: true })
export class Wallet {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ type: 'enum', enum: WalletType, name: 'wallet_type' })
  walletType: WalletType;

  @Column({ length: 10 })
  currency: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  balance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'reserved_balance' })
  reservedBalance: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'available_balance' })
  availableBalance: number;

  @Column({ type: 'enum', enum: WalletStatus, default: WalletStatus.ACTIVE })
  status: WalletStatus;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'timestamp', nullable: true, name: 'last_transaction_at' })
  lastTransactionAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Player, player => player.wallets)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @OneToMany(() => Transaction, transaction => transaction.wallet)
  transactions: Transaction[];
}
