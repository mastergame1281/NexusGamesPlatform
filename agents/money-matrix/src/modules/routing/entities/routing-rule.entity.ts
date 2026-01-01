import { Entity, Column } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum RoutingStrategy {
  COST_OPTIMIZATION = 'cost_optimization',
  SUCCESS_RATE = 'success_rate',
  SPEED = 'speed',
  BALANCED = 'balanced',
  CUSTOM = 'custom'
}

@Entity('routing_rules')
export class LegacyRoutingRule extends BaseEntity {
  @Column()
  name: string;

  @Column({ type: 'int' })
  priority: number;

  @Column({
    type: 'enum',
    enum: RoutingStrategy,
    default: RoutingStrategy.BALANCED
  })
  strategy: RoutingStrategy;

  @Column({ type: 'jsonb' })
  conditions: {
    currency?: string[];
    country?: string[];
    paymentMethod?: string[];
    minAmount?: number;
    maxAmount?: number;
    userTier?: string[];
    timeRange?: { start: string; end: string };
  };

  @Column({ type: 'jsonb' })
  providerOrder: Array<{
    providerId: string;
    weight: number;
    maxRetries: number;
  }>;

  @Column({ name: 'cascade_enabled', default: true })
  cascadeEnabled: boolean;

  @Column({ name: 'max_cascade_attempts', default: 3 })
  maxCascadeAttempts: number;

  @Column({ name: 'load_balancing_enabled', default: false })
  loadBalancingEnabled: boolean;

  @Column({ name: 'sticky_routing', default: false })
  stickyRouting: boolean;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
