import { Injectable, Logger } from '@nestjs/common';

export enum CircuitState {
  CLOSED = 'CLOSED',     // Normal operation
  OPEN = 'OPEN',         // Failing, reject requests
  HALF_OPEN = 'HALF_OPEN', // Testing if service recovered
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;      // Number of failures before opening
  successThreshold?: number;      // Number of successes in half-open to close
  timeout?: number;               // Time in ms before trying half-open
  volumeThreshold?: number;       // Minimum calls before calculating failure rate
  failureRateThreshold?: number;  // Percentage (0-100) of failures to open
}

interface CircuitStats {
  failures: number;
  successes: number;
  lastFailureTime: number;
  totalCalls: number;
  state: CircuitState;
  stateChangedAt: number;
}

@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly circuits = new Map<string, CircuitStats>();

  private readonly defaultOptions: Required<CircuitBreakerOptions> = {
    failureThreshold: 5,
    successThreshold: 3,
    timeout: 30000, // 30 seconds
    volumeThreshold: 10,
    failureRateThreshold: 50,
  };

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(
    circuitName: string,
    fn: () => Promise<T>,
    options: CircuitBreakerOptions = {},
  ): Promise<T> {
    const opts = { ...this.defaultOptions, ...options };
    const stats = this.getOrCreateCircuit(circuitName);

    // Check if circuit should transition from OPEN to HALF_OPEN
    if (stats.state === CircuitState.OPEN) {
      const timeSinceLastFailure = Date.now() - stats.lastFailureTime;

      if (timeSinceLastFailure >= opts.timeout) {
        this.transitionState(circuitName, CircuitState.HALF_OPEN);
      } else {
        throw new CircuitOpenError(
          `Circuit ${circuitName} is OPEN. Retry after ${opts.timeout - timeSinceLastFailure}ms`,
        );
      }
    }

    try {
      const result = await fn();
      this.recordSuccess(circuitName, opts);
      return result;
    } catch (error) {
      this.recordFailure(circuitName, opts);
      throw error;
    }
  }

  /**
   * Get circuit state
   */
  getState(circuitName: string): CircuitState {
    const stats = this.circuits.get(circuitName);
    return stats?.state || CircuitState.CLOSED;
  }

  /**
   * Get circuit statistics
   */
  getStats(circuitName: string): CircuitStats | undefined {
    return this.circuits.get(circuitName);
  }

  /**
   * Get all circuit statistics
   */
  getAllStats(): Map<string, CircuitStats> {
    return new Map(this.circuits);
  }

  /**
   * Reset a circuit to closed state
   */
  reset(circuitName: string): void {
    const stats = this.circuits.get(circuitName);
    if (stats) {
      stats.failures = 0;
      stats.successes = 0;
      stats.totalCalls = 0;
      this.transitionState(circuitName, CircuitState.CLOSED);
    }
  }

  /**
   * Force open a circuit (for manual intervention)
   */
  forceOpen(circuitName: string): void {
    this.getOrCreateCircuit(circuitName);
    this.transitionState(circuitName, CircuitState.OPEN);
    this.logger.warn(`Circuit ${circuitName} force opened`);
  }

  private getOrCreateCircuit(name: string): CircuitStats {
    if (!this.circuits.has(name)) {
      this.circuits.set(name, {
        failures: 0,
        successes: 0,
        lastFailureTime: 0,
        totalCalls: 0,
        state: CircuitState.CLOSED,
        stateChangedAt: Date.now(),
      });
    }
    return this.circuits.get(name)!;
  }

  private recordSuccess(
    circuitName: string,
    opts: Required<CircuitBreakerOptions>,
  ): void {
    const stats = this.getOrCreateCircuit(circuitName);
    stats.successes++;
    stats.totalCalls++;

    if (stats.state === CircuitState.HALF_OPEN) {
      if (stats.successes >= opts.successThreshold) {
        this.transitionState(circuitName, CircuitState.CLOSED);
        stats.failures = 0;
        stats.successes = 0;
      }
    }
  }

  private recordFailure(
    circuitName: string,
    opts: Required<CircuitBreakerOptions>,
  ): void {
    const stats = this.getOrCreateCircuit(circuitName);
    stats.failures++;
    stats.totalCalls++;
    stats.lastFailureTime = Date.now();

    if (stats.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open state opens the circuit
      this.transitionState(circuitName, CircuitState.OPEN);
      return;
    }

    if (stats.state === CircuitState.CLOSED) {
      // Check if we should open the circuit
      if (stats.totalCalls >= opts.volumeThreshold) {
        const failureRate = (stats.failures / stats.totalCalls) * 100;

        if (
          failureRate >= opts.failureRateThreshold ||
          stats.failures >= opts.failureThreshold
        ) {
          this.transitionState(circuitName, CircuitState.OPEN);
        }
      } else if (stats.failures >= opts.failureThreshold) {
        this.transitionState(circuitName, CircuitState.OPEN);
      }
    }
  }

  private transitionState(circuitName: string, newState: CircuitState): void {
    const stats = this.getOrCreateCircuit(circuitName);
    const oldState = stats.state;

    if (oldState !== newState) {
      stats.state = newState;
      stats.stateChangedAt = Date.now();

      this.logger.log(
        `Circuit ${circuitName} transitioned from ${oldState} to ${newState}`,
      );

      // Reset counters on state change
      if (newState === CircuitState.HALF_OPEN) {
        stats.successes = 0;
      }
    }
  }
}

export class CircuitOpenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CircuitOpenError';
  }
}
