import { Injectable, Logger } from '@nestjs/common';

export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  successThreshold?: number;
  timeout?: number;
  volumeThreshold?: number;
  failureRateThreshold?: number;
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
    timeout: 30000,
    volumeThreshold: 10,
    failureRateThreshold: 50,
  };

  async execute<T>(
    circuitName: string,
    fn: () => Promise<T>,
    options: CircuitBreakerOptions = {},
  ): Promise<T> {
    const opts = { ...this.defaultOptions, ...options };
    const stats = this.getOrCreateCircuit(circuitName);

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

  getState(circuitName: string): CircuitState {
    const stats = this.circuits.get(circuitName);
    return stats?.state || CircuitState.CLOSED;
  }

  reset(circuitName: string): void {
    const stats = this.circuits.get(circuitName);
    if (stats) {
      stats.failures = 0;
      stats.successes = 0;
      stats.totalCalls = 0;
      this.transitionState(circuitName, CircuitState.CLOSED);
    }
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
      this.transitionState(circuitName, CircuitState.OPEN);
      return;
    }

    if (stats.state === CircuitState.CLOSED) {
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
