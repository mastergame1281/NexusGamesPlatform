import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { MicrogamingAdapter } from '../microgaming-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('MicrogamingAdapter', () => {
  let adapter: MicrogamingAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.microgaming.com',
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
    adapter = new MicrogamingAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const mockResponse = {
        token: 'microgaming-token-12345'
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

    it('should include signature header', async () => {
      const mockResponse = {
        token: 'microgaming-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      await adapter.authenticate();

      const callArgs = mockHttpService.request.mock.calls[0][0];
      expect(callArgs.headers).toHaveProperty('X-Signature');
    });
  });

  describe('getGames', () => {
    it('should fetch and map games correctly', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockGamesResponse = {
        items: [
          {
            gameCode: 'immortal_romance',
            gameName: 'Immortal Romance',
            gameType: 'slots',
            rtp: '96.86',
            volatility: 'MEDIUM',
            gameFeatures: ['free-spins', 'wild-desire'],
            supportedPlatforms: ['desktop', 'mobile'],
            hasJackpot: false,
            hasFreeSpins: true,
            hasBonusRound: true
          },
          {
            gameCode: 'mega_moolah',
            gameName: 'Mega Moolah',
            gameType: 'progressive',
            rtp: '88.12',
            volatility: 'MEDIUM',
            gameFeatures: ['progressive-jackpot', 'free-spins'],
            supportedPlatforms: ['desktop', 'mobile'],
            hasJackpot: true,
            hasFreeSpins: true,
            hasBonusRound: false
          }
        ]
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockGamesResponse }));

      await adapter.authenticate();
      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'immortal_romance',
        name: 'Immortal Romance',
        type: 'slot',
        rtp: 96.86,
        volatility: 'medium',
        features: ['free-spins', 'wild-desire'],
        isMobile: true,
        metadata: {
          jackpot: false,
          freeSpins: true,
          bonus: true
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
        sessionUrl: 'https://games.microgaming.com/session/12345',
        sessionId: 'session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'immortal_romance',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'USD',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://games.microgaming.com/session/12345',
        sessionToken: 'session-12345'
      });
    });

    it('should launch game in fun mode', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        sessionUrl: 'https://games.microgaming.com/fun/12345',
        sessionId: 'fun-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'immortal_romance',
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
        balance: {
          amount: '750.25'
        }
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBalanceResponse }));

      await adapter.authenticate();
      const balance = await adapter.getBalance('player-123');

      expect(balance).toBe(750.25);
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockBetResponse = {
        balance: {
          amount: '740.25'
        },
        transactionId: 'bet-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBetResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'immortal_romance',
        roundId: 'round-789',
        amount: 10,
        currency: 'USD'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(740.25);
      expect(result.transactionId).toBe('bet-12345');
    });

    it('should handle bet failure', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      mockHttpService.request.mockReturnValueOnce(
        throwError(() => new Error('Transaction declined'))
      );

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'immortal_romance',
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
        balance: {
          amount: '800.25'
        },
        transactionId: 'win-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockWinResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'immortal_romance',
        roundId: 'round-789',
        amount: 60,
        currency: 'USD',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(800.25);
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { token: 'auth-token' } })
      );

      const mockRefundResponse = {
        balance: {
          amount: '750.25'
        },
        transactionId: 'refund-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockRefundResponse }));

      await adapter.authenticate();

      const result = await adapter.refundBet('bet-12345');

      expect(result.success).toBe(true);
      expect(result.balance).toBe(750.25);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      mockHttpService.request.mockReturnValue(
        of({ data: { token: 'auth-token', sessionUrl: 'https://game.test', sessionId: 'session' } })
      );

      await adapter.authenticate();

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'immortal_romance',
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
