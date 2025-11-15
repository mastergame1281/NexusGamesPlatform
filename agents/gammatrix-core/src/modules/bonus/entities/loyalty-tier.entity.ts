import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index, OneToMany } from 'typeorm';
import { PlayerLoyalty } from './player-loyalty.entity';

@Entity('loyalty_tiers')
@Index(['tenantId', 'level'], { unique: true })
export class LoyaltyTier {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'integer' })
  level: number;

  @Column({ type: 'integer', name: 'points_required' })
  pointsRequired: number;

  @Column({ nullable: true, name: 'icon_url' })
  iconUrl: string;

  @Column({ nullable: true })
  color: string;

  // Benefits
  @Column({ type: 'jsonb' })
  benefits: {
    cashbackPercent?: number;
    bonusMultiplier?: number;
    pointsMultiplier?: number;
    weeklyBonus?: number;
    monthlyBonus?: number;
    birthdayBonus?: number;
    exclusiveBonuses?: string[];
    prioritySupport?: boolean;
    fasterWithdrawals?: boolean;
    personalAccountManager?: boolean;
    invitesToEvents?: boolean;
    customBenefits?: Record<string, any>;
  };

  @Column({ type: 'integer', default: 0, name: 'display_order' })
  displayOrder: number;

  @Column({ type: 'boolean', default: true, name: 'is_active' })
  isActive: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @OneToMany(() => PlayerLoyalty, pl => pl.currentTier)
  players: PlayerLoyalty[];
}
