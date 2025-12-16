import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { GamificationService } from '../src/modules/gamification/gamification.service';
import {
  Achievement,
  AchievementType,
  AchievementRarity
} from '../src/modules/gamification/entities/achievement.entity';
import { PlayerAchievement } from '../src/modules/gamification/entities/player-achievement.entity';
import { PlayerLevel } from '../src/modules/gamification/entities/player-level.entity';
import { Leaderboard, LeaderboardType, LeaderboardMetric } from '../src/modules/gamification/entities/leaderboard.entity';
import { LeaderboardEntry } from '../src/modules/gamification/entities/leaderboard-entry.entity';
import { Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';

describe('GamificationService - Achievements', () => {
  let service: GamificationService;
  let achievementRepo: Repository<Achievement>;
  let playerAchievementRepo: Repository<PlayerAchievement>;
  let playerLevelRepo: Repository<PlayerLevel>;
  let leaderboardRepo: Repository<Leaderboard>;
  let leaderboardEntryRepo: Repository<LeaderboardEntry>;
  let eventEmitter: EventEmitter2;

  const mockAchievementRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockPlayerAchievementRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    })),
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
    achievementRepo = module.get(getRepositoryToken(Achievement));
    playerAchievementRepo = module.get(getRepositoryToken(PlayerAchievement));
    playerLevelRepo = module.get(getRepositoryToken(PlayerLevel));
    leaderboardRepo = module.get(getRepositoryToken(Leaderboard));
    leaderboardEntryRepo = module.get(getRepositoryToken(LeaderboardEntry));
    eventEmitter = module.get(EventEmitter2);
  });

  describe('Achievement System', () => {
    it('should check and unlock first deposit achievement', async () => {
      const playerId = 'player-1';
      const achievement = {
        id: 'ach-1',
        tenantId: 'tenant-1',
        name: 'First Deposit',
        description: 'Make your first deposit',
        type: AchievementType.FIRST_DEPOSIT,
        rarity: AchievementRarity.COMMON,
        pointsReward: 100,
        criteria: { metric: 'total_deposits', threshold: 1 },
        isActive: true,
      };

      const playerAchievement = {
        id: 'pa-1',
        playerId,
        achievementId: 'ach-1',
        progress: 0,
        isCompleted: false,
      };

      mockAchievementRepo.find.mockResolvedValue([achievement]);
      mockPlayerAchievementRepo.findOne.mockResolvedValue(null);
      mockPlayerAchievementRepo.create.mockReturnValue(playerAchievement);
      mockPlayerAchievementRepo.save.mockResolvedValue({
        ...playerAchievement,
        progress: 1,
        isCompleted: true,
        completedAt: new Date(),
      });

      // Mock player level for points award
      const playerLevel = {
        id: 'pl-1',
        playerId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };
      mockPlayerLevelRepo.findOne.mockResolvedValue(playerLevel);
      mockPlayerLevelRepo.save.mockResolvedValue({
        ...playerLevel,
        totalPoints: 100,
        currentLevelPoints: 100,
      });

      await service.checkAchievements(playerId, 'total_deposits', 1);

      expect(mockPlayerAchievementRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('achievement.unlocked', {
        playerId,
        achievementId: 'ach-1',
        achievementName: 'First Deposit',
        pointsAwarded: 100,
      });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('player.pointsAwarded', expect.any(Object));
    });

    it('should track achievement progress without unlocking', async () => {
      const playerId = 'player-2';
      const achievement = {
        id: 'ach-2',
        tenantId: 'tenant-1',
        name: 'High Roller',
        description: 'Wager $10,000',
        type: AchievementType.WAGERING,
        rarity: AchievementRarity.EPIC,
        pointsReward: 500,
        criteria: { metric: 'total_wager', threshold: 10000 },
        isActive: true,
      };

      const playerAchievement = {
        id: 'pa-2',
        playerId,
        achievementId: 'ach-2',
        progress: 5000,
        isCompleted: false,
      };

      mockAchievementRepo.find.mockResolvedValue([achievement]);
      mockPlayerAchievementRepo.findOne.mockResolvedValue(playerAchievement);
      mockPlayerAchievementRepo.save.mockResolvedValue({
        ...playerAchievement,
        progress: 7500,
      });

      await service.checkAchievements(playerId, 'total_wager', 7500);

      expect(mockPlayerAchievementRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          progress: 7500,
          isCompleted: false,
        })
      );
      expect(mockEventEmitter.emit).not.toHaveBeenCalledWith(
        'achievement.unlocked',
        expect.any(Object)
      );
    });

    it('should not re-unlock already completed achievements', async () => {
      const playerId = 'player-3';
      const achievement = {
        id: 'ach-3',
        tenantId: 'tenant-1',
        name: 'First Win',
        type: AchievementType.FIRST_WIN,
        rarity: AchievementRarity.COMMON,
        pointsReward: 50,
        criteria: { metric: 'total_wins', threshold: 1 },
        isActive: true,
      };

      const completedAchievement = {
        id: 'pa-3',
        playerId,
        achievementId: 'ach-3',
        progress: 1,
        isCompleted: true,
        completedAt: new Date(),
      };

      mockAchievementRepo.find.mockResolvedValue([achievement]);
      mockPlayerAchievementRepo.findOne.mockResolvedValue(completedAchievement);

      await service.checkAchievements(playerId, 'total_wins', 5);

      expect(mockPlayerAchievementRepo.save).not.toHaveBeenCalled();
      expect(mockEventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should handle multiple achievements for same metric', async () => {
      const playerId = 'player-4';
      const achievements = [
        {
          id: 'ach-4a',
          tenantId: 'tenant-1',
          name: 'Win Streak Bronze',
          type: AchievementType.STREAK,
          rarity: AchievementRarity.COMMON,
          pointsReward: 100,
          criteria: { metric: 'win_streak', threshold: 5 },
          isActive: true,
        },
        {
          id: 'ach-4b',
          tenantId: 'tenant-1',
          name: 'Win Streak Silver',
          type: AchievementType.STREAK,
          rarity: AchievementRarity.RARE,
          pointsReward: 250,
          criteria: { metric: 'win_streak', threshold: 10 },
          isActive: true,
        },
      ];

      mockAchievementRepo.find.mockResolvedValue(achievements);
      mockPlayerAchievementRepo.findOne
        .mockResolvedValueOnce(null) // Bronze not started
        .mockResolvedValueOnce(null); // Silver not started

      const bronzeAchievement = {
        id: 'pa-4a',
        playerId,
        achievementId: 'ach-4a',
        progress: 0,
        isCompleted: false,
      };
      const silverAchievement = {
        id: 'pa-4b',
        playerId,
        achievementId: 'ach-4b',
        progress: 0,
        isCompleted: false,
      };

      mockPlayerAchievementRepo.create
        .mockReturnValueOnce(bronzeAchievement)
        .mockReturnValueOnce(silverAchievement);

      mockPlayerAchievementRepo.save
        .mockResolvedValueOnce({ ...bronzeAchievement, progress: 10, isCompleted: true })
        .mockResolvedValueOnce({ ...silverAchievement, progress: 10, isCompleted: true });

      const playerLevel = {
        id: 'pl-4',
        playerId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: 1000,
      };
      mockPlayerLevelRepo.findOne.mockResolvedValue(playerLevel);
      mockPlayerLevelRepo.save.mockResolvedValue(playerLevel);

      await service.checkAchievements(playerId, 'win_streak', 10);

      expect(mockEventEmitter.emit).toHaveBeenCalledTimes(4); // 2 achievements * 2 events each
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('achievement.unlocked',
        expect.objectContaining({ achievementName: 'Win Streak Bronze' })
      );
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('achievement.unlocked',
        expect.objectContaining({ achievementName: 'Win Streak Silver' })
      );
    });

    it('should retrieve player achievements with details', async () => {
      const playerId = 'player-5';
      const achievements = [
        {
          id: 'pa-5a',
          playerId,
          achievementId: 'ach-5a',
          progress: 100,
          isCompleted: true,
          completedAt: new Date(),
          achievement: {
            id: 'ach-5a',
            name: 'Bronze Badge',
            description: 'Complete 100 games',
            type: AchievementType.GAME_SPECIFIC,
            rarity: AchievementRarity.COMMON,
            pointsReward: 200,
          },
        },
        {
          id: 'pa-5b',
          playerId,
          achievementId: 'ach-5b',
          progress: 50,
          isCompleted: false,
          completedAt: null,
          achievement: {
            id: 'ach-5b',
            name: 'Silver Badge',
            description: 'Complete 500 games',
            type: AchievementType.GAME_SPECIFIC,
            rarity: AchievementRarity.RARE,
            pointsReward: 1000,
          },
        },
      ];

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue(achievements),
      };
      mockPlayerAchievementRepo.createQueryBuilder.mockReturnValue(queryBuilder);

      const result = await service.getPlayerAchievements(playerId);

      expect(result).toEqual(achievements);
      expect(result.length).toBe(2);
      expect(result[0].isCompleted).toBe(true);
      expect(result[1].isCompleted).toBe(false);
    });
  });
});
