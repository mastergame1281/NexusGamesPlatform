import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FailoverService } from './failover.service';
import { OrchestrationState, OrchestrationStatus } from '../entities/orchestration-state.entity';
import { CircuitBreakerService } from '@modules/provider-health/services/circuit-breaker.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';

describe('FailoverService', () => {
  let service: FailoverService;
  let stateRepo: Repository<OrchestrationState>;
  let circuitBreaker: CircuitBreakerService;
  let kafkaProducer: KafkaProducerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FailoverService,
        {
          provide: getRepositoryToken(OrchestrationState),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: CircuitBreakerService,
          useValue: {
            canExecute: jest.fn(),
            recordSuccess: jest.fn(),
            recordFailure: jest.fn(),
          },
        },
        {
          provide: KafkaProducerService,
          useValue: {
            emit: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<FailoverService>(FailoverService);
    stateRepo = module.get<Repository<OrchestrationState>>(
      getRepositoryToken(OrchestrationState),
    );
    circuitBreaker = module.get<CircuitBreakerService>(CircuitBreakerService);
    kafkaProducer = module.get<KafkaProducerService>(KafkaProducerService);
  });

  describe('executeWithFailover', () => {
    it('should execute operation successfully on first attempt', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');
      const mockState = {
        id: 'state-1',
        transactionId: 'tx-1',
        attemptCount: 0,
        addStateTransition: jest.fn(),
        canFallback: jest.fn().mockReturnValue(false),
        startedAt: new Date(),
      };

      jest.spyOn(stateRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(stateRepo, 'create').mockReturnValue(mockState as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue(mockState as any);
      jest.spyOn(circuitBreaker, 'canExecute').mockResolvedValue(true);
      jest.spyOn(circuitBreaker, 'recordSuccess').mockResolvedValue(undefined);

      const result = await service.executeWithFailover(
        mockOperation,
        {
          transactionId: 'tx-1',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          currentProvider: 'provider-1',
          attemptNumber: 0,
          error: null,
        },
        ['provider-2', 'provider-3'],
      );

      expect(result).toBe('success');
      expect(mockOperation).toHaveBeenCalledTimes(1);
      expect(circuitBreaker.recordSuccess).toHaveBeenCalledWith('provider-1');
    });

    it('should retry on retryable error', async () => {
      let attemptCount = 0;
      const mockOperation = jest.fn().mockImplementation(() => {
        attemptCount++;
        if (attemptCount < 3) {
          const error: any = new Error('Timeout');
          error.code = 'TIMEOUT';
          throw error;
        }
        return Promise.resolve('success');
      });

      const mockState = {
        id: 'state-1',
        transactionId: 'tx-1',
        attemptCount: 0,
        addStateTransition: jest.fn(),
        canFallback: jest.fn().mockReturnValue(false),
        startedAt: new Date(),
        lastError: null,
      };

      jest.spyOn(stateRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(stateRepo, 'create').mockReturnValue(mockState as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue(mockState as any);
      jest.spyOn(circuitBreaker, 'canExecute').mockResolvedValue(true);
      jest.spyOn(circuitBreaker, 'recordSuccess').mockResolvedValue(undefined);
      jest.spyOn(circuitBreaker, 'recordFailure').mockResolvedValue(undefined);
      jest.spyOn(kafkaProducer, 'emit').mockResolvedValue(undefined);

      const result = await service.executeWithFailover(
        mockOperation,
        {
          transactionId: 'tx-1',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          currentProvider: 'provider-1',
          attemptNumber: 0,
          error: null,
        },
        ['provider-2'],
        { maxRetries: 3, retryDelayMs: 10, backoffMultiplier: 1, retryableErrors: ['TIMEOUT'] },
      );

      expect(result).toBe('success');
      expect(mockOperation).toHaveBeenCalledTimes(3);
      expect(circuitBreaker.recordFailure).toHaveBeenCalledTimes(2);
    }, 10000);

    it('should fallback to next provider after retries exhausted', async () => {
      const mockOperation = jest.fn().mockImplementation(() => {
        const error: any = new Error('Provider Error');
        error.code = 'TIMEOUT';
        throw error;
      });

      const mockState = {
        id: 'state-1',
        transactionId: 'tx-1',
        attemptCount: 0,
        fallbackChain: ['provider-1', 'provider-2'],
        currentFallbackIndex: 0,
        providersTried: [],
        currentProvider: 'provider-1',
        addStateTransition: jest.fn(),
        canFallback: jest.fn().mockReturnValue(true),
        getNextFallbackProvider: jest.fn().mockReturnValue('provider-2'),
        startedAt: new Date(),
        lastError: null,
      };

      jest.spyOn(stateRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(stateRepo, 'create').mockReturnValue(mockState as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue(mockState as any);
      jest.spyOn(circuitBreaker, 'canExecute').mockResolvedValue(true);
      jest.spyOn(circuitBreaker, 'recordFailure').mockResolvedValue(undefined);
      jest.spyOn(kafkaProducer, 'emit').mockResolvedValue(undefined);

      await expect(
        service.executeWithFailover(
          mockOperation,
          {
            transactionId: 'tx-1',
            tenantId: 'tenant-1',
            playerId: 'player-1',
            currentProvider: 'provider-1',
            attemptNumber: 0,
            error: null,
          },
          ['provider-2'],
          { maxRetries: 2, retryDelayMs: 10, backoffMultiplier: 1, retryableErrors: ['TIMEOUT'] },
        ),
      ).rejects.toThrow();

      expect(kafkaProducer.emit).toHaveBeenCalledWith(
        'payments.failover',
        'tx-1',
        expect.any(Object),
      );
    }, 10000);

    it('should not retry on non-retryable error', async () => {
      const mockOperation = jest.fn().mockImplementation(() => {
        const error: any = new Error('Invalid Request');
        error.code = 'INVALID_REQUEST';
        throw error;
      });

      const mockState = {
        id: 'state-1',
        transactionId: 'tx-1',
        attemptCount: 0,
        addStateTransition: jest.fn(),
        canFallback: jest.fn().mockReturnValue(false),
        startedAt: new Date(),
        lastError: null,
      };

      jest.spyOn(stateRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(stateRepo, 'create').mockReturnValue(mockState as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue(mockState as any);
      jest.spyOn(circuitBreaker, 'canExecute').mockResolvedValue(true);
      jest.spyOn(circuitBreaker, 'recordFailure').mockResolvedValue(undefined);

      await expect(
        service.executeWithFailover(
          mockOperation,
          {
            transactionId: 'tx-1',
            tenantId: 'tenant-1',
            playerId: 'player-1',
            currentProvider: 'provider-1',
            attemptNumber: 0,
            error: null,
          },
          [],
        ),
      ).rejects.toThrow('Invalid Request');

      expect(mockOperation).toHaveBeenCalledTimes(1);
    });

    it('should respect circuit breaker OPEN state', async () => {
      const mockOperation = jest.fn().mockResolvedValue('success');
      const mockState = {
        id: 'state-1',
        transactionId: 'tx-1',
        attemptCount: 0,
        addStateTransition: jest.fn(),
        canFallback: jest.fn().mockReturnValue(false),
        startedAt: new Date(),
        lastError: null,
      };

      jest.spyOn(stateRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(stateRepo, 'create').mockReturnValue(mockState as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue(mockState as any);
      jest.spyOn(circuitBreaker, 'canExecute').mockResolvedValue(false);
      jest.spyOn(circuitBreaker, 'recordFailure').mockResolvedValue(undefined);

      await expect(
        service.executeWithFailover(
          mockOperation,
          {
            transactionId: 'tx-1',
            tenantId: 'tenant-1',
            playerId: 'player-1',
            currentProvider: 'provider-1',
            attemptNumber: 0,
            error: null,
          },
          [],
        ),
      ).rejects.toThrow('Circuit breaker OPEN');

      expect(mockOperation).not.toHaveBeenCalled();
    });
  });

  describe('recoverStuckTransactions', () => {
    it('should mark stuck transactions for manual intervention', async () => {
      const thirtyOneMinutesAgo = new Date(Date.now() - 31 * 60 * 1000);
      const mockStuckTransactions = [
        {
          id: 'state-1',
          transactionId: 'tx-1',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          status: OrchestrationStatus.EXECUTING,
          updatedAt: thirtyOneMinutesAgo,
          canRecover: true,
          requiresManualIntervention: false,
        },
      ];

      jest.spyOn(stateRepo, 'find').mockResolvedValue(mockStuckTransactions as any);
      jest.spyOn(stateRepo, 'save').mockResolvedValue({} as any);
      jest.spyOn(kafkaProducer, 'emit').mockResolvedValue(undefined);

      const result = await service.recoverStuckTransactions();

      expect(result).toBe(1);
      expect(stateRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          requiresManualIntervention: true,
          canRecover: false,
        }),
      );
      expect(kafkaProducer.emit).toHaveBeenCalledWith(
        'payments.manual_intervention_required',
        'tx-1',
        expect.any(Object),
      );
    });
  });
});
