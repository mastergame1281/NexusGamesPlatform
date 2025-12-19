import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum RoutingStrategy {
  HIGHEST_SUCCESS_RATE = 'highest_success_rate',
  LOWEST_FEE = 'lowest_fee',
  FASTEST_PROCESSING = 'fastest_processing',
  ROUND_ROBIN = 'round_robin',
  WEIGHTED = 'weighted',
  MANUAL = 'manual',
}

@Entity('payment_routing_decisions')
@Index(['transactionId'])
@Index(['tenantId', 'createdAt'])
@Index(['selectedProvider', 'createdAt'])
export class RoutingDecision extends BaseEntity {
  @Column({ name: 'transaction_id' })
  transactionId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column()
  amount: string;

  @Column({ length: 3 })
  currency: string;

  @Column({ name: 'payment_method' })
  paymentMethod: string;

  @Column()
  country: string;

  @Column({
    name: 'routing_strategy',
    type: 'enum',
    enum: RoutingStrategy,
    default: RoutingStrategy.HIGHEST_SUCCESS_RATE,
  })
  routingStrategy: RoutingStrategy;

  @Column({ name: 'selected_provider' })
  selectedProvider: string;

  @Column({ name: 'selected_provider_id' })
  selectedProviderId: string;

  @Column({ name: 'selection_score', type: 'decimal', precision: 10, scale: 4 })
  selectionScore: string;

  @Column({ name: 'providers_evaluated', type: 'jsonb' })
  providersEvaluated: Array<{
    provider: string;
    providerId: string;
    score: number;
    reason: string;
    metrics: {
      successRate: number;
      avgResponseTime: number;
      fee: number;
    };
  }>;

  @Column({ name: 'fallback_providers', type: 'simple-array', nullable: true })
  fallbackProviders: string[];

  @Column({ name: 'routing_rules_applied', type: 'simple-array' })
  routingRulesApplied: string[];

  @Column({ name: 'decision_reasons', type: 'jsonb' })
  decisionReasons: Array<{
    reason: string;
    weight: number;
    impact: string;
  }>;

  @Column({ name: 'circuit_breaker_states', type: 'jsonb', nullable: true })
  circuitBreakerStates: Record<string, string>;

  @Column({ name: 'execution_time_ms', type: 'int' })
  executionTimeMs: number;

  @Column({ name: 'was_fallback', default: false })
  wasFallback: boolean;

  @Column({ name: 'fallback_reason', nullable: true })
  fallbackReason: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
