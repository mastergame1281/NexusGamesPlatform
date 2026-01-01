import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  CircuitBreakerState,
  CircuitState,
} from '../entities/circuit-breaker-state.entity';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

export interface CircuitBreakerConfig {
  failureThreshold: number;
  successThreshold: number;
  timeoutMs: number;
  halfOpenMaxRequests: number;
}

const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 3,
  timeoutMs: 30000,
  halfOpenMaxRequests: 3,
};

@Injectable()
export class CircuitBreakerService implements OnModuleInit {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private stateCache: Map<string, CircuitBreakerState> = new Map();

  constructor(
    @InjectRepository(CircuitBreakerState)
    private readonly stateRepo: Repository<CircuitBreakerState>,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {
    // Don't call loadStates() here - TypeORM metadata may not be ready
  }

  /**
   * NestJS lifecycle hook - called after all modules are initialized
   */
  async onModuleInit(): Promise<void> {
    await this.loadStates();
  }

  /**
   * Load all circuit breaker states into cache
   */
  private async loadStates(): Promise<void> {
    try {
      const states = await this.stateRepo.find();
      for (const state of states) {
        this.stateCache.set(state.providerId, state);
      }
      this.logger.log(`Loaded ${states.length} circuit breaker states`);
    } catch (error) {
      this.logger.error('Failed to load circuit breaker states:', error);
    }
  }

  /**
   * Get or create circuit breaker state for a provider
   */
  async getState(providerId: string): Promise<CircuitBreakerState> {
    let state = this.stateCache.get(providerId);

    if (!state) {
      const found = await this.stateRepo.findOne({ where: { providerId } });
      state = found || undefined;

      if (!state) {
        state = this.stateRepo.create({
          providerId,
          state: CircuitState.CLOSED,
          ...DEFAULT_CONFIG,
          stateHistory: [],
        });
        state = await this.stateRepo.save(state);
      }

      this.stateCache.set(providerId, state);
    }

    return state;
  }

  /**
   * Check if requests are allowed for this provider
   */
  async canExecute(providerId: string): Promise<boolean> {
    const state = await this.getState(providerId);

    switch (state.state) {
      case CircuitState.CLOSED:
        return true;

      case CircuitState.OPEN:
        // Check if timeout has passed
        if (state.nextRetryAt && new Date() >= state.nextRetryAt) {
          await this.transitionToHalfOpen(state);
          return true;
        }
        return false;

      case CircuitState.HALF_OPEN:
        // Allow limited requests in half-open state
        return state.halfOpenSuccessCount < state.halfOpenMaxRequests;

      default:
        return true;
    }
  }

  /**
   * Record a successful request
   */
  async recordSuccess(providerId: string): Promise<void> {
    const state = await this.getState(providerId);
    const now = new Date();

    state.lastSuccessAt = now;
    state.successCount++;

    if (state.state === CircuitState.HALF_OPEN) {
      state.halfOpenSuccessCount++;

      if (state.halfOpenSuccessCount >= state.successThreshold) {
        await this.transitionToClosed(state);
      }
    } else if (state.state === CircuitState.CLOSED) {
      // Reset failure count on success
      if (state.failureCount > 0) {
        state.failureCount = 0;
      }
    }

    await this.saveState(state);
  }

  /**
   * Record a failed request
   */
  async recordFailure(
    providerId: string,
    errorCode?: string,
    errorMessage?: string,
  ): Promise<void> {
    const state = await this.getState(providerId);
    const now = new Date();

    state.lastFailureAt = now;
    state.failureCount++;
    if (errorCode) {
      state.lastErrorCode = errorCode;
    }
    if (errorMessage) {
      state.lastErrorMessage = errorMessage;
    }

    if (state.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open goes back to open
      await this.transitionToOpen(state, 'Failure during half-open state');
    } else if (state.state === CircuitState.CLOSED) {
      if (state.failureCount >= state.failureThreshold) {
        await this.transitionToOpen(state, `Failure threshold (${state.failureThreshold}) reached`);
      }
    }

    await this.saveState(state);
  }

  /**
   * Transition to OPEN state
   */
  private async transitionToOpen(state: CircuitBreakerState, reason: string): Promise<void> {
    const previousState = state.state;
    const now = new Date();

    state.state = CircuitState.OPEN;
    state.openedAt = now;
    state.nextRetryAt = new Date(now.getTime() + state.timeoutMs);

    state.stateHistory = state.stateHistory || [];
    state.stateHistory.push({
      fromState: previousState,
      toState: CircuitState.OPEN,
      timestamp: now,
      reason,
      failureCount: state.failureCount,
    });

    // Keep only last 50 history entries
    if (state.stateHistory.length > 50) {
      state.stateHistory = state.stateHistory.slice(-50);
    }

    this.logger.warn(`Circuit OPENED for provider ${state.providerId}: ${reason}`);

    // Emit event
    this.eventEmitter.emit('circuit.opened', {
      providerId: state.providerId,
      reason,
      failureCount: state.failureCount,
      nextRetryAt: state.nextRetryAt,
    });

    // Send notification
    await this.kafkaProducer.emit('notifications.internal', state.providerId, {
      type: 'CIRCUIT_BREAKER_OPENED',
      title: 'Payment Provider Circuit Opened',
      message: `Circuit breaker opened for provider ${state.providerId}: ${reason}`,
      data: {
        providerId: state.providerId,
        failureCount: state.failureCount,
        lastError: state.lastErrorMessage,
        nextRetryAt: state.nextRetryAt?.toISOString(),
      },
      priority: 'high',
      timestamp: now.toISOString(),
    });
  }

  /**
   * Transition to HALF_OPEN state
   */
  private async transitionToHalfOpen(state: CircuitBreakerState): Promise<void> {
    const previousState = state.state;
    const now = new Date();

    state.state = CircuitState.HALF_OPEN;
    state.halfOpenedAt = now;
    state.halfOpenSuccessCount = 0;

    state.stateHistory = state.stateHistory || [];
    state.stateHistory.push({
      fromState: previousState,
      toState: CircuitState.HALF_OPEN,
      timestamp: now,
      reason: 'Timeout expired, testing recovery',
    });

    this.logger.log(`Circuit HALF-OPEN for provider ${state.providerId}`);

    this.eventEmitter.emit('circuit.half_open', {
      providerId: state.providerId,
    });

    await this.saveState(state);
  }

  /**
   * Transition to CLOSED state
   */
  private async transitionToClosed(state: CircuitBreakerState): Promise<void> {
    const previousState = state.state;
    const now = new Date();

    state.state = CircuitState.CLOSED;
    state.closedAt = now;
    state.failureCount = 0;
    state.halfOpenSuccessCount = 0;

    state.stateHistory = state.stateHistory || [];
    state.stateHistory.push({
      fromState: previousState,
      toState: CircuitState.CLOSED,
      timestamp: now,
      reason: 'Recovery successful',
    });

    this.logger.log(`Circuit CLOSED for provider ${state.providerId} - recovered`);

    this.eventEmitter.emit('circuit.closed', {
      providerId: state.providerId,
    });

    // Send recovery notification
    await this.kafkaProducer.emit('notifications.internal', state.providerId, {
      type: 'CIRCUIT_BREAKER_RECOVERED',
      title: 'Payment Provider Recovered',
      message: `Circuit breaker closed for provider ${state.providerId} - provider has recovered`,
      data: {
        providerId: state.providerId,
        recoveredAt: now.toISOString(),
      },
      priority: 'medium',
      timestamp: now.toISOString(),
    });

    await this.saveState(state);
  }

  /**
   * Force close a circuit (manual override)
   */
  async forceClose(providerId: string): Promise<CircuitBreakerState> {
    const state = await this.getState(providerId);

    if (state.state !== CircuitState.CLOSED) {
      const previousState = state.state;
      state.state = CircuitState.CLOSED;
      state.closedAt = new Date();
      state.failureCount = 0;
      state.halfOpenSuccessCount = 0;

      state.stateHistory = state.stateHistory || [];
      state.stateHistory.push({
        fromState: previousState,
        toState: CircuitState.CLOSED,
        timestamp: new Date(),
        reason: 'Manual override - force closed',
      });

      await this.saveState(state);

      this.logger.log(`Circuit force-closed for provider ${providerId}`);
    }

    return state;
  }

  /**
   * Force open a circuit (manual override)
   */
  async forceOpen(providerId: string, reason: string): Promise<CircuitBreakerState> {
    const state = await this.getState(providerId);

    if (state.state !== CircuitState.OPEN) {
      await this.transitionToOpen(state, `Manual override: ${reason}`);
      await this.saveState(state);
    }

    return state;
  }

  /**
   * Update circuit breaker configuration
   */
  async updateConfig(
    providerId: string,
    config: Partial<CircuitBreakerConfig>,
  ): Promise<CircuitBreakerState> {
    const state = await this.getState(providerId);

    if (config.failureThreshold !== undefined) {
      state.failureThreshold = config.failureThreshold;
    }
    if (config.successThreshold !== undefined) {
      state.successThreshold = config.successThreshold;
    }
    if (config.timeoutMs !== undefined) {
      state.timeoutMs = config.timeoutMs;
    }
    if (config.halfOpenMaxRequests !== undefined) {
      state.halfOpenMaxRequests = config.halfOpenMaxRequests;
    }

    return this.saveState(state);
  }

  /**
   * Get all circuit breaker states
   */
  async getAllStates(): Promise<CircuitBreakerState[]> {
    return this.stateRepo.find({
      order: { state: 'ASC', updatedAt: 'DESC' },
    });
  }

  /**
   * Save state to database and cache
   */
  private async saveState(state: CircuitBreakerState): Promise<CircuitBreakerState> {
    const saved = await this.stateRepo.save(state);
    this.stateCache.set(state.providerId, saved);
    return saved;
  }
}
