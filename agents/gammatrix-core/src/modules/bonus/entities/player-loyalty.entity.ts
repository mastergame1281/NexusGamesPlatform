import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToOne } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { LoyaltyTier } from './loyalty-tier.entity';

@Entity('player_loyalty')
@Index(['playerId'], { unique: true })
export class PlayerLoyalty {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'current_tier_id' })
  currentTierId: string;

  @Column({ type: 'integer', default: 0, name: 'total_points' })
  totalPoints: number;

  @Column({ type: 'integer', default: 0, name: 'available_points' })
  availablePoints: number;

  @Column({ type: 'integer', default: 0, name: 'redeemed_points' })
  redeemedPoints: number;

  @Column({ type: 'integer', default: 0, name: 'lifetime_points' })
  lifetimePoints: number;

  @Column({ type: 'integer', default: 1, name: 'current_level' })
  currentLevel: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'total_wagered' })
  totalWagered: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'total_deposited' })
  totalDeposited: number;

  @Column({ type: 'integer', default: 0, name: 'points_to_next_tier' })
  pointsToNextTier: number;

  @Column({ type: 'timestamp', nullable: true, name: 'tier_upgraded_at' })
  tierUpgradedAt: Date;

  @Column({ type: 'jsonb', nullable: true, name: 'tier_history' })
  tierHistory: Array<{
    tierId: string;
    tierName: string;
    achievedAt: Date;
  }>;

  @Column({ type: 'jsonb', nullable: true, name: 'points_history' })
  pointsHistory: Array<{
    date: string;
    points: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToOne(() => Player)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @ManyToOne(() => LoyaltyTier, tier => tier.players)
  @JoinColumn({ name: 'current_tier_id' })
  currentTier: LoyaltyTier;
}
