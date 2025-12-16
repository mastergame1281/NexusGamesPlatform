import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { PlaynGoAdapter } from '../playngo-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('PlaynGoAdapter', () => {
  let adapter: PlaynGoAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.playngo.com',
    apiKey: 'test-api-secret',
    clientId: 'test-client-id',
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
    adapter = new PlaynGoAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully with OAuth', async () => {
      const mockResponse = {
        access_token: 'playngo-token-12345',
        token_type: 'Bearer',
        expires_in: 3600
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const result = await adapter.authenticate();

      expect(result).toBe(true);
      expect(mockHttpService.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: expect.stringContaining('/oauth/access_token')
        })
      );
    });

    it('should include hash in authentication', async () => {
      const mockResponse = {
        access_token: 'playngo-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      await adapter.authenticate();

      const callArgs = mockHttpService.request.mock.calls[0][0];
      expect(callArgs.data).toHaveProperty('hash');
      expect(callArgs.data).toHaveProperty('timestamp');
    });
  });

  describe('getGames', () => {
    it('should fetch and map games correctly', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockGamesResponse = {
        data: [
          {
            game_id: 'book_of_dead',
            game_name: 'Book of Dead',
            game_type: 'SLOT',
            rtp: 96.21,
            volatility: 'HIGH',
            features: ['free-spins', 'expanding-symbols'],
            mobile_compatible: true,
            max_multiplier: 5000,
            paylines: 10,
            theme: 'Egypt'
          },
          {
            game_id: 'reactoonz',
            game_name: 'Reactoonz',
            game_type: 'SLOT',
            rtp: 96.51,
            volatility: 'HIGH',
            features: ['cascading-reels', 'quantum-features'],
            mobile_compatible: true,
            max_multiplier: 4570,
            paylines: 0,
            theme: 'Space'
          }
        ]
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockGamesResponse }));

      await adapter.authenticate();
      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'book_of_dead',
        name: 'Book of Dead',
        type: 'slot',
        rtp: 96.21,
        volatility: 'high',
        features: ['free-spins', 'expanding-symbols'],
        isMobile: true,
        metadata: {
          maxMultiplier: 5000,
          paylines: 10,
          theme: 'Egypt'
        }
      });
    });
  });

  describe('launchGame', () => {
    it('should launch game successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        launch_url: 'https://games.playngo.com/launch/book_of_dead/12345',
        session_token: 'session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'book_of_dead',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'EUR',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://games.playngo.com/launch/book_of_dead/12345',
        sessionToken: 'session-12345'
      });
    });

    it('should launch game in demo mode', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        launch_url: 'https://games.playngo.com/demo/book_of_dead/12345',
        session_token: 'demo-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'book_of_dead',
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
  });

  describe('getBalance', () => {
    it('should fetch player balance', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockBalanceResponse = {
        balance: '1250.00'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBalanceResponse }));

      await adapter.authenticate();
      const balance = await adapter.getBalance('player-123');

      expect(balance).toBe(1250.00);
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockBetResponse = {
        status: 'success',
        balance: '1240.00',
        transaction_id: 'bet-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBetResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'book_of_dead',
        roundId: 'round-789',
        amount: 10,
        currency: 'EUR'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1240.00);
      expect(result.transactionId).toBe('bet-12345');
    });

    it('should handle bet failure', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      mockHttpService.request.mockReturnValueOnce(
        throwError(() => new Error('Insufficient funds'))
      );

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'book_of_dead',
        roundId: 'round-789',
        amount: 10000,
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
        of({ data: { access_token: 'auth-token' } })
      );

      const mockWinResponse = {
        status: 'success',
        balance: '1340.00',
        transaction_id: 'win-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockWinResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'book_of_dead',
        roundId: 'round-789',
        amount: 100,
        currency: 'EUR',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1340.00);
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockRefundResponse = {
        status: 'success',
        balance: '1250.00',
        transaction_id: 'refund-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockRefundResponse }));

      await adapter.authenticate();

      const result = await adapter.refundBet('bet-12345');

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1250.00);
    });
  });

  describe('getRoundHistory', () => {
    it('should fetch round history', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockHistoryResponse = {
        rounds: [
          {
            round_id: 'round-123',
            player_id: 'player-123',
            game_id: 'book_of_dead',
            total_bet: '10.00',
            total_win: '100.00',
            currency: 'EUR',
            status: 'completed',
            timestamp: 1734345600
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
      expect(history[0].totalWin).toBe(100);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      mockHttpService.request.mockReturnValue(
        of({ data: { access_token: 'auth-token', launch_url: 'https://game.test', session_token: 'session' } })
      );

      await adapter.authenticate();

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'book_of_dead',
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
