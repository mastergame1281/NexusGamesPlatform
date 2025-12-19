import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReconciliationService } from '../reconciliation.service';
import { GameRoundEntity } from '../game-round.entity';
import { AdapterService } from '../../adapter/adapter.service';
import { BaseProviderAdapter } from '../../adapter/base-adapter';
import { DateRange, ProviderRound } from '../dto/reconciliation.dto';

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let gameRoundRepository: jest.Mocked<Repository<GameRoundEntity>>;
  let adapterService: jest.Mocked<AdapterService>;

  const mockGameRoundRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    save: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };

  const mockAdapterService = {
    getAdapter: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        {
          provide: getRepositoryToken(GameRoundEntity),
          useValue: mockGameRoundRepository,
        },
        {
          provide: AdapterService,
          useValue: mockAdapterService,
        },
      ],
    }).compile();

    service = module.get<ReconciliationService>(ReconciliationService);
    gameRoundRepository = module.get(getRepositoryToken(GameRoundEntity));
    adapterService = module.get(AdapterService);

    // Clear all mocks before each test
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('reconcileRounds', () => {
    it('should reconcile rounds successfully when all match', async () => {
      const providerId = 'pragmatic';
      const dateRange: DateRange = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-01T23:59:59Z',
      };

      const ourRounds: Partial<GameRoundEntity>[] = [
        {
          id: '1',
          roundId: 'round-1',
          providerId,
          playerId: 'player-1',
          tenantId: 'tenant-1',
          totalBet: 10,
          totalWin: 20,
          status: 'closed',
          startedAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: '2',
          roundId: 'round-2',
          providerId,
          playerId: 'player-1',
          tenantId: 'tenant-1',
          totalBet: 15,
          totalWin: 0,
          status: 'closed',
          startedAt: new Date('2024-01-01T11:00:00Z'),
        },
      ];

      const providerRounds: ProviderRound[] = [
        {
          roundId: 'round-1',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 10,
          totalWin: 20,
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T10:00:00Z'),
        },
        {
          roundId: 'round-2',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 15,
          totalWin: 0,
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T11:00:00Z'),
        },
      ];

      gameRoundRepository.find.mockResolvedValue(ourRounds as GameRoundEntity[]);

      const mockAdapter = {
        getRoundHistory: jest.fn().mockResolvedValue(providerRounds),
      };
      adapterService.getAdapter.mockReturnValue(mockAdapter as unknown as BaseProviderAdapter);

      const result = await service.reconcileRounds(providerId, dateRange);

      expect(result.ourRounds).toBe(2);
      expect(result.providerRounds).toBe(2);
      expect(result.matched).toBe(2);
      expect(result.discrepancies).toHaveLength(0);
      expect(result.totalBetOurs).toBe(25);
      expect(result.totalBetProvider).toBe(25);
      expect(result.totalWinOurs).toBe(20);
      expect(result.totalWinProvider).toBe(20);
    });

    it('should detect missing rounds in our system', async () => {
      const providerId = 'pragmatic';
      const dateRange: DateRange = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-01T23:59:59Z',
      };

      const ourRounds: Partial<GameRoundEntity>[] = [
        {
          id: '1',
          roundId: 'round-1',
          providerId,
          totalBet: 10,
          totalWin: 20,
          status: 'closed',
          startedAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      const providerRounds: ProviderRound[] = [
        {
          roundId: 'round-1',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 10,
          totalWin: 20,
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T10:00:00Z'),
        },
        {
          roundId: 'round-2',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 15,
          totalWin: 0,
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T11:00:00Z'),
        },
      ];

      gameRoundRepository.find.mockResolvedValue(ourRounds as GameRoundEntity[]);

      const mockAdapter = {
        getRoundHistory: jest.fn().mockResolvedValue(providerRounds),
      };
      adapterService.getAdapter.mockReturnValue(mockAdapter as unknown as BaseProviderAdapter);

      const result = await service.reconcileRounds(providerId, dateRange);

      expect(result.matched).toBe(1);
      expect(result.discrepancies).toHaveLength(1);
      expect(result.discrepancies[0].type).toBe('missing_ours');
      expect(result.discrepancies[0].roundId).toBe('round-2');
    });

    it('should detect missing rounds in provider', async () => {
      const providerId = 'pragmatic';
      const dateRange: DateRange = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-01T23:59:59Z',
      };

      const ourRounds: Partial<GameRoundEntity>[] = [
        {
          id: '1',
          roundId: 'round-1',
          providerId,
          totalBet: 10,
          totalWin: 20,
          status: 'closed',
          startedAt: new Date('2024-01-01T10:00:00Z'),
        },
        {
          id: '2',
          roundId: 'round-2',
          providerId,
          totalBet: 15,
          totalWin: 0,
          status: 'closed',
          startedAt: new Date('2024-01-01T11:00:00Z'),
        },
      ];

      const providerRounds: ProviderRound[] = [
        {
          roundId: 'round-1',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 10,
          totalWin: 20,
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      gameRoundRepository.find.mockResolvedValue(ourRounds as GameRoundEntity[]);

      const mockAdapter = {
        getRoundHistory: jest.fn().mockResolvedValue(providerRounds),
      };
      adapterService.getAdapter.mockReturnValue(mockAdapter as unknown as BaseProviderAdapter);

      const result = await service.reconcileRounds(providerId, dateRange);

      expect(result.matched).toBe(1);
      expect(result.discrepancies).toHaveLength(1);
      expect(result.discrepancies[0].type).toBe('missing_provider');
      expect(result.discrepancies[0].roundId).toBe('round-2');
    });

    it('should detect amount mismatches', async () => {
      const providerId = 'pragmatic';
      const dateRange: DateRange = {
        startDate: '2024-01-01T00:00:00Z',
        endDate: '2024-01-01T23:59:59Z',
      };

      const ourRounds: Partial<GameRoundEntity>[] = [
        {
          id: '1',
          roundId: 'round-1',
          providerId,
          totalBet: 10,
          totalWin: 20,
          status: 'closed',
          startedAt: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      const providerRounds: ProviderRound[] = [
        {
          roundId: 'round-1',
          playerId: 'player-1',
          gameId: 'game-1',
          totalBet: 10,
          totalWin: 25, // Different win amount
          currency: 'USD',
          status: 'completed',
          timestamp: new Date('2024-01-01T10:00:00Z'),
        },
      ];

      gameRoundRepository.find.mockResolvedValue(ourRounds as GameRoundEntity[]);

      const mockAdapter = {
        getRoundHistory: jest.fn().mockResolvedValue(providerRounds),
      };
      adapterService.getAdapter.mockReturnValue(mockAdapter as unknown as BaseProviderAdapter);

      const result = await service.reconcileRounds(providerId, dateRange);

      expect(result.matched).toBe(0);
      expect(result.discrepancies).toHaveLength(1);
      expect(result.discrepancies[0].type).toBe('amount_mismatch');
      expect(result.discrepancies[0].roundId).toBe('round-1');
    });
  });

  describe('getReconciliationStats', () => {
    it('should return correct statistics', async () => {
      const providerId = 'pragmatic';
      const startDate = new Date('2024-01-01T00:00:00Z');
      const endDate = new Date('2024-01-31T23:59:59Z');

      gameRoundRepository.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(95); // reconciled

      gameRoundRepository.findOne.mockResolvedValue({
        reconciledAt: new Date('2024-01-31T12:00:00Z'),
      } as GameRoundEntity);

      const stats = await service.getReconciliationStats(providerId, startDate, endDate);

      expect(stats.totalRounds).toBe(100);
      expect(stats.reconciledRounds).toBe(95);
      expect(stats.unreconciledRounds).toBe(5);
      expect(stats.reconciliationRate).toBe(95);
    });
  });

  describe('generateAlert', () => {
    it('should generate alert when discrepancies exceed threshold', async () => {
      const result = {
        providerId: 'pragmatic',
        dateRange: {
          startDate: '2024-01-01T00:00:00Z',
          endDate: '2024-01-01T23:59:59Z',
        },
        ourRounds: 100,
        providerRounds: 100,
        matched: 85,
        discrepancies: new Array(15).fill({
          roundId: 'test',
          type: 'amount_mismatch',
          details: 'test',
        }),
        totalBetOurs: 1000,
        totalBetProvider: 1050,
        totalWinOurs: 500,
        totalWinProvider: 550,
        reconciliationDate: new Date(),
      };

      const alert = await service.generateAlert(result, {
        discrepancyCount: 10,
        amountDifference: 50,
      });

      expect(alert).not.toBeNull();
      expect(alert?.severity).toBe('medium');
      expect(alert?.discrepancyCount).toBe(15);
      expect(alert?.totalAmountDifference).toBe(100); // |1000-1050| + |500-550|
    });

    it('should not generate alert when within threshold', async () => {
      const result = {
        providerId: 'pragmatic',
        dateRange: {
          startDate: '2024-01-01T00:00:00Z',
          endDate: '2024-01-01T23:59:59Z',
        },
        ourRounds: 100,
        providerRounds: 100,
        matched: 98,
        discrepancies: new Array(2).fill({
          roundId: 'test',
          type: 'amount_mismatch',
          details: 'test',
        }),
        totalBetOurs: 1000,
        totalBetProvider: 1000,
        totalWinOurs: 500,
        totalWinProvider: 500,
        reconciliationDate: new Date(),
      };

      const alert = await service.generateAlert(result, {
        discrepancyCount: 10,
        amountDifference: 100,
      });

      expect(alert).toBeNull();
    });
  });

  describe('createOrUpdateRound', () => {
    it('should create new round when not exists', async () => {
      const roundData: Partial<GameRoundEntity> = {
        roundId: 'round-1',
        providerId: 'pragmatic',
        playerId: 'player-1',
        tenantId: 'tenant-1',
        totalBet: 10,
        totalWin: 0,
        status: 'open',
      };

      gameRoundRepository.findOne.mockResolvedValue(null);
      gameRoundRepository.create.mockReturnValue(roundData as GameRoundEntity);
      gameRoundRepository.save.mockResolvedValue(roundData as GameRoundEntity);

      const result = await service.createOrUpdateRound(roundData);

      expect(gameRoundRepository.create).toHaveBeenCalledWith(roundData);
      expect(gameRoundRepository.save).toHaveBeenCalled();
      expect(result).toEqual(roundData);
    });

    it('should update existing round', async () => {
      const existingRound: Partial<GameRoundEntity> = {
        id: '1',
        roundId: 'round-1',
        providerId: 'pragmatic',
        totalBet: 10,
        totalWin: 0,
        status: 'open',
      };

      const updateData: Partial<GameRoundEntity> = {
        roundId: 'round-1',
        providerId: 'pragmatic',
        totalWin: 20,
        status: 'closed',
      };

      gameRoundRepository.findOne.mockResolvedValue(existingRound as GameRoundEntity);
      gameRoundRepository.save.mockResolvedValue({
        ...existingRound,
        ...updateData,
      } as GameRoundEntity);

      const result = await service.createOrUpdateRound(updateData);

      expect(gameRoundRepository.save).toHaveBeenCalled();
      expect(result.totalWin).toBe(20);
      expect(result.status).toBe('closed');
    });
  });
});
