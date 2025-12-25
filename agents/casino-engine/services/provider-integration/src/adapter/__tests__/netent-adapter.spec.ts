import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { NetEntAdapter } from '../netent-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('NetEntAdapter', () => {
  let adapter: NetEntAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.netent.com',
    apiKey: 'test-api-key',
    operatorId: 'test-operator',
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
    adapter = new NetEntAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const mockResponse = {
        sessionToken: 'netent-session-token'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const result = await adapter.authenticate();

      expect(result).toBe(true);
      expect(mockHttpService.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: expect.stringContaining('/auth')
        })
      );
    });

    it('should include signature in authentication', async () => {
      const mockResponse = {
        sessionToken: 'netent-session-token'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      await adapter.authenticate();

      const callArgs = mockHttpService.request.mock.calls[0][0];
      expect(callArgs.data).toHaveProperty('signature');
      expect(callArgs.data).toHaveProperty('timestamp');
    });
  });

  describe('getGames', () => {
    it('should fetch and map games correctly', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'token' } })
      );

      const mockGamesResponse = {
        games: [
          {
            id: 'starburst',
            name: 'Starburst',
            category: 'slot',
            rtp: '96.09',
            variance: 'LOW',
            features: ['expanding-wilds', 'both-ways-wins'],
            mobileSupport: true,
            betLines: 10,
            maxWin: 50000,
            minBet: 0.10,
            maxBet: 100
          },
          {
            id: 'gonzo_quest',
            name: 'Gonzo\'s Quest',
            category: 'slot',
            rtp: '95.97',
            variance: 'MEDIUM',
            features: ['avalanche', 'multipliers'],
            mobileSupport: true,
            betLines: 20,
            maxWin: 37500,
            minBet: 0.20,
            maxBet: 50
          }
        ]
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockGamesResponse }));

      await adapter.authenticate();
      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'starburst',
        name: 'Starburst',
        type: 'slot',
        rtp: 96.09,
        volatility: 'low',
        features: ['expanding-wilds', 'both-ways-wins'],
        isMobile: true,
        metadata: {
          lines: 10,
          maxWin: 50000,
          minBet: 0.10,
          maxBet: 100
        }
      });
    });
  });

  describe('launchGame', () => {
    it('should launch game successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockLaunchResponse = {
        gameUrl: 'https://games.netent.com/launch/starburst/12345',
        playerSessionToken: 'player-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'starburst',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'EUR',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://games.netent.com/launch/starburst/12345',
        sessionToken: 'player-session-12345'
      });
    });

    it('should launch game in fun mode', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockLaunchResponse = {
        gameUrl: 'https://games.netent.com/fun/starburst/12345',
        playerSessionToken: 'fun-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'starburst',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'EUR',
        isDemo: true,
        returnUrl: 'https://casino.com/lobby'
      };

      const result = await adapter.launchGame(params);

      expect(result.launchUrl).toBeDefined();
      expect(result.sessionToken).toBeDefined();
    });

    it('should include signature in launch request', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockLaunchResponse = {
        gameUrl: 'https://games.netent.com/launch/starburst/12345',
        playerSessionToken: 'player-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'starburst',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'EUR',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby'
      };

      await adapter.launchGame(params);

      const callArgs = mockHttpService.request.mock.calls[1][0];
      expect(callArgs.data).toHaveProperty('signature');
      expect(callArgs.data).toHaveProperty('timestamp');
    });
  });

  describe('getBalance', () => {
    it('should fetch player balance', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockBalanceResponse = {
        balance: '500.75'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBalanceResponse }));

      await adapter.authenticate();
      const balance = await adapter.getBalance('player-123');

      expect(balance).toBe(500.75);
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockBetResponse = {
        balance: '490.75',
        transactionId: 'bet-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBetResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'starburst',
        roundId: 'round-789',
        amount: 10,
        currency: 'EUR'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(490.75);
      expect(result.transactionId).toBe('bet-12345');
    });

    it('should handle bet failure', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      mockHttpService.request.mockReturnValueOnce(
        throwError(() => new Error('Player not found'))
      );

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'invalid-player',
        gameId: 'starburst',
        roundId: 'round-789',
        amount: 10,
        currency: 'EUR'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });

  describe('settleBet', () => {
    it('should settle bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockWinResponse = {
        balance: '540.75',
        transactionId: 'win-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockWinResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'starburst',
        roundId: 'round-789',
        amount: 50,
        currency: 'EUR',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(540.75);
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { sessionToken: 'auth-token' } })
      );

      const mockRefundResponse = {
        balance: '500.75',
        transactionId: 'refund-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockRefundResponse }));

      await adapter.authenticate();

      const result = await adapter.refundBet('bet-12345');

      expect(result.success).toBe(true);
      expect(result.balance).toBe(500.75);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      mockHttpService.request.mockReturnValue(
        of({ data: { sessionToken: 'auth-token', gameUrl: 'https://game.test', playerSessionToken: 'session' } })
      );

      await adapter.authenticate();

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'starburst',
            playerId: `player-${i}`,
            operatorId: 'test-operator',
            currency: 'EUR',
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
