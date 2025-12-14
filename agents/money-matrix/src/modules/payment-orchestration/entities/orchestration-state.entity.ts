import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum OrchestrationStatus {
  INITIATED = 'initiated',
  ROUTING = 'routing',
  PROVIDER_SELECTED = 'provider_selected',
  EXECUTING = 'executing',
  RETRYING = 'retrying',
  FALLING_BACK = 'falling_back',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

export enum StateTransitionEvent {
  INITIATED = 'initiated',
  PROVIDER_SELECTED = 'provider_selected',
  EXECUTION_STARTED = 'execution_started',
  EXECUTION_FAILED = 'execution_failed',
  RETRY_INITIATED = 'retry_initiated',
  FALLBACK_INITIATED = 'fallback_initiated',
  COMPLETED = 'completed',
  FAILED = 'failed',
  CANCELLED = 'cancelled',
}

@Entity('payment_orchestration_states')
@Index(['transactionId'], { unique: true })
@Index(['tenantId', 'status', 'createdAt'])
export class OrchestrationState extends BaseEntity {
  @Column({ name: 'transaction_id', unique: true })
  transactionId: string;

  @Column({ name: 'tenant_id' })
  @Index()
  tenantId: string;

  @Column({ name: 'player_id' })
  playerId: string;

  @Column({
    type: 'enum',
    enum: OrchestrationStatus,
    default: OrchestrationStatus.INITIATED,
  })
  status: OrchestrationStatus;

  @Column({ name: 'current_provider', nullable: true })
  currentProvider: string;

  @Column({ name: 'current_provider_id', nullable: true })
  currentProviderId: string;

  @Column({ name: 'attempt_count', default: 0 })
  attemptCount: number;

  @Column({ name: 'max_attempts', default: 3 })
  maxAttempts: number;

  @Column({ name: 'providers_tried', type: 'simple-array', default: '[]' })
  providersTried: string[];

  @Column({ name: 'fallback_chain', type: 'simple-array', nullable: true })
  fallbackChain: string[];

  @Column({ name: 'current_fallback_index', default: 0 })
  currentFallbackIndex: number;

  @Column({ name: 'state_history', type: 'jsonb', default: '[]' })
  stateHistory: Array<{
    status: OrchestrationStatus;
    event: StateTransitionEvent;
    timestamp: Date;
    provider?: string;
    reason?: string;
    metadata?: Record<string, any>;
  }>;

  @Column({ name: 'last_error', type: 'jsonb', nullable: true })
  lastError: {
    code: string;
    message: string;
    provider: string;
    timestamp: Date;
    retryable: boolean;
  };

  @Column({ name: 'recovery_attempts', default: 0 })
  recoveryAttempts: number;

  @Column({ name: 'can_recover', default: true })
  canRecover: boolean;

  @Column({ name: 'requires_manual_intervention', default: false })
  requiresManualIntervention: boolean;

  @Column({ name: 'started_at', nullable: true })
  startedAt: Date;

  @Column({ name: 'completed_at', nullable: true })
  completedAt: Date;

  @Column({ name: 'total_execution_time_ms', type: 'int', nullable: true })
  totalExecutionTimeMs: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  /**
   * Add a state transition to history
   */
  addStateTransition(
    event: StateTransitionEvent,
    newStatus: OrchestrationStatus,
    provider?: string,
    reason?: string,
    metadata?: Record<string, any>,
  ): void {
    this.status = newStatus;
    this.stateHistory.push({
      status: newStatus,
      event,
      timestamp: new Date(),
      provider,
      reason,
      metadata,
    });
  }

  /**
   * Check if retries are available
   */
  canRetry(): boolean {
    return (
      this.attemptCount < this.maxAttempts &&
      this.canRecover &&
      !this.requiresManualIntervention
    );
  }

  /**
   * Check if fallback is available
   */
  canFallback(): boolean {
    return (
      this.fallbackChain &&
      this.currentFallbackIndex < this.fallbackChain.length - 1 &&
      this.canRecover &&
      !this.requiresManualIntervention
    );
  }

  /**
   * Get next fallback provider
   */
  getNextFallbackProvider(): string | null {
    if (!this.canFallback()) return null;
    this.currentFallbackIndex++;
    return this.fallbackChain[this.currentFallbackIndex];
  }
}
