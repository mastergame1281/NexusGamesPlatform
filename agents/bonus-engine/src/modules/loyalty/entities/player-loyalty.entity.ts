import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, ManyToOne, JoinColumn } from 'typeorm';
import { LoyaltyTier } from './loyalty-tier.entity';

@Entity('player_loyalty')
@Index('idx_player_loyalty_tenant', ['tenantId'])
@Index(['tenantId', 'playerId'], { unique: true })
export class PlayerLoyalty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column()
  tierId: string;

  @ManyToOne(() => LoyaltyTier)
  @JoinColumn({ name: 'tierId' })
  tier: LoyaltyTier;

  @Column({ type: 'bigint', default: 0 })
  loyaltyPoints: number;

  @Column({ type: 'bigint', default: 0 })
  lifetimePoints: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  cashbackEarned: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  cashbackRedeemed: number;

  @Column({ type: 'timestamp', nullable: true })
  lastTierUpgrade: Date;

  @Column({ type: 'jsonb', nullable: true })
  statistics: {
    totalWagering?: number;
    totalDeposits?: number;
    daysActive?: number;
  };

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
