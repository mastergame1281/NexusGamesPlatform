import { GameSyncService, SyncResult } from '../services/aggregator-integration/src/sync/game-sync.service';
import { Repository } from 'typeorm';
import { AggregatorGameMapping } from '../services/aggregator-integration/src/entities/aggregator-game-mapping.entity';
import { GscSyncStatus, SyncStatus } from '../services/aggregator-integration/src/entities/gsc-sync-status.entity';
import { AggregatorService } from '../services/aggregator-integration/src/aggregator/aggregator.service';

describe('Casino Engine - Evolution/GSC Sync Tests', () => {
  let gameSyncService: GameSyncService;
  let mockAggregatorService: jest.Mocked<AggregatorService>;
  let mockGameMappingRepository: jest.Mocked<Repository<AggregatorGameMapping>>;
  let mockSyncStatusRepository: jest.Mocked<Repository<GscSyncStatus>>;

  beforeEach(() => {
    mockAggregatorService = {
      getGscAdapter: jest.fn(),
    } as any;

    mockGameMappingRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    } as any;

    mockSyncStatusRepository = {
      findOne: jest.fn(),
      update: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
    } as any;

    gameSyncService = new GameSyncService(
      mockAggregatorService,
      mockGameMappingRepository,
      mockSyncStatusRepository
    );
  });

  describe('Test 14: GSC Game Sync', () => {
    it('should sync games from GSC aggregator', async () => {
      const productCode = 1001; // Evolution product code

      const mockGscGames = [
        {
          gameCode: 'EVO-001',
          gameName: 'Lightning Roulette',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD', 'EUR'],
          allowFreeRound: false,
          metadata: {},
        },
        {
          gameCode: 'EVO-002',
          gameName: 'Crazy Time',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD', 'EUR', 'GBP'],
          allowFreeRound: false,
          metadata: {},
        },
      ];

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(null);
      mockGameMappingRepository.save.mockImplementation((mapping) =>
        Promise.resolve(mapping as AggregatorGameMapping)
      );
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockImplementation((status) =>
        Promise.resolve(status as GscSyncStatus)
      );

      const result: SyncResult = await gameSyncService.syncProductGames(productCode);

      expect(result.totalGames).toBe(2);
      expect(result.activeGames).toBe(2);
      expect(result.created).toBe(2);
      expect(result.updated).toBe(0);
      expect(result.errors).toHaveLength(0);
      expect(mockGscAdapter.getGames).toHaveBeenCalledWith(productCode);
    });

    it('should update existing game mappings', async () => {
      const productCode = 1001;

      const mockGscGames = [
        {
          gameCode: 'EVO-001',
          gameName: 'Lightning Roulette Updated',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD', 'EUR', 'GBP'],
          allowFreeRound: false,
          metadata: { updated: true },
        },
      ];

      const existingMapping: Partial<AggregatorGameMapping> = {
        id: 'mapping-1',
        aggregator: 'GSC',
        externalId: 'EVO-001',
        internalGameId: 'internal-game-1',
        productCode: 1001,
        providerCode: 'EVOLUTION',
        gameType: 'live-casino',
        metadata: {},
      };

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(
        existingMapping as AggregatorGameMapping
      );
      mockGameMappingRepository.save.mockImplementation((mapping) =>
        Promise.resolve(mapping as AggregatorGameMapping)
      );
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockImplementation((status) =>
        Promise.resolve(status as GscSyncStatus)
      );

      const result = await gameSyncService.syncProductGames(productCode);

      expect(result.created).toBe(0);
      expect(result.updated).toBe(1);
      expect(mockGameMappingRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            supportCurrency: ['USD', 'EUR', 'GBP'],
            status: 'ACTIVATED',
          }),
        })
      );
    });

    it('should handle sync errors gracefully', async () => {
      const productCode = 1001;

      const mockGscGames = [
        {
          gameCode: 'EVO-001',
          gameName: 'Valid Game',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
        {
          gameCode: 'EVO-002',
          gameName: 'Problematic Game',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
      ];

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(null);
      mockGameMappingRepository.save
        .mockResolvedValueOnce({} as AggregatorGameMapping)
        .mockRejectedValueOnce(new Error('Database error'));
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockResolvedValue({} as GscSyncStatus);

      const result = await gameSyncService.syncProductGames(productCode);

      expect(result.created).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].gameCode).toBe('EVO-002');
      expect(result.errors[0].error).toBe('Database error');
    });

    it('should track sync status for Evolution games', async () => {
      const productCode = 1001;

      const mockGscGames = [
        {
          gameCode: 'EVO-001',
          gameName: 'Game 1',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
      ];

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(null);
      mockGameMappingRepository.save.mockResolvedValue({} as AggregatorGameMapping);
      mockSyncStatusRepository.findOne.mockResolvedValue(null);

      let savedStatus: any;
      mockSyncStatusRepository.save.mockImplementation((status) => {
        savedStatus = status;
        return Promise.resolve(status as GscSyncStatus);
      });

      await gameSyncService.syncProductGames(productCode);

      expect(savedStatus).toBeDefined();
      expect(savedStatus.productCode).toBe(productCode);
      expect(savedStatus.syncStatus).toBe('completed');
      expect(savedStatus.gamesTotal).toBe(1);
      expect(savedStatus.gamesActive).toBe(1);
    });
  });

  describe('Test 15: Evolution Sync Error Handling', () => {
    it('should handle Evolution API timeout', async () => {
      const productCode = 1001;

      const mockGscAdapter = {
        getGames: jest.fn().mockRejectedValue(new Error('API timeout')),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockResolvedValue({} as GscSyncStatus);

      await expect(gameSyncService.syncProductGames(productCode)).rejects.toThrow(
        'API timeout'
      );

      expect(mockSyncStatusRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({
          syncStatus: 'failed',
          errorMessage: 'API timeout',
        })
      );
    });

    it('should handle missing game data', async () => {
      const productCode = 1001;

      const mockGscGames = [
        {
          gameCode: null, // Missing game code
          gameName: 'Invalid Game',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
      ];

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(null);
      mockGameMappingRepository.save.mockRejectedValue(
        new Error('Game code is required')
      );
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockResolvedValue({} as GscSyncStatus);

      const result = await gameSyncService.syncProductGames(productCode);

      expect(result.errors).toHaveLength(1);
      expect(result.created).toBe(0);
    });

    it('should retrieve sync status for all products', async () => {
      const mockStatuses: Partial<GscSyncStatus>[] = [
        {
          id: '1',
          productCode: 1001,
          productName: 'Evolution',
          syncStatus: SyncStatus.COMPLETED,
          gamesTotal: 150,
          gamesActive: 145,
          lastSyncAt: new Date(),
        },
        {
          id: '2',
          productCode: 1002,
          productName: 'Pragmatic',
          syncStatus: SyncStatus.IN_PROGRESS,
          gamesTotal: 200,
          gamesActive: 190,
          lastSyncAt: new Date(),
        },
      ];

      mockSyncStatusRepository.find.mockResolvedValue(
        mockStatuses as GscSyncStatus[]
      );

      const result = await gameSyncService.getSyncStatus();

      expect(result).toHaveLength(2);
      expect(result[0].productCode).toBe(1001);
      expect(result[1].productCode).toBe(1002);
    });

    it('should handle partial sync failures', async () => {
      const productCode = 1001;

      const mockGscGames = [
        {
          gameCode: 'EVO-001',
          gameName: 'Success Game',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
        {
          gameCode: 'EVO-002',
          gameName: 'Fail Game',
          productCode: 1001,
          gameType: 'EGAME',
          status: 'ACTIVATED',
          supportCurrency: ['USD'],
          allowFreeRound: false,
          metadata: {},
        },
      ];

      const mockGscAdapter = {
        getGames: jest.fn().mockResolvedValue(mockGscGames),
      };

      mockAggregatorService.getGscAdapter.mockReturnValue(mockGscAdapter as any);
      mockGameMappingRepository.findOne.mockResolvedValue(null);
      mockGameMappingRepository.save
        .mockResolvedValueOnce({} as AggregatorGameMapping)
        .mockRejectedValueOnce(new Error('Mapping save failed'));
      mockSyncStatusRepository.findOne.mockResolvedValue(null);
      mockSyncStatusRepository.save.mockResolvedValue({} as GscSyncStatus);

      const result = await gameSyncService.syncProductGames(productCode);

      expect(result.created).toBe(1);
      expect(result.errors).toHaveLength(1);
      expect(result.totalGames).toBe(2);
    });
  });

  describe('Test 16: Game Mapping Retrieval', () => {
    it('should retrieve game mapping by external ID', async () => {
      const externalId = 'EVO-001';
      const mockMapping: Partial<AggregatorGameMapping> = {
        id: 'mapping-1',
        aggregator: 'GSC',
        externalId,
        internalGameId: 'internal-1',
        productCode: 1001,
        providerCode: 'EVOLUTION',
        gameType: 'live-casino',
        metadata: {},
      };

      mockGameMappingRepository.findOne.mockResolvedValue(
        mockMapping as AggregatorGameMapping
      );

      const result = await gameSyncService.getGameMapping(externalId);

      expect(result).toBeDefined();
      expect(result?.externalId).toBe(externalId);
      expect(mockGameMappingRepository.findOne).toHaveBeenCalledWith({
        where: {
          aggregator: 'GSC',
          externalId,
        },
      });
    });

    it('should retrieve game mapping by internal game ID', async () => {
      const internalGameId = 'internal-game-1';
      const mockMapping: Partial<AggregatorGameMapping> = {
        id: 'mapping-1',
        aggregator: 'GSC',
        externalId: 'EVO-001',
        internalGameId,
        productCode: 1001,
        providerCode: 'EVOLUTION',
        gameType: 'live-casino',
        metadata: {},
      };

      mockGameMappingRepository.findOne.mockResolvedValue(
        mockMapping as AggregatorGameMapping
      );

      const result = await gameSyncService.getGameMappingByInternalId(internalGameId);

      expect(result).toBeDefined();
      expect(result?.internalGameId).toBe(internalGameId);
      expect(mockGameMappingRepository.findOne).toHaveBeenCalledWith({
        where: {
          aggregator: 'GSC',
          internalGameId,
        },
      });
    });

    it('should return null for non-existent mapping', async () => {
      mockGameMappingRepository.findOne.mockResolvedValue(null);

      const result = await gameSyncService.getGameMapping('non-existent');

      expect(result).toBeNull();
    });
  });
});
