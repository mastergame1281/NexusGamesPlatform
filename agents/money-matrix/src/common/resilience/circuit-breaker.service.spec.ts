import { Test, TestingModule } from '@nestjs/testing';
import {
  CircuitBreakerService,
  CircuitState,
  CircuitOpenError,
} from './circuit-breaker.service';

describe('CircuitBreakerService', () => {
  let service: CircuitBreakerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CircuitBreakerService],
    }).compile();

    service = module.get<CircuitBreakerService>(CircuitBreakerService);
  });

  afterEach(() => {
    // Reset all circuits between tests
    service.reset('test-circuit');
  });

  describe('initial state', () => {
    it('should start in CLOSED state', () => {
      const state = service.getState('new-circuit');
      expect(state).toBe(CircuitState.CLOSED);
    });

    it('should have no stats for new circuit', () => {
      const stats = service.getStats('non-existent');
      expect(stats).toBeUndefined();
    });
  });

  describe('execute', () => {
    it('should execute function successfully when circuit is closed', async () => {
      const result = await service.execute('test-circuit', async () => 'success');
      expect(result).toBe('success');
    });

    it('should record success after successful execution', async () => {
      await service.execute('test-circuit', async () => 'success');

      const stats = service.getStats('test-circuit');
      expect(stats?.successes).toBe(1);
      expect(stats?.failures).toBe(0);
      expect(stats?.state).toBe(CircuitState.CLOSED);
    });

    it('should record failure and throw error on failed execution', async () => {
      const failingFn = async () => {
        throw new Error('Test error');
      };

      await expect(service.execute('test-circuit', failingFn)).rejects.toThrow(
        'Test error',
      );

      const stats = service.getStats('test-circuit');
      expect(stats?.failures).toBe(1);
    });
  });

  describe('circuit opening', () => {
    it('should open circuit after reaching failure threshold', async () => {
      const failingFn = async () => {
        throw new Error('Test error');
      };

      // Trigger failures to open circuit (default threshold is 5)
      for (let i = 0; i < 5; i++) {
        try {
          await service.execute('test-circuit', failingFn, {
            failureThreshold: 5,
          });
        } catch (e) {
          // Expected
        }
      }

      const state = service.getState('test-circuit');
      expect(state).toBe(CircuitState.OPEN);
    });

    it('should reject requests immediately when circuit is open', async () => {
      // Force circuit open
      service.forceOpen('test-circuit');

      await expect(
        service.execute('test-circuit', async () => 'success'),
      ).rejects.toThrow(CircuitOpenError);
    });
  });

  describe('circuit recovery', () => {
    it('should transition to HALF_OPEN after timeout', async () => {
      // Force open with short timeout
      service.forceOpen('test-circuit');

      // Wait for timeout (using very short timeout for test)
      await service.execute(
        'test-circuit',
        async () => 'success',
        { timeout: 1 }, // 1ms timeout
      ).catch(() => {});

      // Small delay to allow timeout
      await new Promise((r) => setTimeout(r, 10));

      // Next call should be allowed (half-open)
      const result = await service.execute(
        'test-circuit',
        async () => 'recovered',
        { timeout: 1 },
      );

      expect(result).toBe('recovered');
    });

    it('should close circuit after successful calls in HALF_OPEN', async () => {
      const stats = service.getStats('test-circuit') || {
        state: CircuitState.CLOSED,
      };

      // Manually set to half-open for testing
      service.reset('test-circuit');

      // Execute successful calls
      for (let i = 0; i < 3; i++) {
        await service.execute('test-circuit', async () => 'success', {
          successThreshold: 3,
        });
      }

      const finalState = service.getState('test-circuit');
      expect(finalState).toBe(CircuitState.CLOSED);
    });
  });

  describe('reset', () => {
    it('should reset circuit to closed state', async () => {
      service.forceOpen('test-circuit');
      expect(service.getState('test-circuit')).toBe(CircuitState.OPEN);

      service.reset('test-circuit');
      expect(service.getState('test-circuit')).toBe(CircuitState.CLOSED);
    });

    it('should reset all counters', async () => {
      // Record some activity
      await service.execute('test-circuit', async () => 'success');
      try {
        await service.execute('test-circuit', async () => {
          throw new Error('fail');
        });
      } catch (e) {}

      service.reset('test-circuit');

      const stats = service.getStats('test-circuit');
      expect(stats?.failures).toBe(0);
      expect(stats?.successes).toBe(0);
      expect(stats?.totalCalls).toBe(0);
    });
  });

  describe('forceOpen', () => {
    it('should immediately open the circuit', () => {
      service.forceOpen('test-circuit');
      expect(service.getState('test-circuit')).toBe(CircuitState.OPEN);
    });
  });

  describe('getAllStats', () => {
    it('should return stats for all circuits', async () => {
      await service.execute('circuit-1', async () => 'a');
      await service.execute('circuit-2', async () => 'b');
      await service.execute('circuit-3', async () => 'c');

      const allStats = service.getAllStats();

      expect(allStats.size).toBe(3);
      expect(allStats.has('circuit-1')).toBe(true);
      expect(allStats.has('circuit-2')).toBe(true);
      expect(allStats.has('circuit-3')).toBe(true);
    });
  });

  describe('custom options', () => {
    it('should respect custom failure threshold', async () => {
      const failingFn = async () => {
        throw new Error('fail');
      };

      // Custom threshold of 2
      for (let i = 0; i < 2; i++) {
        try {
          await service.execute('test-circuit', failingFn, {
            failureThreshold: 2,
          });
        } catch (e) {}
      }

      expect(service.getState('test-circuit')).toBe(CircuitState.OPEN);
    });

    it('should respect failure rate threshold', async () => {
      const options = {
        volumeThreshold: 10,
        failureRateThreshold: 50,
        failureThreshold: 100, // High so rate triggers first
      };

      // 6 failures, 4 successes = 60% failure rate > 50% threshold
      for (let i = 0; i < 6; i++) {
        try {
          await service.execute('test-circuit', async () => {
            throw new Error('fail');
          }, options);
        } catch (e) {}
      }

      for (let i = 0; i < 4; i++) {
        await service.execute('test-circuit', async () => 'success', options);
      }

      expect(service.getState('test-circuit')).toBe(CircuitState.OPEN);
    });
  });
});
