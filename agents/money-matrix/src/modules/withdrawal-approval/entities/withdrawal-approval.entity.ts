import { Entity, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';
import { Transaction } from '@modules/transactions/entities/transaction.entity';
import { ApprovalRule } from './approval-rule.entity';

export enum ApprovalStatus {
  PENDING = 'pending',
  AUTO_APPROVED = 'auto_approved',
  UNDER_REVIEW = 'under_review',
  AWAITING_SENIOR_APPROVAL = 'awaiting_senior_approval',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  ESCALATED = 'escalated',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum ApprovalTier {
  TIER_1_AUTO = 'tier_1_auto',
  TIER_2_REVIEW = 'tier_2_review',
  TIER_3_SENIOR = 'tier_3_senior',
  TIER_4_MANUAL_HOLD = 'tier_4_manual_hold',
}

export enum RejectionReason {
  FRAUD_SUSPECTED = 'fraud_suspected',
  KYC_NOT_VERIFIED = 'kyc_not_verified',
  INSUFFICIENT_FUNDS = 'insufficient_funds',
  POLICY_VIOLATION = 'policy_violation',
  SUSPICIOUS_ACTIVITY = 'suspicious_activity',
  DOCUMENT_REQUIRED = 'document_required',
  VELOCITY_EXCEEDED = 'velocity_exceeded',
  WAGERING_INCOMPLETE = 'wagering_incomplete',
  OTHER = 'other',
}

@Entity('withdrawal_approvals')
@Index(['status', 'tier', 'createdAt'])
@Index(['assignedTo', 'status'])
@Index(['slaDeadline'])
export class WithdrawalApproval extends BaseEntity {
  @Column({ name: 'transaction_id', type: 'uuid' })
  @Index()
  transactionId: string;

  @ManyToOne(() => Transaction)
  @JoinColumn({ name: 'transaction_id' })
  transaction: Transaction;

  @Column({ name: 'user_id' })
  @Index()
  userId: string;

  @Column({ name: 'tenant_id', nullable: true })
  @Index()
  tenantId: string;

  @Column({
    type: 'enum',
    enum: ApprovalStatus,
    default: ApprovalStatus.PENDING,
  })
  status: ApprovalStatus;

  @Column({
    type: 'enum',
    enum: ApprovalTier,
    default: ApprovalTier.TIER_2_REVIEW,
  })
  tier: ApprovalTier;

  @Column({ type: 'decimal', precision: 18, scale: 8 })
  amount: string;

  @Column()
  currency: string;

  @Column({ name: 'payment_method' })
  paymentMethod: string;

  @Column({ name: 'fraud_score', type: 'int', nullable: true })
  fraudScore: number;

  @Column({ name: 'kyc_level', nullable: true })
  kycLevel: string;

  @Column({ name: 'account_age_days', type: 'int', nullable: true })
  accountAgeDays: number;

  @Column({ type: 'jsonb', nullable: true })
  triggeredRules: {
    ruleId: string;
    ruleName: string;
    ruleType: string;
    action: string;
    reason: string;
  }[];

  @Column({ name: 'triggered_rule_count', type: 'int', default: 0 })
  triggeredRuleCount: number;

  @Column({ name: 'risk_assessment', type: 'jsonb', nullable: true })
  riskAssessment: {
    overallRisk: 'low' | 'medium' | 'high' | 'critical';
    factors: {
      factor: string;
      weight: number;
      score: number;
      details: string;
    }[];
    recommendation: string;
  };

  @Column({ name: 'assigned_to', nullable: true })
  @Index()
  assignedTo: string;

  @Column({ name: 'assigned_at', nullable: true })
  assignedAt: Date;

  @Column({ name: 'reviewed_by', nullable: true })
  reviewedBy: string;

  @Column({ name: 'reviewed_at', nullable: true })
  reviewedAt: Date;

  @Column({ name: 'approved_by', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', nullable: true })
  approvedAt: Date;

  @Column({ name: 'rejected_by', nullable: true })
  rejectedBy: string;

  @Column({ name: 'rejected_at', nullable: true })
  rejectedAt: Date;

  @Column({
    name: 'rejection_reason',
    type: 'enum',
    enum: RejectionReason,
    nullable: true,
  })
  rejectionReason: RejectionReason;

  @Column({ name: 'rejection_details', type: 'text', nullable: true })
  rejectionDetails: string;

  @Column({ type: 'jsonb', nullable: true })
  comments: {
    userId: string;
    userName: string;
    comment: string;
    timestamp: Date;
    isInternal: boolean;
  }[];

  @Column({ name: 'sla_deadline', nullable: true })
  slaDeadline: Date;

  @Column({ name: 'escalated_at', nullable: true })
  escalatedAt: Date;

  @Column({ name: 'escalated_to', nullable: true })
  escalatedTo: string;

  @Column({ name: 'escalation_reason', nullable: true })
  escalationReason: string;

  @Column({ type: 'int', default: 0 })
  priority: number;

  @Column({ type: 'jsonb', nullable: true })
  playerHistory: {
    totalWithdrawals: number;
    totalWithdrawalAmount: string;
    successfulWithdrawals: number;
    rejectedWithdrawals: number;
    firstWithdrawalDate: Date;
    lastWithdrawalDate: Date;
    averageWithdrawalAmount: string;
  };

  @Column({ type: 'jsonb', nullable: true })
  auditTrail: {
    action: string;
    performedBy: string;
    performedAt: Date;
    previousStatus: string;
    newStatus: string;
    details: Record<string, any>;
  }[];

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
