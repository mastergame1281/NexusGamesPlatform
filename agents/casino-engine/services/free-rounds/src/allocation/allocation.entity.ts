import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Campaign } from '../campaign/campaign.entity';

@Entity('free_rounds_allocations')
export class Allocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'campaign_id' })
  campaignId: string;

  @ManyToOne(() => Campaign, (c) => c.allocations)
  @JoinColumn({ name: 'campaign_id' })
  campaign: Campaign;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'rounds_total' })
  roundsTotal: number;

  @Column({ name: 'rounds_used', default: 0 })
  roundsUsed: number;

  @Column({ name: 'rounds_remaining' })
  roundsRemaining: number;

  @Column({ name: 'wagering_required', type: 'decimal', precision: 14, scale: 2, default: 0 })
  wageringRequired: number;

  @Column({ name: 'wagering_completed', type: 'decimal', precision: 14, scale: 2, default: 0 })
  wageringCompleted: number;

  @Column({ name: 'total_win', type: 'decimal', precision: 14, scale: 2, default: 0 })
  totalWin: number;

  @Column()
  currency: string;

  @Column('simple-array', { name: 'game_ids' })
  gameIds: string[];

  @Column({ name: 'coin_value', type: 'decimal', precision: 10, scale: 4, default: 0.01 })
  coinValue: number;

  @Column({ name: 'bet_level', default: 1 })
  betLevel: number;

  @Column({ default: 'active' })
  status: string;

  @Column({ name: 'expires_at' })
  expiresAt: Date;

  @Column({ name: 'completed_at', nullable: true })
  completedAt: Date;

  @Column({ name: 'cancelled_at', nullable: true })
  cancelledAt: Date;

  @Column({ name: 'cancelled_reason', nullable: true })
  cancelledReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
