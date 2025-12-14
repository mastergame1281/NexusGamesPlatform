import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RoutingEngineService } from './routing-engine.service';
import { PaymentProvider, ProviderStatus } from '@modules/providers/entities/provider.entity';
import { RoutingRule, RuleConditionType, RuleAction } from '../entities/routing-rule.entity';
import { RoutingDecision } from '../entities/routing-decision.entity';
import { HealthMetricsService } from '@modules/provider-health/services/health-metrics.service';
import { CircuitBreakerService } from '@modules/provider-health/services/circuit-breaker.service';
import { CircuitState } from '@modules/provider-health/entities/circuit-breaker-state.entity';

describe('RoutingEngineService', () => {
  let service: RoutingEngineService;
  let providerRepo: Repository<PaymentProvider>;
  let ruleRepo: Repository<RoutingRule>;
  let decisionRepo: Repository<RoutingDecision>;
  let healthMetrics: HealthMetricsService;
  let circuitBreaker: CircuitBreakerService;

  const mockProviders: Partial<PaymentProvider>[] = [
    {
      id: 'provider-1',
      code: 'stripe',
      name: 'Stripe',
      status: ProviderStatus.ACTIVE,
      isActive: true,
      supportedCurrencies: ['USD', 'EUR'],
      supportedCountries: ['US', 'UK'],
      supportedMethods: ['card'],
      minDepositAmount: '10',
      maxDepositAmount: '10000',
      depositFeePercent: '2.9',
      depositFeeFixed: '0.30',
      priority: 1,
      successRate: '98.5',
      avgProcessingTime: 2000,
    },
    {
      id: 'provider-2',
      code: 'paypal',
      name: 'PayPal',
      status: ProviderStatus.ACTIVE,
      isActive: true,
      supportedCurrencies: ['USD', 'EUR'],
      supportedCountries: ['US', 'UK'],
      supportedMethods: ['ewallet'],
      minDepositAmount: '5',
      maxDepositAmount: '5000',
      depositFeePercent: '3.5',
      depositFeeFixed: '0.50',
      priority: 2,
      successRate: '97.2',
      avgProcessingTime: 3000,
    },
  ];

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoutingEngineService,
        {
          provide: getRepositoryToken(PaymentProvider),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(RoutingRule),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(RoutingDecision),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: HealthMetricsService,
          useValue: {
            getProviderHealth: jest.fn(),
          },
        },
        {
          provide: CircuitBreakerService,
          useValue: {
            getState: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<RoutingEngineService>(RoutingEngineService);
    providerRepo = module.get<Repository<PaymentProvider>>(
      getRepositoryToken(PaymentProvider),
    );
    ruleRepo = module.get<Repository<RoutingRule>>(
      getRepositoryToken(RoutingRule),
    );
    decisionRepo = module.get<Repository<RoutingDecision>>(
      getRepositoryToken(RoutingDecision),
    );
    healthMetrics = module.get<HealthMetricsService>(HealthMetricsService);
    circuitBreaker = module.get<CircuitBreakerService>(CircuitBreakerService);
  });

  describe('selectProvider', () => {
    it('should select provider with highest success rate', async () => {
      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.CLOSED,
      } as any);
      jest.spyOn(healthMetrics, 'getProviderHealth').mockResolvedValue(null);
      jest.spyOn(decisionRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(decisionRepo, 'save').mockResolvedValue({} as any);

      const result = await service.selectProvider({
        amount: 100,
        currency: 'USD',
        country: 'US',
        paymentMethod: 'card',
        tenantId: 'tenant-1',
        playerId: 'player-1',
        transactionId: 'tx-1',
        transactionType: 'deposit',
      });

      expect(result.provider).toBe('stripe');
      expect(result.successRate).toBeGreaterThan(97);
    });

    it('should exclude providers with OPEN circuit breaker', async () => {
      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(circuitBreaker, 'getState').mockImplementation(async (id) => {
        if (id === 'provider-1') {
          return { state: CircuitState.OPEN } as any;
        }
        return { state: CircuitState.CLOSED } as any;
      });
      jest.spyOn(healthMetrics, 'getProviderHealth').mockResolvedValue(null);
      jest.spyOn(decisionRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(decisionRepo, 'save').mockResolvedValue({} as any);

      const result = await service.selectProvider({
        amount: 100,
        currency: 'USD',
        country: 'US',
        paymentMethod: 'ewallet',
        tenantId: 'tenant-1',
        playerId: 'player-1',
        transactionId: 'tx-1',
        transactionType: 'deposit',
      });

      expect(result.provider).toBe('paypal');
    });

    it('should throw error when no eligible providers found', async () => {
      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.OPEN,
      } as any);

      await expect(
        service.selectProvider({
          amount: 100,
          currency: 'USD',
          country: 'US',
          paymentMethod: 'card',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          transactionId: 'tx-1',
          transactionType: 'deposit',
        }),
      ).rejects.toThrow('No eligible providers found');
    });

    it('should apply routing rules correctly', async () => {
      const mockRule: Partial<RoutingRule> = {
        id: 'rule-1',
        tenantId: 'tenant-1',
        name: 'Prefer PayPal for high amounts',
        isEnabled: true,
        priority: 100,
        conditionType: RuleConditionType.AMOUNT_RANGE,
        conditionConfig: { minAmount: 500 },
        action: RuleAction.PREFER_PROVIDER,
        actionConfig: { preferredProvider: 'paypal' },
        appliesToDeposit: true,
        appliesToWithdrawal: false,
      };

      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([mockRule as RoutingRule]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.CLOSED,
      } as any);
      jest.spyOn(healthMetrics, 'getProviderHealth').mockResolvedValue(null);
      jest.spyOn(decisionRepo, 'create').mockReturnValue({} as any);
      jest.spyOn(decisionRepo, 'save').mockResolvedValue({} as any);

      const result = await service.selectProvider({
        amount: 1000,
        currency: 'USD',
        country: 'US',
        paymentMethod: 'ewallet',
        tenantId: 'tenant-1',
        playerId: 'player-1',
        transactionId: 'tx-1',
        transactionType: 'deposit',
      });

      expect(result.provider).toBe('paypal');
    });

    it('should filter providers by currency support', async () => {
      const mockProvider: Partial<PaymentProvider> = {
        ...mockProviders[0],
        supportedCurrencies: ['EUR'],
      };

      jest.spyOn(providerRepo, 'find').mockResolvedValue([mockProvider as PaymentProvider]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.CLOSED,
      } as any);

      await expect(
        service.selectProvider({
          amount: 100,
          currency: 'USD',
          country: 'US',
          paymentMethod: 'card',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          transactionId: 'tx-1',
          transactionType: 'deposit',
        }),
      ).rejects.toThrow('No eligible providers found');
    });

    it('should filter providers by amount limits', async () => {
      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.CLOSED,
      } as any);

      await expect(
        service.selectProvider({
          amount: 50000,
          currency: 'USD',
          country: 'US',
          paymentMethod: 'card',
          tenantId: 'tenant-1',
          playerId: 'player-1',
          transactionId: 'tx-1',
          transactionType: 'deposit',
        }),
      ).rejects.toThrow('No eligible providers found');
    });

    it('should save routing decision for audit', async () => {
      jest.spyOn(providerRepo, 'find').mockResolvedValue(mockProviders as PaymentProvider[]);
      jest.spyOn(ruleRepo, 'find').mockResolvedValue([]);
      jest.spyOn(circuitBreaker, 'getState').mockResolvedValue({
        state: CircuitState.CLOSED,
      } as any);
      jest.spyOn(healthMetrics, 'getProviderHealth').mockResolvedValue(null);

      const createSpy = jest.spyOn(decisionRepo, 'create').mockReturnValue({} as any);
      const saveSpy = jest.spyOn(decisionRepo, 'save').mockResolvedValue({} as any);

      await service.selectProvider({
        amount: 100,
        currency: 'USD',
        country: 'US',
        paymentMethod: 'card',
        tenantId: 'tenant-1',
        playerId: 'player-1',
        transactionId: 'tx-1',
        transactionType: 'deposit',
      });

      expect(createSpy).toHaveBeenCalled();
      expect(saveSpy).toHaveBeenCalled();
    });
  });

  describe('getRoutingDecisions', () => {
    it('should retrieve routing decisions for tenant', async () => {
      const mockDecisions = [{ id: 'decision-1' }, { id: 'decision-2' }];
      jest.spyOn(decisionRepo, 'find').mockResolvedValue(mockDecisions as any);

      const result = await service.getRoutingDecisions('tenant-1', 50);

      expect(result).toEqual(mockDecisions);
      expect(decisionRepo.find).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-1' },
        order: { createdAt: 'DESC' },
        take: 50,
      });
    });
  });
});
