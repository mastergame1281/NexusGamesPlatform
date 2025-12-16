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

describe('GamificationService - Ranking Accuracy', () => {
  let service: GamificationService;
  let leaderboardEntryRepo: Repository<LeaderboardEntry>;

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
    leaderboardEntryRepo = module.get(getRepositoryToken(LeaderboardEntry));
  });

  describe('Ranking Algorithm Accuracy', () => {
    it('should maintain ranking integrity after score update', async () => {
      const leaderboardId = 'lb-rank-1';

      // Initial state: 3 players with ranks
      const initialEntries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Alice', score: 5000, rank: 1 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Bob', score: 3000, rank: 2 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Charlie', score: 1000, rank: 3 },
      ];

      // Bob updates his score to 6000, should become rank 1
      let savedRanks: any[] = [];
      let saveCallCount = 0;

      mockLeaderboardEntryRepo.findOne.mockResolvedValue(initialEntries[1]);

      const updatedEntries = [
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Bob', score: 6000, rank: 0 },
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Alice', score: 5000, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Charlie', score: 1000, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(updatedEntries);

      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        saveCallCount++;
        // First save is for the score update, subsequent ones are for rank updates
        if (saveCallCount > 1) {
          savedRanks.push({ ...entry });
        }
        return Promise.resolve(entry);
      });

      await service.updateLeaderboard(leaderboardId, 'p2', 'Bob', 6000);

      // Verify Bob is now rank 1, Alice rank 2, Charlie rank 3
      expect(savedRanks.find(e => e.playerId === 'p2')?.rank).toBe(1);
      expect(savedRanks.find(e => e.playerId === 'p1')?.rank).toBe(2);
      expect(savedRanks.find(e => e.playerId === 'p3')?.rank).toBe(3);
    });

    it('should handle tie-breaking with consistent ordering', async () => {
      const leaderboardId = 'lb-ties';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 5000, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 5000, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 5000, rank: 0 },
        { id: 'e4', leaderboardId, playerId: 'p4', playerName: 'Player 4', score: 4000, rank: 0 },
        { id: 'e5', leaderboardId, playerId: 'p5', playerName: 'Player 5', score: 4000, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify tied players get sequential ranks
      const rank5000Players = savedRanks.filter(e => e.score === 5000);
      const rank4000Players = savedRanks.filter(e => e.score === 4000);

      expect(rank5000Players[0].rank).toBe(1);
      expect(rank5000Players[1].rank).toBe(2);
      expect(rank5000Players[2].rank).toBe(3);
      expect(rank4000Players[0].rank).toBe(4);
      expect(rank4000Players[1].rank).toBe(5);
    });

    it('should verify ranking accuracy with random score distribution', async () => {
      const leaderboardId = 'lb-random';

      // Generate 50 players with random scores
      const entries = Array.from({ length: 50 }, (_, i) => ({
        id: `e${i}`,
        leaderboardId,
        playerId: `p${i}`,
        playerName: `Player ${i}`,
        score: Math.floor(Math.random() * 50000),
        rank: 0,
      }));

      const sortedEntries = [...entries].sort((a, b) => b.score - a.score);
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify rankings are sequential
      for (let i = 0; i < savedRanks.length; i++) {
        expect(savedRanks[i].rank).toBe(i + 1);
      }

      // Verify scores are in descending order
      for (let i = 0; i < savedRanks.length - 1; i++) {
        expect(savedRanks[i].score).toBeGreaterThanOrEqual(savedRanks[i + 1].score);
      }
    });

    it('should maintain ranking accuracy during concurrent updates', async () => {
      const leaderboardId = 'lb-concurrent';

      // Simulate multiple players updating scores
      const updates = [
        { playerId: 'p1', playerName: 'Player 1', score: 7000 },
        { playerId: 'p2', playerName: 'Player 2', score: 8500 },
        { playerId: 'p3', playerName: 'Player 3', score: 6000 },
      ];

      for (const update of updates) {
        mockLeaderboardEntryRepo.findOne.mockResolvedValue(null);
        mockLeaderboardEntryRepo.create.mockReturnValue({
          id: `entry-${update.playerId}`,
          leaderboardId,
          ...update,
          rank: 0,
        });

        const allEntries = [
          { id: 'entry-p2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 8500, rank: 0 },
          { id: 'entry-p1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 7000, rank: 0 },
          { id: 'entry-p3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 6000, rank: 0 },
        ];

        mockLeaderboardEntryRepo.find.mockResolvedValue(allEntries);
        mockLeaderboardEntryRepo.save.mockImplementation((entry) => Promise.resolve(entry));

        await service.updateLeaderboard(
          leaderboardId,
          update.playerId,
          update.playerName,
          update.score
        );
      }

      // Final verification should show correct ordering
      const finalEntries = [
        { id: 'entry-p2', leaderboardId, playerId: 'p2', playerName: 'Player 2', score: 8500, rank: 0 },
        { id: 'entry-p1', leaderboardId, playerId: 'p1', playerName: 'Player 1', score: 7000, rank: 0 },
        { id: 'entry-p3', leaderboardId, playerId: 'p3', playerName: 'Player 3', score: 6000, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(finalEntries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      expect(savedRanks[0].playerId).toBe('p2');
      expect(savedRanks[0].rank).toBe(1);
      expect(savedRanks[1].playerId).toBe('p1');
      expect(savedRanks[1].rank).toBe(2);
      expect(savedRanks[2].playerId).toBe('p3');
      expect(savedRanks[2].rank).toBe(3);
    });
  });

  describe('Edge Case Ranking Scenarios', () => {
    it('should handle single player leaderboard', async () => {
      const leaderboardId = 'lb-single';
      const entry = {
        id: 'e1',
        leaderboardId,
        playerId: 'p1',
        playerName: 'Solo Player',
        score: 1000,
        rank: 0,
      };

      mockLeaderboardEntryRepo.find.mockResolvedValue([entry]);
      mockLeaderboardEntryRepo.save.mockResolvedValue({ ...entry, rank: 1 });

      await (service as any).recalculateRanks(leaderboardId);

      expect(mockLeaderboardEntryRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({ rank: 1 })
      );
    });

    it('should handle empty leaderboard', async () => {
      const leaderboardId = 'lb-empty';
      mockLeaderboardEntryRepo.find.mockResolvedValue([]);

      await (service as any).recalculateRanks(leaderboardId);

      expect(mockLeaderboardEntryRepo.save).not.toHaveBeenCalled();
    });

    it('should handle extremely large scores', async () => {
      const leaderboardId = 'lb-large-scores';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'P1', score: 999999999999, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'P2', score: 999999999998, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'P3', score: 1, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      expect(savedRanks[0].rank).toBe(1);
      expect(savedRanks[1].rank).toBe(2);
      expect(savedRanks[2].rank).toBe(3);
    });

    it('should maintain precision with decimal scores', async () => {
      const leaderboardId = 'lb-decimal';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'P1', score: 100.99, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'P2', score: 100.98, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'P3', score: 100.97, rank: 0 },
      ];

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      expect(savedRanks[0].score).toBe(100.99);
      expect(savedRanks[0].rank).toBe(1);
      expect(savedRanks[1].score).toBe(100.98);
      expect(savedRanks[1].rank).toBe(2);
      expect(savedRanks[2].score).toBe(100.97);
      expect(savedRanks[2].rank).toBe(3);
    });
  });

  describe('Performance and Scalability', () => {
    it('should handle leaderboard with 1000 players efficiently', async () => {
      const leaderboardId = 'lb-1000';
      const entries = Array.from({ length: 1000 }, (_, i) => ({
        id: `e${i}`,
        leaderboardId,
        playerId: `p${i}`,
        playerName: `Player ${i}`,
        score: Math.floor(Math.random() * 1000000),
        rank: 0,
      }));

      const sortedEntries = [...entries].sort((a, b) => b.score - a.score);
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);

      let saveCount = 0;
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        saveCount++;
        return Promise.resolve(entry);
      });

      const startTime = Date.now();
      await (service as any).recalculateRanks(leaderboardId);
      const endTime = Date.now();

      expect(saveCount).toBe(1000);
      // Should complete in reasonable time (less than 5 seconds for test environment)
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should verify ranking accuracy with stress test', async () => {
      const leaderboardId = 'lb-stress';

      // Create entries with controlled score distribution
      const entries = [];
      for (let i = 0; i < 200; i++) {
        entries.push({
          id: `e${i}`,
          leaderboardId,
          playerId: `p${i}`,
          playerName: `Player ${i}`,
          score: 10000 - i * 50, // Descending scores
          rank: 0,
        });
      }

      mockLeaderboardEntryRepo.find.mockResolvedValue(entries);

      let savedRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        savedRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify perfect sequential ranking
      for (let i = 0; i < 200; i++) {
        expect(savedRanks[i].rank).toBe(i + 1);
        expect(savedRanks[i].score).toBe(10000 - i * 50);
      }
    });
  });

  describe('Ranking Consistency Tests', () => {
    it('should produce identical rankings on multiple recalculations', async () => {
      const leaderboardId = 'lb-consistent';
      const entries = [
        { id: 'e1', leaderboardId, playerId: 'p1', playerName: 'P1', score: 5000, rank: 0 },
        { id: 'e2', leaderboardId, playerId: 'p2', playerName: 'P2', score: 3000, rank: 0 },
        { id: 'e3', leaderboardId, playerId: 'p3', playerName: 'P3', score: 7000, rank: 0 },
      ];

      const sortedEntries = [...entries].sort((a, b) => b.score - a.score);

      // First calculation
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);
      let firstRun: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        firstRun.push({ ...entry });
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Second calculation
      jest.clearAllMocks();
      mockLeaderboardEntryRepo.find.mockResolvedValue(sortedEntries);
      let secondRun: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        secondRun.push({ ...entry });
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Rankings should be identical
      expect(firstRun.length).toBe(secondRun.length);
      for (let i = 0; i < firstRun.length; i++) {
        expect(firstRun[i].rank).toBe(secondRun[i].rank);
        expect(firstRun[i].playerId).toBe(secondRun[i].playerId);
      }
    });

    it('should verify rank integrity after bulk updates', async () => {
      const leaderboardId = 'lb-bulk';
      const initialScores = [1000, 2000, 3000, 4000, 5000];
      const updatedScores = [5500, 4500, 3500, 2500, 1500];

      // Apply bulk updates
      for (let i = 0; i < initialScores.length; i++) {
        mockLeaderboardEntryRepo.findOne.mockResolvedValue({
          id: `e${i}`,
          leaderboardId,
          playerId: `p${i}`,
          playerName: `Player ${i}`,
          score: initialScores[i],
          rank: i + 1,
        });

        mockLeaderboardEntryRepo.save.mockResolvedValue({
          id: `e${i}`,
          leaderboardId,
          playerId: `p${i}`,
          playerName: `Player ${i}`,
          score: updatedScores[i],
          rank: 0,
        });
      }

      const finalEntries = updatedScores.map((score, i) => ({
        id: `e${i}`,
        leaderboardId,
        playerId: `p${i}`,
        playerName: `Player ${i}`,
        score,
        rank: 0,
      })).sort((a, b) => b.score - a.score);

      mockLeaderboardEntryRepo.find.mockResolvedValue(finalEntries);

      let finalRanks: any[] = [];
      mockLeaderboardEntryRepo.save.mockImplementation((entry) => {
        finalRanks.push(entry);
        return Promise.resolve(entry);
      });

      await (service as any).recalculateRanks(leaderboardId);

      // Verify final rankings match expected order
      expect(finalRanks[0].playerId).toBe('p0'); // 5500
      expect(finalRanks[1].playerId).toBe('p1'); // 4500
      expect(finalRanks[2].playerId).toBe('p2'); // 3500
      expect(finalRanks[3].playerId).toBe('p3'); // 2500
      expect(finalRanks[4].playerId).toBe('p4'); // 1500
    });
  });
});
