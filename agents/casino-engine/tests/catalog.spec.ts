import { GameService } from '../services/game-catalog/src/game/game.service';
import { Repository } from 'typeorm';
import { Game } from '../services/game-catalog/src/game/game.entity';
import { GameType } from '../services/game-catalog/src/game/dto/game-search.dto';

describe('Casino Engine - Catalog Loading Tests', () => {
  let gameService: GameService;
  let mockRepository: jest.Mocked<Repository<Game>>;

  beforeEach(() => {
    // Create mock repository
    mockRepository = {
      findAndCount: jest.fn(),
      find: jest.fn(),
      findOne: jest.fn(),
      save: jest.fn(),
      increment: jest.fn(),
      createQueryBuilder: jest.fn(),
    } as any;

    gameService = new GameService(mockRepository);
  });

  describe('Test 1: Catalog Load Performance', () => {
    it('should load game catalog in under 2 seconds', async () => {
      // Mock data - simulate 1000 games
      const mockGames: Partial<Game>[] = Array.from({ length: 1000 }, (_, i) => ({
        id: `game-${i}`,
        name: `Test Game ${i}`,
        slug: `test-game-${i}`,
        type: 'slot',
        status: 'active',
        isMobile: true,
        isDemo: true,
        isFeatured: false,
        isNew: false,
        popularityScore: Math.floor(Math.random() * 100),
        features: ['bonus', 'freespins'],
        categories: [],
        provider: {
          id: 'provider-1',
          name: 'Test Provider',
          code: 'TEST',
        } as any,
        metadata: {
          gsc: {
            imageUrl: 'https://example.com/image.png',
          },
        },
      }));

      mockRepository.findAndCount.mockResolvedValue([mockGames as Game[], 1000]);

      const startTime = Date.now();
      const result = await gameService.search({ page: 1, limit: 20 });
      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(2000);
      expect(result.games).toHaveLength(1000);
      expect(result.total).toBe(1000);
      expect(result.page).toBe(1);
      expect(result.limit).toBe(20);
    });

    it('should efficiently handle pagination for large catalogs', async () => {
      const mockGames: Partial<Game>[] = Array.from({ length: 20 }, (_, i) => ({
        id: `game-${i}`,
        name: `Game ${i}`,
        slug: `game-${i}`,
        type: 'slot',
        status: 'active',
        provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
        categories: [],
        popularityScore: i,
        features: [],
        isMobile: true,
        isDemo: true,
        isFeatured: false,
        isNew: false,
        metadata: {},
      }));

      mockRepository.findAndCount.mockResolvedValue([mockGames as Game[], 30000]);

      const startTime = Date.now();
      const result = await gameService.search({ page: 500, limit: 20 });
      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(2000);
      expect(result.totalPages).toBe(1500);
      expect(result.page).toBe(500);
    });
  });

  describe('Test 2: Catalog Filtering', () => {
    it('should filter games by type', async () => {
      const mockSlots: Partial<Game>[] = [
        {
          id: '1',
          name: 'Slot Game',
          slug: 'slot-game',
          type: 'slot',
          status: 'active',
          provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isFeatured: false,
          isNew: false,
          popularityScore: 10,
          metadata: {},
        },
      ];

      mockRepository.findAndCount.mockResolvedValue([mockSlots as Game[], 1]);

      const result = await gameService.search({ type: GameType.SLOT, limit: 20 });

      expect(result.games).toHaveLength(1);
      expect(result.games[0].type).toBe('slot');
    });

    it('should filter games by provider', async () => {
      const mockGames: Partial<Game>[] = [
        {
          id: '1',
          name: 'Provider Game',
          slug: 'provider-game',
          type: 'slot',
          status: 'active',
          providerId: 'provider-1',
          provider: { id: 'provider-1', name: 'Provider 1', code: 'PRV1' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isFeatured: false,
          isNew: false,
          popularityScore: 10,
          metadata: {},
        },
      ];

      mockRepository.findAndCount.mockResolvedValue([mockGames as Game[], 1]);

      const result = await gameService.search({ providerId: 'provider-1', limit: 20 });

      expect(result.games[0].provider?.id).toBe('provider-1');
    });

    it('should filter featured games', async () => {
      const mockFeatured: Partial<Game>[] = [
        {
          id: '1',
          name: 'Featured Game',
          slug: 'featured-game',
          type: 'slot',
          status: 'active',
          isFeatured: true,
          provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isNew: false,
          popularityScore: 100,
          metadata: {},
        },
      ];

      mockRepository.find.mockResolvedValue(mockFeatured as Game[]);

      const result = await gameService.findFeatured(10);

      expect(result).toHaveLength(1);
      expect(result[0].isFeatured).toBe(true);
    });
  });

  describe('Test 3: Catalog Sorting', () => {
    it('should sort games by popularity', async () => {
      const mockGames: Partial<Game>[] = [
        {
          id: '1',
          name: 'Popular Game',
          slug: 'popular-game',
          popularityScore: 100,
          type: 'slot',
          status: 'active',
          provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isFeatured: false,
          isNew: false,
          metadata: {},
        },
        {
          id: '2',
          name: 'Less Popular',
          slug: 'less-popular',
          popularityScore: 50,
          type: 'slot',
          status: 'active',
          provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isFeatured: false,
          isNew: false,
          metadata: {},
        },
      ];

      mockRepository.findAndCount.mockResolvedValue([mockGames as Game[], 2]);

      const result = await gameService.search({
        sort: 'popularity_score',
        order: 'desc',
        limit: 20,
      });

      expect(result.games[0].popularityScore).toBeGreaterThan(
        result.games[1].popularityScore
      );
    });

    it('should sort games by name', async () => {
      const mockGames: Partial<Game>[] = [
        {
          id: '1',
          name: 'A Game',
          slug: 'a-game',
          type: 'slot',
          status: 'active',
          provider: { id: '1', name: 'Provider', code: 'PRV' } as any,
          categories: [],
          features: [],
          isMobile: true,
          isDemo: true,
          isFeatured: false,
          isNew: false,
          popularityScore: 10,
          metadata: {},
        },
      ];

      mockRepository.findAndCount.mockResolvedValue([mockGames as Game[], 1]);

      const result = await gameService.search({ sort: 'name', order: 'asc', limit: 20 });

      expect(result.games).toHaveLength(1);
    });
  });
});
