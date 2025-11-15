import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, OneToMany } from 'typeorm';
import { Player } from '../../player/entities/player.entity';
import { BonusTemplate } from './bonus-template.entity';
import { WageringProgress } from './wagering-progress.entity';

export enum PlayerBonusStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  WAGERING = 'WAGERING',
  COMPLETED = 'COMPLETED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
  FORFEITED = 'FORFEITED',
}

@Entity('player_bonuses')
@Index(['playerId', 'status'])
@Index(['bonusTemplateId'])
@Index(['campaignId'])
export class PlayerBonus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({ name: 'bonus_template_id' })
  bonusTemplateId: string;

  @Column({ name: 'campaign_id', nullable: true })
  @Index()
  campaignId: string;

  @Column({ type: 'enum', enum: PlayerBonusStatus, default: PlayerBonusStatus.PENDING })
  status: PlayerBonusStatus;

  // Bonus amounts
  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'bonus_amount' })
  bonusAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, nullable: true, name: 'deposit_amount' })
  depositAmount: number;

  @Column({ length: 3 })
  currency: string;

  // Wagering tracking
  @Column({ type: 'decimal', precision: 18, scale: 2, name: 'wagering_requirement' })
  wageringRequirement: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'wagered_amount' })
  wageredAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'remaining_wagering' })
  remainingWagering: number;

  @Column({ type: 'decimal', precision: 2, scale: 2, default: 0, name: 'wagering_progress_percent' })
  wageringProgressPercent: number;

  // Converted amounts
  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0, name: 'converted_amount' })
  convertedAmount: number;

  // Dates
  @Column({ type: 'timestamp', nullable: true, name: 'activated_at' })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'expires_at' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'completed_at' })
  completedAt: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'cancelled_at' })
  cancelledAt: Date;

  // Free spins specific
  @Column({ type: 'integer', nullable: true, name: 'free_spins_total' })
  freeSpinsTotal: number;

  @Column({ type: 'integer', default: 0, name: 'free_spins_used' })
  freeSpinsUsed: number;

  @Column({ type: 'jsonb', nullable: true, name: 'free_spins_config' })
  freeSpinsConfig: {
    gameId?: string;
    spinValue?: number;
    releaseSchedule?: 'immediate' | 'daily';
    dailyAmount?: number;
  };

  // Restrictions snapshot (from template)
  @Column({ type: 'jsonb', nullable: true, name: 'game_restrictions' })
  gameRestrictions: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true, name: 'wagering_config' })
  wageringConfig: Record<string, any>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ type: 'text', nullable: true, name: 'cancellation_reason' })
  cancellationReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @ManyToOne(() => Player)
  @JoinColumn({ name: 'player_id' })
  player: Player;

  @ManyToOne(() => BonusTemplate, template => template.playerBonuses)
  @JoinColumn({ name: 'bonus_template_id' })
  bonusTemplate: BonusTemplate;

  @OneToMany(() => WageringProgress, progress => progress.playerBonus)
  wageringProgress: WageringProgress[];
}
