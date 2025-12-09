import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index
} from 'typeorm';

@Entity('gsc_transactions')
export class GscTransaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  @Index()
  gscTransactionId: string;

  @Column({ length: 255 })
  @Index()
  wagerCode: string;

  @Column({ length: 50, nullable: true })
  wagerStatus: string;

  @Column({ length: 255, nullable: true })
  roundId: string;

  @Column({ length: 50 })
  action: string;

  @Column('uuid')
  @Index()
  playerId: string;

  @Column({ length: 50 })
  memberAccount: string;

  @Column('decimal', { precision: 18, scale: 4 })
  amount: number;

  @Column('decimal', { precision: 18, scale: 4, default: 0 })
  betAmount: number;

  @Column('decimal', { precision: 18, scale: 4, default: 0 })
  validBetAmount: number;

  @Column('decimal', { precision: 18, scale: 4, default: 0 })
  prizeAmount: number;

  @Column('decimal', { precision: 18, scale: 4, default: 0 })
  tipAmount: number;

  @Column({ length: 10 })
  currency: string;

  @Column()
  productCode: number;

  @Column({ length: 255, nullable: true, default: 'UNKNOWN' })
  gameCode: string;

  @Column({ length: 50, nullable: true, default: 'SLOT' })
  gameType: string;

  @Column({ length: 50, nullable: true, default: 'NORMAL' })
  wagerType: string;

  @Column({ length: 50, nullable: true })
  channelCode: string;

  @Column('jsonb', { nullable: true })
  payload: Record<string, any>;

  @Column('timestamp', { nullable: true })
  @Index()
  settledAt: Date | null;

  @Column('uuid', { nullable: true })
  internalTransactionId: string | null;

  @Column({ default: false })
  @Index()
  reconciled: boolean;

  @Column('timestamp', { nullable: true })
  reconciledAt: Date | null;

  @CreateDateColumn()
  @Index()
  createdAt: Date;
}
