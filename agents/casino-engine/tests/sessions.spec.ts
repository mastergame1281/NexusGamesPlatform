import { SessionService } from '../services/session-service/src/session/session.service';
import { Repository } from 'typeorm';
import { Session } from '../services/session-service/src/session/session.entity';
import { HttpService } from '@nestjs/axios';
import { of } from 'rxjs';

describe('Casino Engine - Session Management Tests', () => {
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

  describe('Test 7: Session Creation', () => {
    it('should create a new session with unique token', async () => {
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

      const mockSession: Partial<Session> = {
        id: 'session-123',
        sessionToken: 'unique-token-123',
        playerId: launchDto.playerId,
        gameId: launchDto.gameId,
        status: 'active',
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue(mockSession as Session);
      mockRepository.save.mockResolvedValue(mockSession as Session);

      const result = await sessionService.launchGame(launchDto);

      expect(result.sessionId).toBeDefined();
      expect(result.sessionToken).toBeDefined();
      expect(result.sessionToken).toMatch(/^[a-f0-9-]+$/); // UUID format
    });

    it('should create sessions with different tokens for different launches', async () => {
      const launchDto = {
        gameId: 'game-123',
        playerId: 'player-456',
        operatorId: 'operator-789',
        currency: 'USD',
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockImplementation((data: any) => ({
        ...data,
        id: `session-${Math.random()}`,
      }));
      mockRepository.save.mockImplementation((session) =>
        Promise.resolve(session as Session)
      );

      const result1 = await sessionService.launchGame(launchDto);
      const result2 = await sessionService.launchGame(launchDto);

      expect(result1.sessionToken).not.toBe(result2.sessionToken);
    });
  });

  describe('Test 8: Session Retrieval', () => {
    it('should retrieve an active session by ID', async () => {
      const sessionId = 'session-123';
      const mockSession: Partial<Session> = {
        id: sessionId,
        playerId: 'player-456',
        gameId: 'game-123',
        sessionToken: 'token-123',
        status: 'active',
        isDemo: false,
        currency: 'USD',
        deviceType: 'desktop',
      };

      mockRepository.findOne.mockResolvedValue(mockSession as Session);

      const result = await sessionService.getSession(sessionId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(sessionId);
      expect(result?.status).toBe('active');
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id: sessionId },
      });
    });

    it('should return null for non-existent session', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      const result = await sessionService.getSession('non-existent-id');

      expect(result).toBeNull();
    });
  });

  describe('Test 9: Session Termination', () => {
    it('should successfully end an active session', async () => {
      const sessionId = 'session-123';

      mockRepository.update.mockResolvedValue({ affected: 1 } as any);

      const result = await sessionService.endSession(sessionId);

      expect(result.success).toBe(true);
      expect(mockRepository.update).toHaveBeenCalledWith(
        sessionId,
        expect.objectContaining({
          status: 'completed',
          endedAt: expect.any(Date),
        })
      );
    });

    it('should mark session as completed with end timestamp', async () => {
      const sessionId = 'session-123';
      const beforeEnd = new Date();

      mockRepository.update.mockImplementation((id, data: any) => {
        expect(data.endedAt).toBeInstanceOf(Date);
        expect(data.endedAt.getTime()).toBeGreaterThanOrEqual(beforeEnd.getTime());
        return Promise.resolve({ affected: 1 } as any);
      });

      await sessionService.endSession(sessionId);

      expect(mockRepository.update).toHaveBeenCalled();
    });

    it('should handle ending already completed session', async () => {
      const sessionId = 'session-123';

      mockRepository.update.mockResolvedValue({ affected: 1 } as any);

      const result = await sessionService.endSession(sessionId);

      expect(result.success).toBe(true);
    });
  });

  describe('Test 10: Session State Management', () => {
    it('should maintain session state throughout lifecycle', async () => {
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

      const mockSession: Partial<Session> = {
        id: 'session-123',
        sessionToken: 'token-123',
        playerId: launchDto.playerId,
        gameId: launchDto.gameId,
        operatorId: launchDto.operatorId,
        currency: launchDto.currency,
        isDemo: false,
        status: 'active',
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockReturnValue(mockSession as Session);
      mockRepository.save.mockResolvedValue(mockSession as Session);
      mockRepository.findOne.mockResolvedValue(mockSession as Session);
      mockRepository.update.mockResolvedValue({ affected: 1 } as any);

      // Create session
      const created = await sessionService.launchGame(launchDto);
      expect(created.sessionId).toBe('session-123');

      // Retrieve session
      const retrieved = await sessionService.getSession('session-123');
      expect(retrieved?.status).toBe('active');

      // End session
      const ended = await sessionService.endSession('session-123');
      expect(ended.success).toBe(true);
    });

    it('should track session with correct player and game association', async () => {
      const launchDto = {
        gameId: 'specific-game',
        playerId: 'specific-player',
        operatorId: 'operator-789',
        currency: 'GBP',
        isDemo: false,
      };

      const mockProviderResponse = {
        data: { launchUrl: 'https://provider.com/game' },
      };

      mockHttpService.post.mockReturnValue(of(mockProviderResponse) as any);
      mockRepository.create.mockImplementation((data: any) => data);
      mockRepository.save.mockImplementation((session) =>
        Promise.resolve({ ...session, id: 'new-session-id' } as Session)
      );

      await sessionService.launchGame(launchDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: 'specific-player',
          gameId: 'specific-game',
          operatorId: 'operator-789',
          currency: 'GBP',
        })
      );
    });
  });
});
