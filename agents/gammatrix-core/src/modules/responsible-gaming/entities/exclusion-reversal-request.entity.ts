import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * Exclusion Reversal Request Status
 */
export enum ReversalRequestStatus {
  PENDING = 'PENDING',
  COOLING_OFF = 'COOLING_OFF',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  CANCELLED = 'CANCELLED',
}

/**
 * Exclusion Reversal Request Entity
 * Tracks requests to reverse/end self-exclusion
 *
 * GLI-19 §2.6 Requirements:
 * - Reversal only allowed after cooling-off period
 * - Requires re-verification (KYC check)
 * - Must be approved by admin or automated system
 * - Complete audit trail
 */
@Entity('exclusion_reversal_requests')
@Index(['exclusionId'])
@Index(['playerId', 'tenantId'])
@Index(['status'])
@Index(['createdAt'])
export class ExclusionReversalRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'exclusion_id' })
  @Index()
  exclusionId: string;

  @Column({ name: 'player_id' })
  @Index()
  playerId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: ReversalRequestStatus,
    default: ReversalRequestStatus.PENDING,
  })
  status: ReversalRequestStatus;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'timestamp', name: 'cooling_off_ends_at', nullable: true })
  coolingOffEndsAt: Date | null;

  @Column({ type: 'boolean', name: 'kyc_reverified', default: false })
  kycReverified: boolean;

  @Column({ type: 'timestamp', nullable: true, name: 'kyc_reverified_at' })
  kycReverifiedAt: Date | null;

  @Column({ type: 'inet', nullable: true, name: 'request_ip' })
  requestIp: string | null;

  @Column({ type: 'varchar', nullable: true, name: 'request_user_agent' })
  requestUserAgent: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'approved_at' })
  approvedAt: Date | null;

  @Column({ type: 'varchar', nullable: true, name: 'approved_by' })
  approvedBy: string | null;

  @Column({ type: 'text', nullable: true, name: 'approval_notes' })
  approvalNotes: string | null;

  @Column({ type: 'timestamp', nullable: true, name: 'rejected_at' })
  rejectedAt: Date | null;

  @Column({ type: 'varchar', nullable: true, name: 'rejected_by' })
  rejectedBy: string | null;

  @Column({ type: 'text', nullable: true, name: 'rejection_reason' })
  rejectionReason: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
