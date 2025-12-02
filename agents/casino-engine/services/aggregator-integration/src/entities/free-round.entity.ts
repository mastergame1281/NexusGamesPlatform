import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Check,
} from 'typeorm';

export enum FreeRoundStatus {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  USED = 'USED',
  EXPIRED = 'EXPIRED',
  CANCELLED = 'CANCELLED',
}

@Entity('free_rounds')
@Index(['playerId', 'status'])
@Index(['gameId', 'status'])
@Index(['tenantId'])
@Index(['validUntil'], { where: "status = 'ACTIVE'" })
@Check(`"used_rounds" <= "rounds"`)
@Check(`"valid_from" < "valid_until"`)
export class FreeRound {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'player_id', type: 'uuid' })
  playerId: string;

  @Column({ name: 'player_username', length: 100, nullable: true })
  playerUsername: string;

  @Column({ name: 'game_id', length: 100 })
  gameId: string;

  @Column({ name: 'game_name', length: 255, nullable: true })
  gameName: string;

  @Column({ name: 'provider_code', length: 50 })
  providerCode: string;

  @Column({ type: 'int' })
  rounds: number;

  @Column({ name: 'used_rounds', type: 'int', default: 0 })
  usedRounds: number;

  @Column({ name: 'bet_level', type: 'int' })
  betLevel: number;

  @Column({ name: 'bet_amount', type: 'decimal', precision: 18, scale: 2 })
  betAmount: number;

  @Column({ length: 3 })
  currency: string;

  @Column({
    type: 'enum',
    enum: FreeRoundStatus,
    default: FreeRoundStatus.PENDING,
  })
  status: FreeRoundStatus;

  @Column({ name: 'valid_from', type: 'timestamp' })
  validFrom: Date;

  @Column({ name: 'valid_until', type: 'timestamp' })
  validUntil: Date;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ name: 'gsc_reference_id', length: 100, nullable: true })
  gscReferenceId: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @Column({ name: 'cancelled_at', type: 'timestamp', nullable: true })
  cancelledAt: Date;

  @Column({ name: 'cancelled_by', type: 'uuid', nullable: true })
  cancelledBy: string;

  @Column({ name: 'cancellation_reason', length: 255, nullable: true })
  cancellationReason: string;

  // Computed property
  get remainingRounds(): number {
    return this.rounds - this.usedRounds;
  }
}
