import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('free_rounds_allocations')
export class Allocation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'campaign_id' })
  campaignId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'rounds_total' })
  roundsTotal: number;

  @Column({ name: 'rounds_used', default: 0 })
  roundsUsed: number;

  @Column({ name: 'rounds_remaining' })
  roundsRemaining: number;

  @Column({ name: 'wagering_required', type: 'decimal', default: 0 })
  wageringRequired: number;

  @Column({ name: 'wagering_completed', type: 'decimal', default: 0 })
  wageringCompleted: number;

  @Column({ name: 'total_win', type: 'decimal', default: 0 })
  totalWin: number;

  @CreateDateColumn({ name: 'allocated_at' })
  allocatedAt: Date;

  @Column({ name: 'expires_at' })
  expiresAt: Date;

  @Column({ name: 'completed_at', nullable: true })
  completedAt: Date;

  @Column({ default: 'active' })
  status: string;
}
