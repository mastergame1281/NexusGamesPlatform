import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Allocation } from '../allocation/allocation.entity';

@Entity('free_rounds_campaigns')
export class Campaign {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ name: 'rounds_count' })
  roundsCount: number;

  @Column({ name: 'coin_value', type: 'decimal', precision: 10, scale: 4, default: 0.01 })
  coinValue: number;

  @Column({ name: 'bet_level', default: 1 })
  betLevel: number;

  @Column({ name: 'wagering_multiplier', type: 'decimal', precision: 10, scale: 2, default: 0 })
  wageringMultiplier: number;

  @Column({ name: 'max_win_amount', type: 'decimal', precision: 14, scale: 2, nullable: true })
  maxWinAmount: number;

  @Column()
  currency: string;

  @Column('simple-array', { name: 'game_ids' })
  gameIds: string[];

  @Column({ name: 'provider_code', nullable: true })
  providerCode: string;

  @Column({ name: 'expiry_days', default: 7 })
  expiryDays: number;

  @Column({ name: 'starts_at' })
  startsAt: Date;

  @Column({ name: 'ends_at', nullable: true })
  endsAt: Date;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'max_allocations', nullable: true })
  maxAllocations: number;

  @Column({ name: 'allocations_count', default: 0 })
  allocationsCount: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown>;

  @OneToMany(() => Allocation, (a) => a.campaign)
  allocations: Allocation[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
