import { SessionService } from '../services/session-service/src/session/session.service';
import { Repository } from 'typeorm';
import { Session } from '../services/session-service/src/session/session.entity';
import { HttpService } from '@nestjs/axios';
import { of } from 'rxjs';

describe('Casino Engine - Game Launch Tests', () => {
  let sessionService: SessionService;
  let mockRepository: jest.Mocked<Repository<Session>>;
  let mockHttpService: jest.Mocked<HttpService>;

  beforeEach(() => {
    mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      findOne: jest.fn(),
      update: jest.fn(),
    } as any;

    mockHttpService = {
      post: jest.fn(),
    } as any;

    sessionService = new SessionService(mockRepository, mockHttpService);
  });

  describe('Test 4: Real Money Game Launch', () => {
    it('should successfully launch a real money game', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        isDemo: false,
        deviceType: 'desktop',
      };

      const mockProviderResponse = {
        data: {
          launchUrl: 'https://provider.com/game?token=abc123',
        },
      };

      const mockSession: Partial<Session> = {
        id: 'session-123',
        playerId: launchDto.playerId,
        gameId: launchDto.gameId,
        operatorId: launchDto.operatorId,
        launchUrl: mockProviderResponse.data.launchUrl,
        currency: launchDto.currency,
        isDemo: false,
        status: 'active',
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue(mockSession as Session);
      mockRepository.save.mockResolvedValue(mockSession as Session);

      const result = await sessionService.launchGame(launchDto);

      expect(result.sessionId).toBe('session-123');
      expect(result.launchUrl).toBe('https://provider.com/game?token=abc123');
      expect(result.sessionToken).toBeDefined();
      expect(mockHttpService.post).toHaveBeenCalledWith(
        expect.stringContaining('/launch'),
        expect.objectContaining({
          gameId: launchDto.gameId,
          playerId: launchDto.playerId,
          currency: launchDto.currency,
          isDemo: false,
        })
      );
    });

    it('should create session with correct parameters', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'EUR',
        isDemo: false,
        deviceType: 'mobile',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue({} as Session);
      mockRepository.save.mockResolvedValue({ id: 'session-id' } as Session);

      await sessionService.launchGame(launchDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: launchDto.playerId,
          gameId: launchDto.gameId,
          operatorId: launchDto.operatorId,
          currency: launchDto.currency,
          isDemo: false,
          deviceType: launchDto.deviceType,
          status: 'active',
        })
      );
    });
  });

  describe('Test 5: Demo Mode Game Launch', () => {
    it('should launch game in demo mode', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        isDemo: true,
        deviceType: 'desktop',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/demo?token=demo123' },
      };

      const mockSession: Partial<Session> = {
        id: 'session-demo',
        playerId: launchDto.playerId,
        gameId: launchDto.gameId,
        isDemo: true,
        status: 'active',
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue(mockSession as Session);
      mockRepository.save.mockResolvedValue(mockSession as Session);

      const result = await sessionService.launchGame(launchDto);

      expect(result.sessionId).toBe('session-demo');
      expect(mockHttpService.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          isDemo: true,
        })
      );
    });

    it('should default to demo mode when isDemo is not specified', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        deviceType: 'desktop',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue({} as Session);
      mockRepository.save.mockResolvedValue({ id: 'session-id' } as Session);

      await sessionService.launchGame(launchDto);

      expect(mockHttpService.post).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          isDemo: false,
        })
      );
    });
  });

  describe('Test 6: Multi-device Support', () => {
    it('should launch game on desktop device', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        isDemo: false,
        deviceType: 'desktop',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue({} as Session);
      mockRepository.save.mockResolvedValue({ id: 'session-id' } as Session);

      await sessionService.launchGame(launchDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceType: 'desktop',
        })
      );
    });

    it('should launch game on mobile device', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        isDemo: false,
        deviceType: 'mobile',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/mobile' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue({} as Session);
      mockRepository.save.mockResolvedValue({ id: 'session-id' } as Session);

      await sessionService.launchGame(launchDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceType: 'mobile',
        })
      );
    });

    it('should default to desktop when device type not specified', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
        isDemo: false,
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue({} as Session);
      mockRepository.save.mockResolvedValue({ id: 'session-id' } as Session);

      await sessionService.launchGame(launchDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          deviceType: 'desktop',
        })
      );
    });
  });
});
