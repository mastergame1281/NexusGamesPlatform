import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum ApprovalRuleType {
  AMOUNT_THRESHOLD = 'amount_threshold',
  DAILY_LIMIT = 'daily_limit',
  WEEKLY_LIMIT = 'weekly_limit',
  KYC_LEVEL = 'kyc_level',
  ACCOUNT_AGE = 'account_age',
  FRAUD_SCORE = 'fraud_score',
  VELOCITY = 'velocity',
  FIRST_WITHDRAWAL = 'first_withdrawal',
  CUSTOM = 'custom',
}

export enum ApprovalRuleAction {
  AUTO_APPROVE = 'auto_approve',
  REQUIRE_REVIEW = 'require_review',
  REQUIRE_SENIOR_APPROVAL = 'require_senior_approval',
  ESCALATE = 'escalate',
  MANUAL_HOLD = 'manual_hold',
  REJECT = 'reject',
}

export enum ComparisonOperator {
  EQUALS = 'eq',
  NOT_EQUALS = 'neq',
  GREATER_THAN = 'gt',
  GREATER_THAN_OR_EQUALS = 'gte',
  LESS_THAN = 'lt',
  LESS_THAN_OR_EQUALS = 'lte',
  IN = 'in',
  NOT_IN = 'not_in',
  BETWEEN = 'between',
}

@Entity('approval_rules')
@Index(['tenantId', 'isActive'])
@Index(['type', 'priority'])
export class ApprovalRule extends BaseEntity {
  @Column({ name: 'tenant_id', nullable: true })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'enum',
    enum: ApprovalRuleType,
  })
  type: ApprovalRuleType;

  @Column({
    type: 'enum',
    enum: ApprovalRuleAction,
    default: ApprovalRuleAction.REQUIRE_REVIEW,
  })
  action: ApprovalRuleAction;

  @Column({ nullable: true })
  tier: string;

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({
    type: 'enum',
    enum: ComparisonOperator,
    default: ComparisonOperator.GREATER_THAN,
  })
  operator: ComparisonOperator;

  @Column({ type: 'jsonb' })
  conditions: {
    field: string;
    operator: ComparisonOperator;
    value: any;
    secondaryValue?: any; // For BETWEEN operator
  }[];

  @Column({ type: 'jsonb', nullable: true })
  thresholds: {
    amountMin?: number;
    amountMax?: number;
    dailyLimit?: number;
    weeklyLimit?: number;
    monthlyLimit?: number;
    transactionCount?: number;
    fraudScoreMax?: number;
    accountAgeDays?: number;
    kycLevel?: string;
  };

  @Column({ type: 'simple-array', nullable: true })
  currencies: string[];

  @Column({ type: 'simple-array', nullable: true })
  paymentMethods: string[];

  @Column({ type: 'simple-array', nullable: true })
  countries: string[];

  @Column({ name: 'requires_kyc_level', nullable: true })
  requiresKycLevel: string;

  @Column({ name: 'escalation_timeout_minutes', type: 'int', default: 60 })
  escalationTimeoutMinutes: number;

  @Column({ name: 'auto_escalate', default: true })
  autoEscalate: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @Column({ name: 'created_by', nullable: true })
  createdBy: string;

  @Column({ name: 'updated_by', nullable: true })
  updatedBy: string;
}
