import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum RealityCheckStatus {
  PENDING = 'PENDING',
  ACKNOWLEDGED = 'ACKNOWLEDGED',
  DISMISSED = 'DISMISSED',
  EXPIRED = 'EXPIRED',
}

/**
 * Reality Check Entity
 * Audit trail for all reality check notifications
 *
 * GLI-19 §2.7 Reality Check Requirements
 */
@Entity('reality_checks')
@Index(['playerId', 'tenantId'])
@Index(['sessionId'])
@Index(['checkId'], { unique: true })
@Index(['status'])
@Index(['createdAt'])
export class RealityCheck {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  checkId: string;

  @Column()
  playerId: string;

  @Column()
  tenantId: string;

  @Column()
  sessionId: string;

  @Column({
    type: 'enum',
    enum: RealityCheckStatus,
    default: RealityCheckStatus.PENDING,
  })
  status: RealityCheckStatus;

  @Column({ type: 'int' })
  intervalMinutes: number;

  @Column({ type: 'int' })
  sessionDurationMinutes: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalWagered: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalWon: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  netResult: number;

  @Column({ type: 'int' })
  wagerCount: number;

  @Column({ type: 'timestamp', nullable: true })
  acknowledgedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  timeToAcknowledgeSeconds: number | null;

  @Column({ type: 'jsonb' })
  displayedData: {
    sessionDuration: string;
    totalWagered: string;
    totalWon: string;
    netResult: string;
    wagerCount: number;
  };

  @Column({ type: 'inet', nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', nullable: true })
  userAgent: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;
}
