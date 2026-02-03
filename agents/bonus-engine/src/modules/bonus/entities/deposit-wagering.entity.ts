import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum DepositWageringStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
}

@Entity('deposit_wagering')
@Index('idx_deposit_wagering_tenant_player', ['tenantId', 'playerId'])
@Index('idx_deposit_wagering_deposit', ['depositId'], { unique: true })
export class DepositWagering {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column()
  depositId: string;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  depositAmount: number;

  @Column({ type: 'decimal', precision: 18, scale: 2 })
  wageringRequired: number;

  @Column({ type: 'decimal', precision: 18, scale: 2, default: 0 })
  wageringCompleted: number;

  @Column({ type: 'varchar', length: 10 })
  currency: string;

  @Column({ type: 'enum', enum: DepositWageringStatus, default: DepositWageringStatus.PENDING })
  status: DepositWageringStatus;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;
}
