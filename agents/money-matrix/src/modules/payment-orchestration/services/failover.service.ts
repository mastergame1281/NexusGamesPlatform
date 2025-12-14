import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrchestrationState, OrchestrationStatus, StateTransitionEvent } from '../entities/orchestration-state.entity';
import { CircuitBreakerService } from '@modules/provider-health/services/circuit-breaker.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { RetryConfig, DEFAULT_RETRY_CONFIG } from '../types';

interface FailoverContext {
  transactionId: string;
  tenantId: string;
  playerId: string;
  error: PaymentError | null;
  currentProvider: string;
  attemptNumber: number;
}

interface PaymentError {
  code: string;
  message: string;
  retryable: boolean;
  provider: string;
}

@Injectable()
export class FailoverService {
  private readonly logger = new Logger(FailoverService.name);

  constructor(
    @InjectRepository(OrchestrationState)
    private readonly stateRepo: Repository<OrchestrationState>,
    private readonly circuitBreaker: CircuitBreakerService,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Execute operation with automatic retry and fallback
   */
  async executeWithFailover<T>(
    operation: () => Promise<T>,
    context: FailoverContext,
    fallbackProviders: string[],
    config: RetryConfig = DEFAULT_RETRY_CONFIG,
  ): Promise<T> {
    const state = await this.getOrCreateState(context);

    // Try current provider with retries
    try {
      return await this.executeWithRetry(operation, context, config, state);
    } catch (error) {
      this.logger.error(
        `All retry attempts failed for provider ${context.currentProvider}: ${error.message}`,
      );

      // Record circuit breaker failure
      await this.circuitBreaker.recordFailure(
        context.currentProvider,
        context.error?.code || 'UNKNOWN',
        context.error?.message || 'Unknown error',
      );

      // Attempt fallback if available
      if (state.canFallback()) {
        this.logger.warn(
          `Initiating fallback for transaction ${context.transactionId}`,
        );
        return await this.executeFailover(operation, context, state);
      }

      // No fallback available, mark as failed
      await this.markAsFailed(state, error);
      throw error;
    }
  }

  /**
   * Execute operation with retry logic
   */
  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    context: FailoverContext,
    config: RetryConfig,
    state: OrchestrationState,
  ): Promise<T> {
    let lastError: Error | undefined;
    let attempt = 0;

    while (attempt < config.maxRetries) {
      try {
        // Check if circuit breaker allows execution
        const canExecute = await this.circuitBreaker.canExecute(
          context.currentProvider,
        );

        if (!canExecute) {
          throw new Error(
            `Circuit breaker OPEN for provider ${context.currentProvider}`,
          );
        }

        // Update state
        state.attemptCount = attempt + 1;
        state.addStateTransition(
          StateTransitionEvent.EXECUTION_STARTED,
          OrchestrationStatus.EXECUTING,
          context.currentProvider,
          `Attempt ${attempt + 1} of ${config.maxRetries}`,
        );
        await this.stateRepo.save(state);

        // Execute operation
        const result = await operation();

        // Success! Record it
        await this.circuitBreaker.recordSuccess(context.currentProvider);

        state.addStateTransition(
          StateTransitionEvent.COMPLETED,
          OrchestrationStatus.COMPLETED,
          context.currentProvider,
          'Operation completed successfully',
        );
        state.completedAt = new Date();
        state.totalExecutionTimeMs = Date.now() - state.startedAt.getTime();
        await this.stateRepo.save(state);

        this.logger.log(
          `Transaction ${context.transactionId} completed successfully with ${context.currentProvider}`,
        );

        return result;
      } catch (error) {
        lastError = error;
        attempt++;

        const isRetryable = this.isRetryableError(error, config);

        // Record error in state
        state.lastError = {
          code: error.code || 'UNKNOWN_ERROR',
          message: error.message,
          provider: context.currentProvider,
          timestamp: new Date(),
          retryable: isRetryable,
        };
        state.addStateTransition(
          StateTransitionEvent.EXECUTION_FAILED,
          OrchestrationStatus.RETRYING,
          context.currentProvider,
          error.message,
        );
        await this.stateRepo.save(state);

        // Record failure for circuit breaker
        await this.circuitBreaker.recordFailure(
          context.currentProvider,
          error.code,
          error.message,
        );

        if (!isRetryable) {
          this.logger.error(
            `Non-retryable error for transaction ${context.transactionId}: ${error.message}`,
          );
          throw error;
        }

        if (attempt < config.maxRetries) {
          const delay = this.calculateBackoff(attempt, config);
          this.logger.warn(
            `Retry attempt ${attempt} failed, waiting ${delay}ms before retry ${attempt + 1}`,
          );

          // Emit retry event
          await this.kafkaProducer.emit('payments.retry', context.transactionId, {
            transactionId: context.transactionId,
            tenantId: context.tenantId,
            provider: context.currentProvider,
            attempt,
            maxAttempts: config.maxRetries,
            error: error.message,
            nextRetryIn: delay,
          });

          await this.sleep(delay);
        }
      }
    }

    throw lastError || new Error('Operation failed after all retries');
  }

  /**
   * Execute failover to next provider in chain
   */
  private async executeFailover<T>(
    operation: () => Promise<T>,
    context: FailoverContext,
    state: OrchestrationState,
  ): Promise<T> {
    const nextProvider = state.getNextFallbackProvider();

    if (!nextProvider) {
      throw new Error('No more fallback providers available');
    }

    this.logger.warn(
      `Falling back to provider ${nextProvider} for transaction ${context.transactionId}`,
    );

    // Update state
    state.addStateTransition(
      StateTransitionEvent.FALLBACK_INITIATED,
      OrchestrationStatus.FALLING_BACK,
      nextProvider,
      `Fallback from ${context.currentProvider} to ${nextProvider}`,
    );
    state.currentProvider = nextProvider;
    state.providersTried.push(context.currentProvider);
    state.attemptCount = 0; // Reset attempt count for new provider
    await this.stateRepo.save(state);

    // Emit failover event
    await this.kafkaProducer.emit('payments.failover', context.transactionId, {
      transactionId: context.transactionId,
      tenantId: context.tenantId,
      fromProvider: context.currentProvider,
      toProvider: nextProvider,
      reason: state.lastError?.message,
      providersRemaining: state.fallbackChain.length - state.currentFallbackIndex,
    });

    // Update context with new provider
    const fallbackContext: FailoverContext = {
      ...context,
      currentProvider: nextProvider,
      attemptNumber: 0,
    };

    // Retry with new provider
    return await this.executeWithRetry(
      operation,
      fallbackContext,
      DEFAULT_RETRY_CONFIG,
      state,
    );
  }

  /**
   * Determine if error is retryable
   */
  private isRetryableError(error: any, config: RetryConfig): boolean {
    if (!error.code) return false;

    return config.retryableErrors.some((retryableCode) =>
      error.code.includes(retryableCode),
    );
  }

  /**
   * Calculate exponential backoff delay
   */
  private calculateBackoff(attempt: number, config: RetryConfig): number {
    const baseDelay = config.retryDelayMs;
    const multiplier = Math.pow(config.backoffMultiplier, attempt);
    const jitter = Math.random() * 500; // Add jitter to prevent thundering herd

    return Math.min(baseDelay * multiplier + jitter, 30000); // Max 30 seconds
  }

  /**
   * Get or create orchestration state
   */
  private async getOrCreateState(
    context: FailoverContext,
  ): Promise<OrchestrationState> {
    let state = await this.stateRepo.findOne({
      where: { transactionId: context.transactionId, tenantId: context.tenantId },
    });

    if (!state) {
      state = this.stateRepo.create({
        transactionId: context.transactionId,
        tenantId: context.tenantId,
        playerId: context.playerId,
        status: OrchestrationStatus.INITIATED,
        currentProvider: context.currentProvider,
        attemptCount: 0,
        providersTried: [],
        startedAt: new Date(),
        stateHistory: [],
      });

      state.addStateTransition(
        StateTransitionEvent.INITIATED,
        OrchestrationStatus.INITIATED,
        context.currentProvider,
        'Orchestration initiated',
      );

      state = await this.stateRepo.save(state);
    }

    return state;
  }

  /**
   * Mark transaction as failed
   */
  private async markAsFailed(
    state: OrchestrationState,
    error: Error,
  ): Promise<void> {
    state.addStateTransition(
      StateTransitionEvent.FAILED,
      OrchestrationStatus.FAILED,
      state.currentProvider,
      'All providers and retries exhausted',
    );
    state.canRecover = false;
    state.completedAt = new Date();
    state.totalExecutionTimeMs = Date.now() - state.startedAt.getTime();

    await this.stateRepo.save(state);

    // Emit failure event
    await this.kafkaProducer.emit('payments.failed', state.transactionId, {
      transactionId: state.transactionId,
      tenantId: state.tenantId,
      playerId: state.playerId,
      providersTried: state.providersTried,
      lastError: state.lastError,
      totalAttempts: state.attemptCount,
      totalExecutionTimeMs: state.totalExecutionTimeMs,
    });

    this.logger.error(
      `Transaction ${state.transactionId} marked as failed after all retry and failover attempts`,
    );
  }

  /**
   * Update state with fallback chain
   */
  async setFallbackChain(
    transactionId: string,
    tenantId: string,
    fallbackProviders: string[],
  ): Promise<void> {
    const state = await this.stateRepo.findOne({
      where: { transactionId, tenantId },
    });

    if (state) {
      state.fallbackChain = fallbackProviders;
      await this.stateRepo.save(state);
    }
  }

  /**
   * Get orchestration state for transaction
   */
  async getState(transactionId: string, tenantId: string): Promise<OrchestrationState | null> {
    return this.stateRepo.findOne({ where: { transactionId, tenantId } });
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Recover stuck transactions
   */
  async recoverStuckTransactions(): Promise<number> {
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);

    const stuckTransactions = await this.stateRepo.find({
      where: [
        { status: OrchestrationStatus.EXECUTING },
        { status: OrchestrationStatus.RETRYING },
        { status: OrchestrationStatus.FALLING_BACK },
      ],
    });

    const toRecover = stuckTransactions.filter(
      (tx) => tx.updatedAt < thirtyMinutesAgo && tx.canRecover,
    );

    for (const state of toRecover) {
      state.requiresManualIntervention = true;
      state.canRecover = false;
      await this.stateRepo.save(state);

      await this.kafkaProducer.emit(
        'payments.manual_intervention_required',
        state.transactionId,
        {
          transactionId: state.transactionId,
          tenantId: state.tenantId,
          playerId: state.playerId,
          status: state.status,
          stuckSince: state.updatedAt,
          lastProvider: state.currentProvider,
        },
      );
    }

    this.logger.log(`Recovered ${toRecover.length} stuck transactions`);
    return toRecover.length;
  }
}
