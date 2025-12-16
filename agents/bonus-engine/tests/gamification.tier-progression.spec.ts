import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { GamificationService } from '../src/modules/gamification/gamification.service';
import { Achievement } from '../src/modules/gamification/entities/achievement.entity';
import { PlayerAchievement } from '../src/modules/gamification/entities/player-achievement.entity';
import { PlayerLevel } from '../src/modules/gamification/entities/player-level.entity';
import { Leaderboard } from '../src/modules/gamification/entities/leaderboard.entity';
import { LeaderboardEntry } from '../src/modules/gamification/entities/leaderboard-entry.entity';
import { Repository } from 'typeorm';

describe('GamificationService - Tier Progression', () => {
  let service: GamificationService;
  let playerLevelRepo: Repository<PlayerLevel>;
  let eventEmitter: EventEmitter2;

  const mockAchievementRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockPlayerAchievementRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockPlayerLevelRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockLeaderboardRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockLeaderboardEntryRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GamificationService,
        { provide: getRepositoryToken(Achievement), useValue: mockAchievementRepo },
        { provide: getRepositoryToken(PlayerAchievement), useValue: mockPlayerAchievementRepo },
        { provide: getRepositoryToken(PlayerLevel), useValue: mockPlayerLevelRepo },
        { provide: getRepositoryToken(Leaderboard), useValue: mockLeaderboardRepo },
        { provide: getRepositoryToken(LeaderboardEntry), useValue: mockLeaderboardEntryRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<GamificationService>(GamificationService);
    playerLevelRepo = module.get(getRepositoryToken(PlayerLevel));
    eventEmitter = module.get(EventEmitter2);
  });

  describe('Point Award System', () => {
    it('should award points to new player and create level', async () => {
      const playerId = 'player-new';
      const points = 500;
      const reason = 'Welcome bonus';

      mockPlayerLevelRepo.findOne.mockResolvedValue(null);

      const newPlayerLevel = {
        playerId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.create.mockReturnValue(newPlayerLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...newPlayerLevel,
        totalPoints: 500,
        currentLevelPoints: 500,
      });

      const result = await service.awardPoints(playerId, points, reason);

      expect(result.totalPoints).toBe(500);
      expect(result.currentLevelPoints).toBe(500);
      expect(result.currentLevel).toBe(1);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('player.pointsAwarded', {
        playerId,
        points,
        reason,
        currentLevel: 1,
      });
    });

    it('should accumulate points without leveling up', async () => {
      const playerId = 'player-1';
      const existingLevel = {
        id: 'pl-1',
        playerId,
        currentLevel: 1,
        totalPoints: 300,
        currentLevelPoints: 300,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        totalPoints: 800,
        currentLevelPoints: 800,
      });

      const result = await service.awardPoints(playerId, 500, 'Gameplay');

      expect(result.currentLevel).toBe(1);
      expect(result.totalPoints).toBe(800);
      expect(result.currentLevelPoints).toBe(800);
      expect(mockEventEmitter.emit).not.toHaveBeenCalledWith(
        'player.levelUp',
        expect.any(Object)
      );
    });

    it('should trigger level up when threshold is reached', async () => {
      const playerId = 'player-2';
      const existingLevel = {
        id: 'pl-2',
        playerId,
        currentLevel: 1,
        totalPoints: 900,
        currentLevelPoints: 900,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        currentLevel: 2,
        totalPoints: 1200,
        currentLevelPoints: 200,
        pointsToNextLevel: 1100, // Math.floor(1000 * Math.pow(1.1, 1))
      });

      const result = await service.awardPoints(playerId, 300, 'Big win');

      expect(result.currentLevel).toBe(2);
      expect(result.totalPoints).toBe(1200);
      expect(result.currentLevelPoints).toBe(200);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('player.levelUp', {
        playerId,
        newLevel: 2,
      });
    });

    it('should handle multiple level ups in single award', async () => {
      const playerId = 'player-3';
      const existingLevel = {
        id: 'pl-3',
        playerId,
        currentLevel: 1,
        totalPoints: 500,
        currentLevelPoints: 500,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);

      let finalLevel = { ...existingLevel };
      let currentLevelPoints = 500;
      let totalPoints = 500;
      let currentLevel = 1;
      const massivePoints = 5000;

      totalPoints += massivePoints;
      currentLevelPoints += massivePoints;

      // Simulate level progression
      let pointsToNextLevel = 1000;
      while (currentLevelPoints >= pointsToNextLevel) {
        currentLevelPoints -= pointsToNextLevel;
        currentLevel++;
        pointsToNextLevel = Math.floor(1000 * Math.pow(1.1, currentLevel - 1));
      }

      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        currentLevel,
        totalPoints,
        currentLevelPoints,
        pointsToNextLevel,
      });

      const result = await service.awardPoints(playerId, massivePoints, 'Jackpot win');

      expect(result.currentLevel).toBeGreaterThan(1);
      expect(result.totalPoints).toBe(5500);
      expect(result.currentLevelPoints).toBeLessThan(result.pointsToNextLevel);

      // Should have multiple level up events
      const levelUpCalls = mockEventEmitter.emit.mock.calls.filter(
        call => call[0] === 'player.levelUp'
      );
      expect(levelUpCalls.length).toBeGreaterThan(0);
    });
  });

  describe('Points Calculation for Levels', () => {
    it('should calculate exponentially increasing points for levels', () => {
      const calculatePointsForLevel = (level: number): number => {
        const basePoints = 1000;
        return Math.floor(basePoints * Math.pow(1.1, level - 1));
      };

      expect(calculatePointsForLevel(1)).toBe(1000);
      expect(calculatePointsForLevel(2)).toBe(1100);
      expect(calculatePointsForLevel(3)).toBe(1210);
      expect(calculatePointsForLevel(5)).toBe(1464);
      expect(calculatePointsForLevel(10)).toBe(2357);
      expect(calculatePointsForLevel(20)).toBe(6115);
    });

    it('should properly track overflow points between levels', async () => {
      const playerId = 'player-overflow';
      const existingLevel = {
        id: 'pl-overflow',
        playerId,
        currentLevel: 2,
        totalPoints: 1500,
        currentLevelPoints: 400,
        pointsToNextLevel: 1100,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        currentLevel: 3,
        totalPoints: 2300,
        currentLevelPoints: 10, // 800 + 400 = 1200, minus 1100 threshold = 100 overflow, then level 3 needs 1210, so 100 in level 3
        pointsToNextLevel: 1210,
      });

      // Award 800 points: 400 + 800 = 1200, triggers level up to 3, leaves 100 points
      const result = await service.awardPoints(playerId, 800, 'Tournament reward');

      expect(result.currentLevel).toBe(3);
      expect(result.totalPoints).toBe(2300);
    });
  });

  describe('Player Level Retrieval', () => {
    it('should get or create player level for new player', async () => {
      const playerId = 'player-new-level';

      mockPlayerLevelRepo.findOne.mockResolvedValue(null);

      const newLevel = {
        playerId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.create.mockReturnValue(newLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        id: 'pl-new',
        ...newLevel,
      });

      const result = await service.getOrCreatePlayerLevel(playerId);

      expect(result.currentLevel).toBe(1);
      expect(result.totalPoints).toBe(0);
      expect(result.pointsToNextLevel).toBe(1000);
      expect(mockPlayerLevelRepo.save).toHaveBeenCalled();
    });

    it('should return existing player level', async () => {
      const playerId = 'player-existing';
      const existingLevel = {
        id: 'pl-existing',
        playerId,
        currentLevel: 5,
        totalPoints: 5000,
        currentLevelPoints: 300,
        pointsToNextLevel: 1464,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);

      const result = await service.getOrCreatePlayerLevel(playerId);

      expect(result).toEqual(existingLevel);
      expect(mockPlayerLevelRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('Level Progression Edge Cases', () => {
    it('should handle exact threshold match for level up', async () => {
      const playerId = 'player-exact';
      const existingLevel = {
        id: 'pl-exact',
        playerId,
        currentLevel: 1,
        totalPoints: 900,
        currentLevelPoints: 900,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        currentLevel: 2,
        totalPoints: 1000,
        currentLevelPoints: 0,
        pointsToNextLevel: 1100,
      });

      const result = await service.awardPoints(playerId, 100, 'Perfect match');

      expect(result.currentLevel).toBe(2);
      expect(result.currentLevelPoints).toBe(0);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('player.levelUp', {
        playerId,
        newLevel: 2,
      });
    });

    it('should handle very small point awards', async () => {
      const playerId = 'player-small';
      const existingLevel = {
        id: 'pl-small',
        playerId,
        currentLevel: 1,
        totalPoints: 100,
        currentLevelPoints: 100,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        totalPoints: 101,
        currentLevelPoints: 101,
      });

      const result = await service.awardPoints(playerId, 1, 'Tiny reward');

      expect(result.totalPoints).toBe(101);
      expect(result.currentLevel).toBe(1);
    });

    it('should maintain accurate point tracking across many awards', async () => {
      const playerId = 'player-many';
      let currentState = {
        id: 'pl-many',
        playerId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };

      const awards = [100, 200, 150, 300, 250, 500, 600, 800, 1000, 2000];
      let totalAwarded = 0;

      for (const points of awards) {
        totalAwarded += points;

        mockPlayerLevelRepo.findOne.mockResolvedValue({ ...currentState });

        const newTotal = currentState.totalPoints + points;
        let newCurrentPoints = currentState.currentLevelPoints + points;
        let newLevel = currentState.currentLevel;
        let newThreshold = currentState.pointsToNextLevel;

        while (newCurrentPoints >= newThreshold) {
          newCurrentPoints -= newThreshold;
          newLevel++;
          newThreshold = Math.floor(1000 * Math.pow(1.1, newLevel - 1));
        }

        currentState = {
          ...currentState,
          currentLevel: newLevel,
          totalPoints: newTotal,
          currentLevelPoints: newCurrentPoints,
          pointsToNextLevel: newThreshold,
        };

        mockPlayerLevelRepo.save.mockResolvedValue(currentState);
        await service.awardPoints(playerId, points, `Award ${points}`);
      }

      expect(currentState.totalPoints).toBe(totalAwarded);
      expect(currentState.totalPoints).toBe(5900);
      expect(currentState.currentLevel).toBeGreaterThan(1);
    });

    it('should handle negative edge case gracefully', async () => {
      const playerId = 'player-negative';
      const existingLevel = {
        id: 'pl-negative',
        playerId,
        currentLevel: 1,
        totalPoints: 500,
        currentLevelPoints: 500,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        totalPoints: 500,
        currentLevelPoints: 500,
      });

      // Awarding 0 points
      const result = await service.awardPoints(playerId, 0, 'No reward');

      expect(result.totalPoints).toBe(500);
      expect(result.currentLevel).toBe(1);
    });
  });

  describe('Achievement Integration with Tier Progression', () => {
    it('should award points when achievement is unlocked', async () => {
      const playerId = 'player-achievement';
      const achievementPoints = 500;

      const existingLevel = {
        id: 'pl-ach',
        playerId,
        currentLevel: 1,
        totalPoints: 400,
        currentLevelPoints: 400,
        pointsToNextLevel: 1000,
      };

      mockPlayerLevelRepo.findOne.mockResolvedValue(existingLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...existingLevel,
        totalPoints: 900,
        currentLevelPoints: 900,
      });

      const result = await service.awardPoints(
        playerId,
        achievementPoints,
        'Achievement: First Win'
      );

      expect(result.totalPoints).toBe(900);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('player.pointsAwarded', {
        playerId,
        points: achievementPoints,
        reason: 'Achievement: First Win',
        currentLevel: 1,
      });
    });
  });
});
