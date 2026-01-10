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

    it('should return empty array on error (fail open)', async () => {
      circuitBreaker.execute.mockRejectedValue(new Error('Service unavailable'));

      const result = await client.getPlayerWageringProgress('player-123', 'tenant-456');

      expect(result).toEqual([]);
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
});
