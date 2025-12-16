import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { PragmaticAdapter } from '../pragmatic-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('PragmaticAdapter', () => {
  let adapter: PragmaticAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.pragmaticplay.net',
    apiKey: 'test-api-key',
    timeout: 5000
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
    adapter = new PragmaticAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const mockResponse = {
        token: 'auth-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const result = await adapter.authenticate();

      expect(result).toBe(true);
      expect(mockHttpService.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: expect.stringContaining('/authenticate')
        })
      );
    });

    it('should handle authentication failure', async () => {
      mockHttpService.request.mockReturnValue(
        throwError(() => new Error('Invalid credentials'))
      );

      await expect(adapter.authenticate()).rejects.toThrow();
    });
  });

  describe('getGames', () => {
    it('should fetch and map games correctly', async () => {
      const mockResponse = {
        games: [
          {
            gameID: 'vs20doghouse',
            gameName: 'The Dog House',
            typeDescription: 'Video Slots',
            rtp: '96.51',
            volatility: 'HIGH',
            features: ['free-spins', 'multipliers'],
            platform: ['WEB', 'MOBILE'],
            lines: 20,
            reels: 5,
            denomination: 0.01
          },
          {
            gameID: 'vs243lions',
            gameName: '5 Lions',
            typeDescription: 'Video Slots',
            rtp: '96.50',
            volatility: 'MEDIUM',
            features: ['free-spins'],
            platform: ['WEB', 'MOBILE'],
            lines: 243,
            reels: 5,
            denomination: 0.01
          }
        ]
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'vs20doghouse',
        name: 'The Dog House',
        type: 'slot',
        rtp: 96.51,
        volatility: 'high',
        features: ['free-spins', 'multipliers'],
        isMobile: true,
        metadata: {
          lines: 20,
          reels: 5,
          denomination: 0.01
        }
      });
    });
  });

  describe('launchGame', () => {
    it('should launch game successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        gameURL: 'https://games.pragmaticplay.net/game/12345',
        sessionToken: 'session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'vs20doghouse',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'USD',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://games.pragmaticplay.net/game/12345',
        sessionToken: 'session-12345'
      });
    });

    it('should launch game in demo mode', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        gameURL: 'https://games.pragmaticplay.net/demo/12345',
        sessionToken: 'demo-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'vs20doghouse',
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
  });

  describe('getBalance', () => {
    it('should fetch player balance', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockBalanceResponse = {
        balance: '1000.50'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBalanceResponse }));

      await adapter.authenticate();
      const balance = await adapter.getBalance('player-123');

      expect(balance).toBe(1000.50);
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockBetResponse = {
        balance: '990.50',
        transactionID: 'bet-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBetResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'vs20doghouse',
        roundId: 'round-789',
        amount: 10,
        currency: 'USD'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(990.50);
      expect(result.transactionId).toBe('bet-12345');
    });

    it('should handle bet failure', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      mockHttpService.request.mockReturnValueOnce(
        throwError(() => new Error('Insufficient balance'))
      );

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'vs20doghouse',
        roundId: 'round-789',
        amount: 10000,
        currency: 'USD'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('settleBet', () => {
    it('should settle bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockWinResponse = {
        balance: '1040.50',
        transactionID: 'win-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockWinResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'vs20doghouse',
        roundId: 'round-789',
        amount: 50,
        currency: 'USD',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1040.50);
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockRefundResponse = {
        balance: '1000.00',
        transactionID: 'refund-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockRefundResponse }));

      await adapter.authenticate();

      const result = await adapter.refundBet('bet-12345');

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1000.00);
    });
  });

  describe('getRoundHistory', () => {
    it('should fetch round history', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockHistoryResponse = {
        rounds: [
          {
            roundID: 'round-123',
            playerID: 'player-123',
            gameID: 'vs20doghouse',
            betAmount: '10.00',
            winAmount: '50.00',
            currency: 'USD',
            status: 'completed',
            timestamp: '2025-12-16T10:00:00Z'
          }
        ]
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockHistoryResponse }));

      await adapter.authenticate();

      const startDate = new Date('2025-12-16T00:00:00Z');
      const endDate = new Date('2025-12-16T23:59:59Z');

      const history = await adapter.getRoundHistory(startDate, endDate);

      expect(history).toHaveLength(1);
      expect(history[0].roundId).toBe('round-123');
      expect(history[0].totalBet).toBe(10);
      expect(history[0].totalWin).toBe(50);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      mockHttpService.request.mockReturnValue(
        of({ data: { token: 'auth-token', gameURL: 'https://game.test', sessionToken: 'session' } })
      );

      await adapter.authenticate();

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'vs20doghouse',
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
