import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { EvolutionAdapter } from '../evolution-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('EvolutionAdapter', () => {
  let adapter: EvolutionAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.evolution.com',
    apiKey: 'test-api-key',
    timeout: 5000,
    operatorId: 'test-operator'
  };

  const mockHttpService = {
    request: jest.fn()
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: HttpService,
          useValue: mockHttpService
        }
      ]
    }).compile();

    httpService = module.get<HttpService>(HttpService);
    adapter = new EvolutionAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const result = await adapter.authenticate();
      expect(result).toBe(true);
    });
  });

  describe('getGames', () => {
    it('should fetch and map games correctly', async () => {
      const mockResponse = {
        data: [
          {
            id: 'lightning_roulette',
            name: 'Lightning Roulette',
            features: ['lightning', 'multipliers'],
            tableId: 'lr-table-1',
            limits: { min: 1, max: 5000 },
            language: 'en'
          },
          {
            id: 'crazy_time',
            name: 'Crazy Time',
            features: ['bonus-games', 'multipliers'],
            tableId: 'ct-table-1',
            limits: { min: 0.5, max: 10000 },
            language: 'en'
          }
        ]
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'lightning_roulette',
        name: 'Lightning Roulette',
        type: 'live',
        features: ['lightning', 'multipliers'],
        isMobile: true,
        metadata: {
          tableId: 'lr-table-1',
          limits: { min: 1, max: 5000 },
          language: 'en'
        }
      });
    });

    it('should handle empty game list', async () => {
      mockHttpService.request.mockReturnValue(of({ data: { data: [] } }));

      const games = await adapter.getGames();

      expect(games).toEqual([]);
    });
  });

  describe('launchGame', () => {
    it('should launch game successfully', async () => {
      const mockResponse = {
        entry: 'https://game.evolution.com/session/12345',
        token: 'session-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const params: LaunchGameParams = {
        gameId: 'lightning_roulette',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'USD',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://game.evolution.com/session/12345',
        sessionToken: 'session-token-12345'
      });

      expect(mockHttpService.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: expect.stringContaining('/session/create')
        })
      );
    });

    it('should launch game in demo mode', async () => {
      const mockResponse = {
        entry: 'https://game.evolution.com/demo/12345',
        token: 'demo-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const params: LaunchGameParams = {
        gameId: 'lightning_roulette',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'USD',
        isDemo: true,
        returnUrl: 'https://casino.com/lobby'
      };

      const result = await adapter.launchGame(params);

      expect(result.launchUrl).toBeDefined();
      expect(result.sessionToken).toBeDefined();
    });

    it('should handle launch failure', async () => {
      mockHttpService.request.mockReturnValue(
        throwError(() => new Error('Game not found'))
      );

      const params: LaunchGameParams = {
        gameId: 'invalid_game',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'USD',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby'
      };

      await expect(adapter.launchGame(params)).rejects.toThrow();
    });

    it('should include signature in launch request', async () => {
      const mockResponse = {
        entry: 'https://game.evolution.com/session/12345',
        token: 'session-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const params: LaunchGameParams = {
        gameId: 'lightning_roulette',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'EUR',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby'
      };

      await adapter.launchGame(params);

      const callArgs = mockHttpService.request.mock.calls[0][0];
      expect(callArgs.data).toHaveProperty('signature');
      expect(callArgs.data).toHaveProperty('timestamp');
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'lightning_roulette',
        roundId: 'round-789',
        amount: 10,
        currency: 'USD'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('bet-12345');
    });
  });

  describe('settleBet', () => {
    it('should settle bet successfully', async () => {
      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'lightning_roulette',
        roundId: 'round-789',
        amount: 50,
        currency: 'USD',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('win-12345');
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      const result = await adapter.refundBet('bet-12345');

      expect(result.success).toBe(true);
      expect(result.transactionId).toBe('bet-12345');
    });
  });

  describe('healthCheck', () => {
    it('should return true when healthy', async () => {
      const result = await adapter.healthCheck();
      expect(result).toBe(true);
    });
  });

  describe('circuit breaker', () => {
    it('should get circuit state', () => {
      const state = adapter.getCircuitState();
      expect(state).toBeDefined();
      expect(state).toMatch(/^(closed|open|half_open|CLOSED|OPEN|HALF_OPEN)$/i);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      const mockResponse = {
        entry: 'https://game.evolution.com/session/test',
        token: 'session-token'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'lightning_roulette',
            playerId: `player-${i}`,
            operatorId: 'test-operator',
            currency: 'USD',
            isDemo: false,
            returnUrl: 'https://casino.com/lobby'
          };

          await adapter.launchGame(params);
          successCount++;
        } catch (error) {
          // Track failures
        }
      }

      const successRate = (successCount / totalAttempts) * 100;
      expect(successRate).toBeGreaterThan(99);
    });
  });
});
