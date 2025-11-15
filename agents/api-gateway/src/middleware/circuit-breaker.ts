import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { RedisClient } from '../services/redis';

export enum CircuitState {
  CLOSED = 'CLOSED',
  OPEN = 'OPEN',
  HALF_OPEN = 'HALF_OPEN',
}

export interface CircuitBreakerOptions {
  failureThreshold: number; // Number of failures before opening
  successThreshold: number; // Number of successes to close from half-open
  timeout: number; // Time in ms to wait before trying again (half-open)
  windowSize: number; // Time window in ms to track failures
  onStateChange?: (serviceName: string, oldState: CircuitState, newState: CircuitState) => void;
}

const defaultOptions: CircuitBreakerOptions = {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 60000, // 60 seconds
  windowSize: 120000, // 2 minutes
};

interface CircuitStats {
  state: CircuitState;
  failures: number;
  successes: number;
  lastFailureTime: number;
  nextAttemptTime: number;
}

/**
 * Circuit Breaker Pattern Implementation
 * Prevents cascading failures by stopping requests to failing services
 */
export class CircuitBreaker {
  private circuits: Map<string, CircuitStats> = new Map();
  private options: CircuitBreakerOptions;
  private redisClient?: RedisClient;

  constructor(options: Partial<CircuitBreakerOptions> = {}, redisClient?: RedisClient) {
    this.options = { ...defaultOptions, ...options };
    this.redisClient = redisClient;
  }

  /**
   * Middleware factory for protecting routes
   */
  protect(serviceName: string) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      const circuit = await this.getCircuit(serviceName);

      // Check if circuit is open
      if (circuit.state === CircuitState.OPEN) {
        const now = Date.now();

        // Check if timeout has passed
        if (now < circuit.nextAttemptTime) {
          logger.warn('Circuit breaker is OPEN', {
            serviceName,
            nextAttemptIn: circuit.nextAttemptTime - now,
          });

          res.status(503).json({
            error: 'Service Temporarily Unavailable',
            message: `Service ${serviceName} is currently unavailable. Please try again later.`,
            retryAfter: Math.ceil((circuit.nextAttemptTime - now) / 1000),
          });
          return;
        }

        // Transition to half-open
        await this.transitionState(serviceName, CircuitState.HALF_OPEN);
      }

      // Track the response
      const originalJson = res.json.bind(res);
      const originalSend = res.send.bind(res);

      const recordResult = async (statusCode: number) => {
        if (statusCode >= 500) {
          await this.recordFailure(serviceName);
        } else {
          await this.recordSuccess(serviceName);
        }
      };

      res.json = (body: any): Response => {
        recordResult(res.statusCode);
        return originalJson(body);
      };

      res.send = (body: any): Response => {
        recordResult(res.statusCode);
        return originalSend(body);
      };

      // Handle errors
      res.on('error', async () => {
        await this.recordFailure(serviceName);
      });

      next();
    };
  }

  /**
   * Execute a function with circuit breaker protection
   */
  async execute<T>(serviceName: string, fn: () => Promise<T>): Promise<T> {
    const circuit = await this.getCircuit(serviceName);

    // Check if circuit is open
    if (circuit.state === CircuitState.OPEN) {
      const now = Date.now();

      if (now < circuit.nextAttemptTime) {
        throw new Error(`Circuit breaker is OPEN for ${serviceName}`);
      }

      // Transition to half-open
      await this.transitionState(serviceName, CircuitState.HALF_OPEN);
    }

    try {
      const result = await fn();
      await this.recordSuccess(serviceName);
      return result;
    } catch (error) {
      await this.recordFailure(serviceName);
      throw error;
    }
  }

  private async getCircuit(serviceName: string): Promise<CircuitStats> {
    // Try to get from Redis first (for distributed systems)
    if (this.redisClient) {
      try {
        const cached = await this.redisClient.get(`circuit:${serviceName}`);
        if (cached) {
          return JSON.parse(cached);
        }
      } catch (error) {
        logger.warn('Failed to get circuit state from Redis', error);
      }
    }

    // Fallback to local state
    if (!this.circuits.has(serviceName)) {
      this.circuits.set(serviceName, {
        state: CircuitState.CLOSED,
        failures: 0,
        successes: 0,
        lastFailureTime: 0,
        nextAttemptTime: 0,
      });
    }

    return this.circuits.get(serviceName)!;
  }

  private async saveCircuit(serviceName: string, stats: CircuitStats): Promise<void> {
    this.circuits.set(serviceName, stats);

    // Save to Redis for distributed systems
    if (this.redisClient) {
      try {
        await this.redisClient.set(
          `circuit:${serviceName}`,
          JSON.stringify(stats),
          this.options.windowSize / 1000
        );
      } catch (error) {
        logger.warn('Failed to save circuit state to Redis', error);
      }
    }
  }

  private async recordFailure(serviceName: string): Promise<void> {
    const circuit = await this.getCircuit(serviceName);
    const now = Date.now();

    // Reset if outside window
    if (now - circuit.lastFailureTime > this.options.windowSize) {
      circuit.failures = 0;
      circuit.successes = 0;
    }

    circuit.failures++;
    circuit.lastFailureTime = now;
    circuit.successes = 0; // Reset successes on failure

    logger.warn('Circuit breaker recorded failure', {
      serviceName,
      failures: circuit.failures,
      threshold: this.options.failureThreshold,
    });

    // Check if we should open the circuit
    if (
      circuit.state === CircuitState.CLOSED &&
      circuit.failures >= this.options.failureThreshold
    ) {
      await this.transitionState(serviceName, CircuitState.OPEN);
      circuit.nextAttemptTime = now + this.options.timeout;
    } else if (circuit.state === CircuitState.HALF_OPEN) {
      // Any failure in half-open state reopens the circuit
      await this.transitionState(serviceName, CircuitState.OPEN);
      circuit.nextAttemptTime = now + this.options.timeout;
    }

    await this.saveCircuit(serviceName, circuit);
  }

  private async recordSuccess(serviceName: string): Promise<void> {
    const circuit = await this.getCircuit(serviceName);

    if (circuit.state === CircuitState.HALF_OPEN) {
      circuit.successes++;

      logger.info('Circuit breaker recorded success in HALF_OPEN', {
        serviceName,
        successes: circuit.successes,
        threshold: this.options.successThreshold,
      });

      // Check if we should close the circuit
      if (circuit.successes >= this.options.successThreshold) {
        await this.transitionState(serviceName, CircuitState.CLOSED);
        circuit.failures = 0;
        circuit.successes = 0;
      }
    } else if (circuit.state === CircuitState.CLOSED) {
      // Reset failure count on success
      const now = Date.now();
      if (now - circuit.lastFailureTime > this.options.windowSize) {
        circuit.failures = 0;
      }
    }

    await this.saveCircuit(serviceName, circuit);
  }

  private async transitionState(
    serviceName: string,
    newState: CircuitState
  ): Promise<void> {
    const circuit = await this.getCircuit(serviceName);
    const oldState = circuit.state;

    if (oldState === newState) {
      return;
    }

    circuit.state = newState;
    await this.saveCircuit(serviceName, circuit);

    logger.warn('Circuit breaker state changed', {
      serviceName,
      oldState,
      newState,
    });

    // Call state change callback
    if (this.options.onStateChange) {
      this.options.onStateChange(serviceName, oldState, newState);
    }
  }

  /**
   * Get current state of a circuit
   */
  async getState(serviceName: string): Promise<CircuitState> {
    const circuit = await this.getCircuit(serviceName);
    return circuit.state;
  }

  /**
   * Get statistics for a circuit
   */
  async getStats(serviceName: string): Promise<CircuitStats> {
    return this.getCircuit(serviceName);
  }

  /**
   * Manually reset a circuit to CLOSED state
   */
  async reset(serviceName: string): Promise<void> {
    const circuit = await this.getCircuit(serviceName);
    circuit.state = CircuitState.CLOSED;
    circuit.failures = 0;
    circuit.successes = 0;
    circuit.lastFailureTime = 0;
    circuit.nextAttemptTime = 0;
    await this.saveCircuit(serviceName, circuit);

    logger.info('Circuit breaker manually reset', { serviceName });
  }

  /**
   * Get all circuit states (for monitoring)
   */
  getAllStates(): Map<string, CircuitStats> {
    return new Map(this.circuits);
  }
}
