import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { GamificationService } from '../src/modules/gamification/gamification.service';
import { Achievement } from '../src/modules/gamification/entities/achievement.entity';
import { PlayerAchievement } from '../src/modules/gamification/entities/player-achievement.entity';
import { PlayerLevel } from '../src/modules/gamification/entities/player-level.entity';
import { Leaderboard, LeaderboardType, LeaderboardMetric } from '../src/modules/gamification/entities/leaderboard.entity';
import { LeaderboardEntry } from '../src/modules/gamification/entities/leaderboard-entry.entity';
import { Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';

describe('GamificationService - Leaderboards', () => {
  let service: GamificationService;
  let leaderboardRepo: Repository<Leaderboard>;
  let leaderboardEntryRepo: Repository<LeaderboardEntry>;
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
    leaderboardRepo = module.get(getRepositoryToken(Leaderboard));
    leaderboardEntryRepo = module.get(getRepositoryToken(LeaderboardEntry));
    eventEmitter = module.get(EventEmitter2);
  });

  describe('Leaderboard Creation', () => {
    it('should create a new leaderboard successfully', async () => {
      const tenantId = 'tenant-1';
      const leaderboardData = {
        name: 'Weekly Wagering Leaders',
        type: LeaderboardType.WEEKLY,
        metric: LeaderboardMetric.WAGERING,
        period: '2024-W01',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-08'),
        prizes: [
          { rank: 1, reward: 'cash', amount: 1000 },
          { rank: 2, reward: 'cash', amount: 500 },
          { rank: 3, reward: 'cash', amount: 250 },
        ],
        isActive: true,
      };

      mockLeaderboardRepo.findOne.mockResolvedValue(null);
      mockLeaderboardRepo.create.mockReturnValue(leaderboardData);
      mockLeaderboardRepo.save.mockResolvedValue({
        id: 'lb-1',
        tenantId,
        ...leaderboardData,
      });

      const result = await service.createLeaderboard(tenantId, leaderboardData);

      expect(result.id).toBe('lb-1');
      expect(result.name).toBe('Weekly Wagering Leaders');
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('leaderboard.created', {
        tenantId,
        leaderboardId: 'lb-1',
        type: LeaderboardType.WEEKLY,
        metric: LeaderboardMetric.WAGERING,
      });
    });

    it('should prevent duplicate leaderboards', async () => {
      const tenantId = 'tenant-1';
      const leaderboardData = {
        name: 'Daily Points',
        type: LeaderboardType.DAILY,
        metric: LeaderboardMetric.POINTS,
        period: '2024-01-01',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-02'),
        prizes: [],
      };

      mockLeaderboardRepo.findOne.mockResolvedValue({ id: 'existing-lb' });

      await expect(
        service.createLeaderboard(tenantId, leaderboardData)
      ).rejects.toThrow(BadRequestException);
    });

    it('should validate date range on creation', async () => {
      const tenantId = 'tenant-1';
      const invalidData = {
        name: 'Invalid Leaderboard',
        type: LeaderboardType.MONTHLY,
        metric: LeaderboardMetric.WINS,
        period: '2024-01',
        startDate: new Date('2024-01-15'),
        endDate: new Date('2024-01-10'), // End before start
        prizes: [],
      };

      mockLeaderboardRepo.findOne.mockResolvedValue(null);

      await expect(
        service.createLeaderboard(tenantId, invalidData)
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Leaderboard Updates', () => {
    it('should update player score and recalculate ranks', async () => {
      const leaderboardId = 'lb-1';
      const playerId = 'player-1';
      const playerName = 'John Doe';
      const score = 5000;

      mockLeaderboardEntryRepo.findOne.mockResolvedValue(null);
      mockLeaderboardEntryRepo.create.mockReturnValue({
        id: 'entry-1',
        leaderboardId,
        playerId,
        playerName,
        score,
        rank: 0,
      });
      mockLeaderboardEntryRepo.save.mockResolvedValue({
        id: 'entry-1',
        leaderboardId,
        playerId,
        playerName,
        score,
        rank: 1,
      });

      // Mock existing entries for rank recalculation
      mockLeaderboardEntryRepo.find.mockResolvedValue([
        { id: 'entry-1', leaderboardId, playerId, playerName, score, rank: 0 },
      ]);

      await service.updateLeaderboard(leaderboardId, playerId, playerName, score);

      expect(mockLeaderboardEntryRepo.save).toHaveBeenCalled();
      expect(mockLeaderboardEntryRepo.find).toHaveBeenCalledWith({
        where: { leaderboardId },
        order: { score: 'DESC' },
      });
    });

    it('should update existing player score correctly', async () => {
      const leaderboardId = 'lb-2';
      const existingEntry = {
        id: 'entry-2',
        leaderboardId,
        playerId: 'player-2',
        playerName: 'Jane Smith',
        score: 3000,
        rank: 2,
      };

      mockLeaderboardEntryRepo.findOne.mockResolvedValue(existingEntry);
      mockLeaderboardEntryRepo.save.mockResolvedValue({
        ...existingEntry,
        score: 8000,
        rank: 1,
      });
      mockLeaderboardEntryRepo.find.mockResolvedValue([
        { ...existingEntry, score: 8000, rank: 0 },
      ]);

      await service.updateLeaderboard(leaderboardId, 'player-2', 'Jane Smith', 8000);

      expect(mockLeaderboardEntryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ score: 8000 })
      );
    });
  });

  describe('Leaderboard Rankings - 100% Accuracy Tests', () => {
    it('should rank players correctly in descending score order', async () => {
      const leaderboardId = 'lb-3';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 1000, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 5000, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 3000, rank: 0 },
        { id: 'e4', leaderboardId, playerId: 'p4', playerName: 'Player 4', score: 7000, rank: 0 },
        { id: 'e5', leaderboardId, playerId: 'p5', playerName: 'Player 5', score: 2000, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(
        [...entries].sort((a, b) => b.score - a.score)
      );

      let savedEntries: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedEntries.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify rankings are correct
      expect(savedEntries.length).toBe(5);
      expect(savedEntries[0].rank).toBe(1); // 7000 score
      expect(savedEntries[1].rank).toBe(2); // 5000 score
      expect(savedEntries[2].rank).toBe(3); // 3000 score
      expect(savedEntries[3].rank).toBe(4); // 2000 score
      expect(savedEntries[4].rank).toBe(5); // 1000 score
    });

    it('should handle identical scores with sequential rankings', async () => {
      const leaderboardId = 'lb-4';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 5000, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 5000, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 5000, rank: 0 },
        { id: 'e4', leaderboardId, playerId: 'p4', playerName: 'Player 4', score: 3000, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries);

      let savedEntries: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedEntries.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // All three 5000 scores should get ranks 1, 2, 3
      expect(savedEntries[0].rank).toBe(1);
      expect(savedEntries[1].rank).toBe(2);
      expect(savedEntries[2].rank).toBe(3);
      // Next different score gets rank 4
      expect(savedEntries[3].rank).toBe(4);
    });

    it('should maintain ranking accuracy with large dataset', async () => {
      const leaderboardId = 'lb-5';
      const entries = [];
      for (let i = 1; i <= 100; i++) {
        entries.push({
          id: `e${i}`,
          leaderboardId,
          playerId: `p${i}`,
          playerName: `Player ${i}`,
          score: Math.floor(Math.random() * 100000),
          rank: 0,
        });
      }

      const sortedEntries = [...entries].sort((a, b) => b.score - a.score);
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);

      let savedEntries: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedEntries.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify all rankings are sequential from 1 to 100
      expect(savedEntries.length).toBe(100);
      for (let i = 0; i < 100; i++) {
        expect(savedEntries[i].rank).toBe(i + 1);
      }

      // Verify rankings are in correct order by score
      for (let i = 0; i < savedEntries.length - 1; i++) {
        expect(savedEntries[i].score).toBeGreaterThanOrEqual(savedEntries[i + 1].score);
      }
    });

    it('should retrieve leaderboard with correct rank ordering', async () => {
      const leaderboardId = 'lb-6';
      const rankedEntries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'First', score: 10000, rank: 1 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Second', score: 8000, rank: 2 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Third', score: 6000, rank: 3 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(rankedEntries);

      const result = await service.getLeaderboard(leaderboardId, 100);

      expect(result.length).toBe(3);
      expect(result[0].rank).toBe(1);
      expect(result[1].rank).toBe(2);
      expect(result[2].rank).toBe(3);
      expect(mockLeaderboardEntryRepo.find).toHaveBeenCalledWith({
        where: { leaderboardId },
        order: { rank: 'ASC' },
        take: 100,
      });
    });

    it('should get player rank accurately', async () => {
      const leaderboardId = 'lb-7';
      const playerId = 'player-7';
      const entry = {
        id: 'e7',
        leaderboardId,
        playerId,
        playerName: 'Player 7',
        score: 4500,
        rank: 15,
      };

      mockLeaderboardEntryRepo.findOne.mockResolvedValue(entry);

      const rank = await service.getPlayerRank(leaderboardId, playerId);

      expect(rank).toBe(15);
      expect(mockLeaderboardEntryRepo.findOne).toHaveBeenCalledWith({
        where: { leaderboardId, playerId },
      });
    });

    it('should return null for player not on leaderboard', async () => {
      const leaderboardId = 'lb-8';
      const playerId = 'player-unknown';

      mockLeaderboardEntryRepo.findOne.mockResolvedValue(null);

      const rank = await service.getPlayerRank(leaderboardId, playerId);

      expect(rank).toBeNull();
    });

    it('should handle zero scores in ranking', async () => {
      const leaderboardId = 'lb-9';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 1000, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 0, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 500, rank: 0 },
      ];

      const sortedEntries = [...entries].sort((a, b) => b.score - a.score);
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);

      let savedEntries: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedEntries.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      expect(savedEntries[0].rank).toBe(1); // 1000
      expect(savedEntries[1].rank).toBe(2); // 500
      expect(savedEntries[2].rank).toBe(3); // 0
    });
  });

  describe('Leaderboard Retrieval', () => {
    it('should respect limit parameter when retrieving leaderboard', async () => {
      const leaderboardId = 'lb-10';
      const entries = Array.from({ length: 50 }, (_, i) => ({
        id: `e${i}`,
        leaderboardId,
        playerId: `p${i}`,
        playerName: `Player ${i}`,
        score: 1000 - i * 10,
        rank: i + 1,
      }));

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries.slice(0, 10));

      const result = await service.getLeaderboard(leaderboardId, 10);

      expect(result.length).toBe(10);
      expect(mockLeaderboardEntryRepo.find).toHaveBeenCalledWith({
        where: { leaderboardId },
        order: { rank: 'ASC' },
        take: 10,
      });
    });

    it('should use default limit of 100', async () => {
      const leaderboardId = 'lb-11';
      mockLeaderboardEntryRepo.find.mockResolvedValue([]);

      await service.getLeaderboard(leaderboardId);

      expect(mockLeaderboardEntryRepo.find).toHaveBeenCalledWith({
        where: { leaderboardId },
        order: { rank: 'ASC' },
        take: 100,
      });
    });
  });
});
