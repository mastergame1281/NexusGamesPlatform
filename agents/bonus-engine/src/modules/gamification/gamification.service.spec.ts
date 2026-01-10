import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { GamificationService } from './gamification.service';
import { Achievement } from './entities/achievement.entity';
import { PlayerAchievement } from './entities/player-achievement.entity';
import { PlayerLevel } from './entities/player-level.entity';
import { Leaderboard } from './entities/leaderboard.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';

describe('GamificationService', () => {
  let service: GamificationService;
  let playerLevelRepo: any;

  beforeEach(async () => {
    const mockPlayerLevelRepo = {
      findOne: jest.fn(),
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn().mockImplementation((data) => Promise.resolve(data)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamificationService,
        {
          provide: getRepositoryToken(Achievement),
          useValue: { find: jest.fn().mockResolvedValue([]) },
        },
        {
          provide: getRepositoryToken(PlayerAchievement),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn().mockImplementation((data) => data),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PlayerLevel),
          useValue: mockPlayerLevelRepo,
        },
        {
          provide: getRepositoryToken(Leaderboard),
          useValue: { find: jest.fn().mockResolvedValue([]) },
        },
        {
          provide: getRepositoryToken(LeaderboardEntry),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn().mockResolvedValue([]),
            count: jest.fn().mockResolvedValue(0),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
        },
        {
          provide: KafkaService,
          useValue: { publishAchievementUnlocked: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<GamificationService>(GamificationService);
    playerLevelRepo = module.get(getRepositoryToken(PlayerLevel));
  });

  describe('awardPoints', () => {
    it('should create new player level with tenantId when new signature is used', async () => {
      playerLevelRepo.findOne.mockResolvedValue(null);

      const result = await service.awardPoints('player-123', 'tenant-456', 100, 'bet_placed');

      expect(playerLevelRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: 'player-123',
          tenantId: 'tenant-456',
        }),
      );
      expect(result).not.toBeNull();
      expect(result?.tenantId).toBe('tenant-456');
      expect(result?.totalPoints).toBe(100); // Points are added after creation
    });

    it('should update existing player level without requiring tenantId', async () => {
      const existingLevel = {
        playerId: 'player-123',
        tenantId: 'tenant-456',
        currentLevel: 1,
        totalPoints: 50,
        currentLevelPoints: 50,
        pointsToNextLevel: 1000,
      };
      playerLevelRepo.findOne.mockResolvedValue(existingLevel);

      // Use old signature (without tenantId)
      const result = await service.awardPoints('player-123', 100, 'bet_placed');

      expect(result?.totalPoints).toBe(150);
      expect(result?.currentLevelPoints).toBe(150);
    });

    it('should return null when tenantId not provided for new player', async () => {
      playerLevelRepo.findOne.mockResolvedValue(null);

      // Use old signature without tenantId for new player
      const result = await service.awardPoints('player-123', 100, 'bet_placed');

      expect(result).toBeNull();
      expect(playerLevelRepo.create).not.toHaveBeenCalled();
    });

    it('should handle backward compatible signature (playerId, points, reason)', async () => {
      const existingLevel = {
        playerId: 'player-123',
        tenantId: 'tenant-456',
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };
      playerLevelRepo.findOne.mockResolvedValue(existingLevel);

      // Old signature: (playerId, points, reason)
      const result = await service.awardPoints('player-123', 50, 'achievement');

      expect(result?.totalPoints).toBe(50);
    });

    it('should handle new signature (playerId, tenantId, points, reason)', async () => {
      playerLevelRepo.findOne.mockResolvedValue(null);

      // New signature: (playerId, tenantId, points, reason)
      const result = await service.awardPoints('player-123', 'tenant-xyz', 100, 'bet_placed');

      expect(playerLevelRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: 'player-123',
          tenantId: 'tenant-xyz',
        }),
      );
    });

    it('should level up player when points exceed threshold', async () => {
      const existingLevel = {
        playerId: 'player-123',
        tenantId: 'tenant-456',
        currentLevel: 1,
        totalPoints: 900,
        currentLevelPoints: 900,
        pointsToNextLevel: 1000,
      };
      playerLevelRepo.findOne.mockResolvedValue(existingLevel);

      const result = await service.awardPoints('player-123', 'tenant-456', 200, 'big_win');

      expect(result?.currentLevel).toBe(2);
      expect(result?.totalPoints).toBe(1100);
    });
  });

  describe('getOrCreatePlayerLevel', () => {
    it('should return existing player level', async () => {
      const existingLevel = {
        playerId: 'player-123',
        tenantId: 'tenant-456',
        currentLevel: 5,
        totalPoints: 5000,
      };
      playerLevelRepo.findOne.mockResolvedValue(existingLevel);

      const result = await service.getOrCreatePlayerLevel('player-123');

      expect(result).toEqual(existingLevel);
    });

    it('should create new player level when tenantId provided', async () => {
      playerLevelRepo.findOne.mockResolvedValue(null);

      const result = await service.getOrCreatePlayerLevel('player-123', 'tenant-456');

      expect(playerLevelRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: 'player-123',
          tenantId: 'tenant-456',
        }),
      );
      expect(playerLevelRepo.save).toHaveBeenCalled();
    });

    it('should return null when player not found and no tenantId', async () => {
      playerLevelRepo.findOne.mockResolvedValue(null);

      const result = await service.getOrCreatePlayerLevel('player-123');

      expect(result).toBeNull();
      expect(playerLevelRepo.create).not.toHaveBeenCalled();
    });
  });
});
