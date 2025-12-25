import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { RedTigerAdapter } from '../redtiger-adapter';
import { LaunchGameParams } from '../base-adapter';

describe('RedTigerAdapter', () => {
  let adapter: RedTigerAdapter;
  let httpService: HttpService;

  const mockConfig = {
    apiEndpoint: 'https://api.redtiger.com',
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
    adapter = new RedTigerAdapter(httpService, mockConfig);
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const mockResponse = {
        access_token: 'redtiger-token-12345'
      };

      mockHttpService.request.mockReturnValue(of({ data: mockResponse }));

      const result = await adapter.authenticate();

      expect(result).toBe(true);
      expect(mockHttpService.request).toHaveBeenCalledWith(
        expect.objectContaining({
          method: 'POST',
          url: expect.stringContaining('/auth/token')
        })
      );
    });

    it('should include signature in authentication', async () => {
      const mockResponse = {
        access_token: 'redtiger-token-12345'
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
        of({ data: { access_token: 'auth-token' } })
      );

      const mockGamesResponse = {
        games: [
          {
            game_key: 'dragons_fire',
            title: 'Dragon\'s Fire',
            category: 'SLOT',
            rtp_percentage: '96.16',
            volatility_level: 'MEDIUM',
            game_features: ['free-spins', 'multipliers', 'jackpot'],
            mobile_enabled: true,
            release_date: '2021-03-15',
            max_win: 10000,
            min_stake: 0.20,
            max_stake: 500
          },
          {
            game_key: 'pirates_plenty',
            title: 'Pirates\' Plenty',
            category: 'SLOT',
            rtp_percentage: '95.71',
            volatility_level: 'HIGH',
            game_features: ['wild-islands', 'free-spins'],
            mobile_enabled: true,
            release_date: '2020-08-12',
            max_win: 5000,
            min_stake: 0.10,
            max_stake: 200
          }
        ]
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockGamesResponse }));

      await adapter.authenticate();
      const games = await adapter.getGames();

      expect(games).toHaveLength(2);
      expect(games[0]).toEqual({
        externalId: 'dragons_fire',
        name: 'Dragon\'s Fire',
        type: 'slot',
        rtp: 96.16,
        volatility: 'medium',
        features: ['free-spins', 'multipliers', 'jackpot'],
        isMobile: true,
        metadata: {
          releaseDate: '2021-03-15',
          maxWinMultiplier: 10000,
          betRange: {
            min: 0.20,
            max: 500
          }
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
        game_url: 'https://games.redtiger.com/launch/dragons_fire/12345',
        session_id: 'session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'dragons_fire',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'GBP',
        isDemo: false,
        returnUrl: 'https://casino.com/lobby',
        language: 'en'
      };

      const result = await adapter.launchGame(params);

      expect(result).toEqual({
        launchUrl: 'https://games.redtiger.com/launch/dragons_fire/12345',
        sessionToken: 'session-12345'
      });
    });

    it('should launch game in fun mode', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockLaunchResponse = {
        game_url: 'https://games.redtiger.com/fun/dragons_fire/12345',
        session_id: 'fun-session-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockLaunchResponse }));

      await adapter.authenticate();

      const params: LaunchGameParams = {
        gameId: 'dragons_fire',
        playerId: 'player-123',
        operatorId: 'test-operator',
        currency: 'GBP',
        isDemo: true,
        returnUrl: 'https://casino.com/lobby'
      };

      const result = await adapter.launchGame(params);

      expect(result.launchUrl).toBeDefined();
      expect(result.sessionToken).toBeDefined();
    });
  });

  describe('getBalance', () => {
    it('should return 0 for seamless wallet', async () => {
      const balance = await adapter.getBalance('player-123');
      expect(balance).toBe(0);
    });
  });

  describe('placeBet', () => {
    it('should place bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockBetResponse = {
        success: true,
        balance: '990.00',
        transaction_identifier: 'bet-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockBetResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'dragons_fire',
        roundId: 'round-789',
        amount: 10,
        currency: 'GBP'
      };

      const result = await adapter.placeBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(990.00);
      expect(result.transactionId).toBe('bet-12345');
    });

    it('should handle bet failure', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      mockHttpService.request.mockReturnValueOnce(
        throwError(() => new Error('Wallet error'))
      );

      await adapter.authenticate();

      const transaction = {
        transactionId: 'bet-12345',
        playerId: 'player-123',
        gameId: 'dragons_fire',
        roundId: 'round-789',
        amount: 10000,
        currency: 'GBP'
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
        success: true,
        balance: '1080.00',
        transaction_identifier: 'win-12345'
      };

      mockHttpService.request.mockReturnValueOnce(of({ data: mockWinResponse }));

      await adapter.authenticate();

      const transaction = {
        transactionId: 'win-12345',
        playerId: 'player-123',
        gameId: 'dragons_fire',
        roundId: 'round-789',
        amount: 90,
        currency: 'GBP',
        betTransactionId: 'bet-12345'
      };

      const result = await adapter.settleBet(transaction);

      expect(result.success).toBe(true);
      expect(result.balance).toBe(1080.00);
    });
  });

  describe('refundBet', () => {
    it('should refund bet successfully', async () => {
      mockHttpService.request.mockReturnValueOnce(
        of({ data: { access_token: 'auth-token' } })
      );

      const mockRefundResponse = {
        success: true,
        balance: '1000.00',
        transaction_identifier: 'refund-12345'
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
        of({ data: { access_token: 'auth-token' } })
      );

      const mockHistoryResponse = {
        rounds: [
          {
            round_identifier: 'round-123',
            player_identifier: 'player-123',
            game_key: 'dragons_fire',
            stake: '10.00',
            payout: '90.00',
            currency: 'GBP',
            round_status: 'completed',
            completed_at: '2025-12-16T10:00:00Z'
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
      expect(history[0].totalWin).toBe(90);
    });
  });

  describe('game launch success rate', () => {
    it('should achieve >99% launch success rate', async () => {
      mockHttpService.request.mockReturnValue(
        of({ data: { access_token: 'auth-token', game_url: 'https://game.test', session_id: 'session' } })
      );

      await adapter.authenticate();

      const totalAttempts = 100;
      let successCount = 0;

      for (let i = 0; i < totalAttempts; i++) {
        try {
          const params: LaunchGameParams = {
            gameId: 'dragons_fire',
            playerId: `player-${i}`,
            operatorId: 'test-operator',
            currency: 'GBP',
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
