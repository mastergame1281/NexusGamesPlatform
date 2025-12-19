import { Entity, Column, Index } from 'typeorm';
import { BaseEntity } from '@common/entities/base.entity';

export enum CircuitState {
  CLOSED = 'closed',
  OPEN = 'open',
  HALF_OPEN = 'half_open',
}

@Entity('circuit_breaker_states')
@Index(['providerId'], { unique: true })
export class CircuitBreakerState extends BaseEntity {
  @Column({ name: 'provider_id', unique: true })
  providerId: string;

  @Column({
    type: 'enum',
    enum: CircuitState,
    default: CircuitState.CLOSED,
  })
  state: CircuitState;

  @Column({ name: 'failure_count', type: 'int', default: 0 })
  failureCount: number;

  @Column({ name: 'success_count', type: 'int', default: 0 })
  successCount: number;

  @Column({ name: 'half_open_success_count', type: 'int', default: 0 })
  halfOpenSuccessCount: number;

  @Column({ name: 'last_failure_at', nullable: true })
  lastFailureAt: Date;

  @Column({ name: 'last_success_at', nullable: true })
  lastSuccessAt: Date;

  @Column({ name: 'opened_at', nullable: true })
  openedAt: Date;

  @Column({ name: 'half_opened_at', nullable: true })
  halfOpenedAt: Date;

  @Column({ name: 'closed_at', nullable: true })
  closedAt: Date;

  @Column({ name: 'next_retry_at', nullable: true })
  nextRetryAt: Date;

  // Configuration
  @Column({ name: 'failure_threshold', type: 'int', default: 5 })
  failureThreshold: number;

  @Column({ name: 'success_threshold', type: 'int', default: 3 })
  successThreshold: number;

  @Column({ name: 'timeout_ms', type: 'int', default: 30000 })
  timeoutMs: number;

  @Column({ name: 'half_open_max_requests', type: 'int', default: 3 })
  halfOpenMaxRequests: number;

  // Last error info
  @Column({ name: 'last_error_code', nullable: true })
  lastErrorCode: string;

  @Column({ name: 'last_error_message', type: 'text', nullable: true })
  lastErrorMessage: string;

  // State change history
  @Column({ type: 'jsonb', nullable: true })
  stateHistory: Array<{
    fromState: CircuitState;
    toState: CircuitState;
    timestamp: Date;
    reason: string;
    failureCount?: number;
  }>;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;
}
