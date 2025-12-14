import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum RuleConditionType {
  AMOUNT_RANGE = 'amount_range',
  CURRENCY = 'currency',
  COUNTRY = 'country',
  PAYMENT_METHOD = 'payment_method',
  TIME_OF_DAY = 'time_of_day',
  DAY_OF_WEEK = 'day_of_week',
  PROVIDER_HEALTH = 'provider_health',
  PLAYER_TIER = 'player_tier',
  CUSTOM = 'custom',
}

export enum RuleAction {
  PREFER_PROVIDER = 'prefer_provider',
  EXCLUDE_PROVIDER = 'exclude_provider',
  SET_PRIORITY = 'set_priority',
  APPLY_FEE_MULTIPLIER = 'apply_fee_multiplier',
  REQUIRE_APPROVAL = 'require_approval',
}

@Entity('payment_routing_rules')
@Index(['tenantId', 'isEnabled', 'priority'])
export class RoutingRule extends BaseEntity {
  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ default: true })
  isEnabled: boolean;

  @Column({ default: 100 })
  priority: number;

  @Column({
    name: 'condition_type',
    type: 'enum',
    enum: RuleConditionType,
  })
  conditionType: RuleConditionType;

  @Column({ name: 'condition_config', type: 'jsonb' })
  conditionConfig: {
    minAmount?: number;
    maxAmount?: number;
    currencies?: string[];
    countries?: string[];
    methods?: string[];
    timeStart?: string;
    timeEnd?: string;
    daysOfWeek?: number[];
    minSuccessRate?: number;
    playerTiers?: string[];
    customLogic?: string;
  };

  @Column({
    type: 'enum',
    enum: RuleAction,
  })
  action: RuleAction;

  @Column({ name: 'action_config', type: 'jsonb' })
  actionConfig: {
    preferredProvider?: string;
    excludedProviders?: string[];
    priorityBoost?: number;
    feeMultiplier?: number;
    requiresApproval?: boolean;
  };

  @Column({ name: 'applies_to_deposit', default: true })
  appliesToDeposit: boolean;

  @Column({ name: 'applies_to_withdrawal', default: true })
  appliesToWithdrawal: boolean;

  @Column({ name: 'valid_from', nullable: true })
  validFrom: Date;

  @Column({ name: 'valid_until', nullable: true })
  validUntil: Date;

  @Column({ name: 'usage_count', default: 0 })
  usageCount: number;

  @Column({ name: 'last_used_at', nullable: true })
  lastUsedAt: Date;
}
