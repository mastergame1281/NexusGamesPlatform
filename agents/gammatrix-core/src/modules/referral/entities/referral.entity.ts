import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { Player } from '../../player/entities/player.entity';

export enum ReferralStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  EXPIRED = 'EXPIRED',
}

@Entity('referrals')
@Index(['referrerId'])
@Index(['referredId'])
@Index(['referralCode'])
export class Referral {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'referrer_id' })
  referrerId: string;

  @ManyToOne(() => Player)
  @JoinColumn({ name: 'referrer_id' })
  referrer: Player;

  @Column({ type: 'varchar', name: 'referred_id', nullable: true })
  referredId: string;

  @ManyToOne(() => Player, { nullable: true })
  @JoinColumn({ name: 'referred_id' })
  referred: Player;

  @Column({ name: 'referral_code', unique: true })
  referralCode: string;

  @Column({ type: 'enum', enum: ReferralStatus, default: ReferralStatus.PENDING })
  status: ReferralStatus;

  @Column({ type: 'varchar', name: 'bonus_type', nullable: true })
  bonusType: string;

  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'reward_amount', default: 0 })
  rewardAmount: number;

  @Column({ default: 'BDT' })
  currency: string;

  @Column({ name: 'reward_claimed', default: false })
  rewardClaimed: boolean;

  @Column({ type: 'timestamp', nullable: true, name: 'claimed_at' })
  claimedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
