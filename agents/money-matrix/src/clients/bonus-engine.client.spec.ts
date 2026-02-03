import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { of, throwError } from 'rxjs';
import { BonusEngineClient } from './bonus-engine.client';
import { CircuitBreakerService } from '../common/resilience/circuit-breaker.service';

describe('BonusEngineClient', () => {
  let client: BonusEngineClient;
  let httpService: jest.Mocked<HttpService>;
  let circuitBreaker: jest.Mocked<CircuitBreakerService>;

  beforeEach(async () => {
    const mockHttpService = {
      get: jest.fn(),
      post: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn().mockImplementation((key: string, defaultValue?: any) => {
        const config: Record<string, any> = {
          BONUS_ENGINE_URL: 'http://bonus-engine:3000',
          AUTH_SERVICE_API_KEY: 'test-api-key',
          BONUS_ENGINE_TIMEOUT: 5000,
        };
        return config[key] || defaultValue;
      }),
    };

    const mockCircuitBreaker = {
      execute: jest.fn().mockImplementation((name, fn) => fn()),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BonusEngineClient,
        { provide: HttpService, useValue: mockHttpService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: CircuitBreakerService, useValue: mockCircuitBreaker },
      ],
    }).compile();

    client = module.get<BonusEngineClient>(BonusEngineClient);
    httpService = module.get(HttpService);
    circuitBreaker = module.get(CircuitBreakerService);
  });

  describe('getPlayerWageringProgress', () => {
    it('should return wagering progress for player', async () => {
      const mockResponse = {
        data: {
          data: [
            {
              playerBonusId: 'pb-1',
              bonusId: 'bonus-1',
              bonusName: 'Welcome Bonus',
              wageringRequired: 1000,
              wageringCompleted: 500,
              remaining: 500,
              percentage: 50,
              status: 'WAGERING',
            },
          ],
        },
      };

      httpService.get.mockReturnValue(of(mockResponse) as any);

      const result = await client.getPlayerWageringProgress('player-123', 'tenant-456');

      expect(result).toHaveLength(1);
      expect(result[0].remaining).toBe(500);
      expect(httpService.get).toHaveBeenCalledWith(
        'http://bonus-engine:3000/api/v1/wagering/players/player-123',
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Internal-Api-Key': 'test-api-key',
            'X-Tenant-Id': 'tenant-456',
          }),
        }),
      );
    });

    it('should throw error when service unavailable (fail closed)', async () => {
      circuitBreaker.execute.mockRejectedValue(new Error('Service unavailable'));

      await expect(
        client.getPlayerWageringProgress('player-123', 'tenant-456'),
      ).rejects.toThrow('Unable to verify wagering requirements');
    });
  });

  describe('checkWageringRequirements', () => {
    it('should return hasIncompleteWagering true when remaining > 0', async () => {
      const mockResponse = {
        data: {
          data: [
            {
              playerBonusId: 'pb-1',
              bonusId: 'bonus-1',
              bonusName: 'Welcome Bonus',
              wageringRequired: 1000,
              wageringCompleted: 200,
              remaining: 800,
              percentage: 20,
              status: 'WAGERING',
            },
          ],
        },
      };

      httpService.get.mockReturnValue(of(mockResponse) as any);

      const result = await client.checkWageringRequirements('player-123', 'tenant-456');

      expect(result.hasIncompleteWagering).toBe(true);
      expect(result.activeBonuses).toHaveLength(1);
      expect(result.totalRemaining).toBe(800);
    });

    it('should return hasIncompleteWagering false when no remaining', async () => {
      const mockResponse = {
        data: {
          data: [
            {
              playerBonusId: 'pb-1',
              bonusId: 'bonus-1',
              bonusName: 'Welcome Bonus',
              wageringRequired: 1000,
              wageringCompleted: 1000,
              remaining: 0,
              percentage: 100,
              status: 'COMPLETED',
            },
          ],
        },
      };

      httpService.get.mockReturnValue(of(mockResponse) as any);

      const result = await client.checkWageringRequirements('player-123', 'tenant-456');

      expect(result.hasIncompleteWagering).toBe(false);
      expect(result.activeBonuses).toHaveLength(0);
      expect(result.totalRemaining).toBe(0);
    });

    it('should aggregate remaining from multiple bonuses', async () => {
      const mockResponse = {
        data: {
          data: [
            { remaining: 500, playerBonusId: 'pb-1', bonusId: 'b1', bonusName: 'Bonus 1', wageringRequired: 1000, wageringCompleted: 500, percentage: 50, status: 'WAGERING' },
            { remaining: 300, playerBonusId: 'pb-2', bonusId: 'b2', bonusName: 'Bonus 2', wageringRequired: 600, wageringCompleted: 300, percentage: 50, status: 'WAGERING' },
          ],
        },
      };

      httpService.get.mockReturnValue(of(mockResponse) as any);

      const result = await client.checkWageringRequirements('player-123', 'tenant-456');

      expect(result.hasIncompleteWagering).toBe(true);
      expect(result.activeBonuses).toHaveLength(2);
      expect(result.totalRemaining).toBe(800);
    });

    it('should handle empty response', async () => {
      const mockResponse = { data: { data: [] } };
      httpService.get.mockReturnValue(of(mockResponse) as any);

      const result = await client.checkWageringRequirements('player-123', 'tenant-456');

      expect(result.hasIncompleteWagering).toBe(false);
      expect(result.activeBonuses).toHaveLength(0);
      expect(result.totalRemaining).toBe(0);
    });
  });

  describe('healthCheck', () => {
    it('should return true when service is healthy', async () => {
      httpService.get.mockReturnValue(of({ status: 200 }) as any);

      const result = await client.healthCheck();

      expect(result).toBe(true);
    });

    it('should return false when service is unavailable', async () => {
      httpService.get.mockReturnValue(throwError(() => new Error('Connection refused')));

      const result = await client.healthCheck();

      expect(result).toBe(false);
    });
  });

  describe('claimBonusForDeposit', () => {
    const mockRequest = {
      playerId: 'player-123',
      bonusType: 'DEPOSIT_BONUS',
      depositAmount: 100,
      transactionId: 'txn-456',
    };

    const mockBonus = {
      id: 'bonus-001',
      name: 'First Deposit Bonus',
      type: 'DEPOSIT_BONUS',
      status: 'ACTIVE',
      minDeposit: '50',
    };

    it('should claim bonus and return success response', async () => {
      // Mock finding the bonus
      httpService.get.mockReturnValue(
        of({
          data: {
            data: [mockBonus],
          },
        }) as any,
      );

      // Mock claiming the bonus
      httpService.post.mockReturnValue(
        of({
          data: {
            id: 'player-bonus-789',
            bonusAmount: 50,
          },
        }) as any,
      );

      const result = await client.claimBonusForDeposit(mockRequest, 'tenant-456');

      expect(result.success).toBe(true);
      expect(result.playerBonusId).toBe('player-bonus-789');
      expect(result.bonusId).toBe('bonus-001');
      expect(result.bonusName).toBe('First Deposit Bonus');
      expect(result.bonusAmount).toBe(50);

      expect(httpService.get).toHaveBeenCalledWith(
        'http://bonus-engine:3000/api/v1/bonus',
        expect.objectContaining({
          params: {
            type: 'DEPOSIT_BONUS',
            status: 'ACTIVE',
          },
          headers: expect.objectContaining({
            'X-Internal-Api-Key': 'test-api-key',
            'X-Tenant-Id': 'tenant-456',
          }),
        }),
      );

      expect(httpService.post).toHaveBeenCalledWith(
        'http://bonus-engine:3000/api/v1/bonus/claim',
        {
          bonusId: 'bonus-001',
          playerId: 'player-123',
          depositAmount: 100,
          playerTenantId: 'tenant-456',
        },
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Internal-Api-Key': 'test-api-key',
            'X-Tenant-Id': 'tenant-456',
          }),
        }),
      );
    });

    it('should return error when no matching bonus found', async () => {
      // Mock empty bonus list
      httpService.get.mockReturnValue(
        of({
          data: {
            data: [],
          },
        }) as any,
      );

      const result = await client.claimBonusForDeposit(mockRequest, 'tenant-456');

      expect(result.success).toBe(false);
      expect(result.error).toBe('No active bonus found for type DEPOSIT_BONUS');
      expect(httpService.post).not.toHaveBeenCalled();
    });

    it('should return error when deposit below minimum', async () => {
      const lowDepositRequest = {
        ...mockRequest,
        depositAmount: 30, // Below minDeposit of 50
      };

      // Mock finding the bonus with minDeposit requirement
      httpService.get.mockReturnValue(
        of({
          data: {
            data: [mockBonus],
          },
        }) as any,
      );

      const result = await client.claimBonusForDeposit(lowDepositRequest, 'tenant-456');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Deposit amount 30 below minimum 50');
      expect(httpService.post).not.toHaveBeenCalled();
    });

    it('should handle API errors gracefully', async () => {
      // Mock circuit breaker throwing an error
      circuitBreaker.execute.mockRejectedValueOnce(
        new Error('Connection timeout'),
      );

      const result = await client.claimBonusForDeposit(mockRequest, 'tenant-456');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Connection timeout');
    });
  });
});
