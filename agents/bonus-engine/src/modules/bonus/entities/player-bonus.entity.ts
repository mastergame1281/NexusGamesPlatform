import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Bonus } from './bonus.entity';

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
@Index('idx_player_bonus_tenant', ['tenantId'])
@Index('idx_player_bonus_tenant_player', ['tenantId', 'playerId'])
@Index('idx_player_bonus_unique_active', ['tenantId', 'playerId', 'bonusId'], {
  unique: true,
  where: `"status" NOT IN ('CANCELLED', 'EXPIRED', 'FORFEITED')`,
})
export class PlayerBonus {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column()
  bonusId: string;

  @ManyToOne(() => Bonus, bonus => bonus.playerBonuses)
  @JoinColumn({ name: 'bonusId' })
  bonus: Bonus;

  @Column({ type: 'enum', enum: PlayerBonusStatus, default: PlayerBonusStatus.PENDING })
  status: PlayerBonusStatus;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  bonusAmount: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  wageringRequired: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  wageringCompleted: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  bonusBalance: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  withdrawableAmount: number;

  @Column({ type: 'int', nullable: true })
  freeSpinsRemaining: number;

  @Column({ type: 'timestamp', nullable: true })
  activatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'boolean', default: false })
  reminderSent: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
