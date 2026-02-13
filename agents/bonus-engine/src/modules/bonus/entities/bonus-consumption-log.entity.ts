import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

@Entity('bonus_consumption_log')
@Index('idx_consumption_log_bet_id', ['betId'], { unique: true })
export class BonusConsumptionLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', unique: true })
  betId: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  bonusDeducted: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  realMoneyNeeded: number;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  bonusBalanceAfter: number;

  @Column({ type: 'varchar', nullable: true })
  playerBonusId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  wageringContribution: number;

  @CreateDateColumn()
  createdAt: Date;
}
