import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { AbuseFlagStatus, AbuseFlagSeverity, AbuseEventType } from '../types/abuse-prevention.types';

@Entity('abuse_flags')
@Index('idx_abuse_flag_tenant', ['tenantId'])
@Index('idx_abuse_flag_tenant_player', ['tenantId', 'playerId'])
@Index('idx_abuse_flag_status', ['status'])
@Index('idx_abuse_flag_severity', ['severity'])
export class AbuseFlag {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  tenantId: string;

  @Column()
  playerId: string;

  @Column({ type: 'enum', enum: AbuseEventType })
  eventType: AbuseEventType;

  @Column({ type: 'enum', enum: AbuseFlagStatus, default: AbuseFlagStatus.PENDING })
  status: AbuseFlagStatus;

  @Column({ type: 'enum', enum: AbuseFlagSeverity, default: AbuseFlagSeverity.MEDIUM })
  severity: AbuseFlagSeverity;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'jsonb' })
  evidence: Record<string, any>;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  riskScore: number;

  @Column({ nullable: true })
  bonusId?: string;

  @Column({ nullable: true })
  playerBonusId?: string;

  @Column({ nullable: true })
  reviewedBy?: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  @Column({ type: 'text', nullable: true })
  reviewNotes?: string;

  @Column({ type: 'text', nullable: true })
  resolutionAction?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
