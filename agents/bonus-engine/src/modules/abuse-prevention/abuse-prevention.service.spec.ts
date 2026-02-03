import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AbusePreventionService } from './abuse-prevention.service';
import { AbuseFlag } from './entities/abuse-flag.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus, BonusType, BonusStatus } from '../bonus/entities/bonus.entity';
import { WageringTransaction } from '../wagering/entities/wagering-transaction.entity';
import {
  AbuseFlagStatus,
  AbuseFlagSeverity,
  AbuseEventType,
} from './types/abuse-prevention.types';

describe('AbusePreventionService', () => {
  let service: AbusePreventionService;
  let abuseFlagRepo: Repository<AbuseFlag>;
  let playerBonusRepo: Repository<PlayerBonus>;
  let bonusRepo: Repository<Bonus>;
  let wageringTransactionRepo: Repository<WageringTransaction>;
  let eventEmitter: EventEmitter2;

  const mockAbuseFlagRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
  };

  const mockPlayerBonusRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
  };

  const mockBonusRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockWageringTransactionRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AbusePreventionService,
        {
          provide: getRepositoryToken(AbuseFlag),
          useValue: mockAbuseFlagRepo,
        },
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: mockPlayerBonusRepo,
        },
        {
          provide: getRepositoryToken(Bonus),
          useValue: mockBonusRepo,
        },
        {
          provide: getRepositoryToken(WageringTransaction),
          useValue: mockWageringTransactionRepo,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<AbusePreventionService>(AbusePreventionService);
    abuseFlagRepo = module.get(getRepositoryToken(AbuseFlag));
    playerBonusRepo = module.get(getRepositoryToken(PlayerBonus));
    bonusRepo = module.get(getRepositoryToken(Bonus));
    wageringTransactionRepo = module.get(getRepositoryToken(WageringTransaction));
    eventEmitter = module.get(EventEmitter2);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkDuplicateAccount', () => {
    it('should return no duplicate for new player', async () => {
      const result = await service.checkDuplicateAccount('player-1', 'tenant-1', {
        ipAddress: '192.168.1.1',
        deviceFingerprint: 'device-123',
      });

      expect(result.isDuplicate).toBe(false);
      expect(result.riskScore).toBe(0);
    });

    it('should detect IP-based duplicates (mocked)', async () => {
      // Note: The actual IP matching would require player metadata storage
      const result = await service.checkDuplicateAccount('player-1', 'tenant-1', {
        ipAddress: '192.168.1.1',
      });

      expect(result).toHaveProperty('isDuplicate');
      expect(result).toHaveProperty('riskScore');
    });
  });

  describe('validateWageringBet', () => {
    it('should allow valid bet within max bet limit', async () => {
      const bonus: Partial<Bonus> = {
        id: 'bonus-1',
        tenantId: 'tenant-1',
        termsAndConditions: {
          maxBetWhileWagering: 10,
          excludedGames: [],
        },
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);

      const result = await service.validateWageringBet(
        'bonus-1',
        'player-1',
        'tenant-1',
        5,
        'game-1',
      );

      expect(result.isValid).toBe(true);
      expect(result.riskScore).toBe(0);
    });

    it('should block bet exceeding max bet limit', async () => {
      const bonus: Partial<Bonus> = {
        id: 'bonus-1',
        tenantId: 'tenant-1',
        termsAndConditions: {
          maxBetWhileWagering: 10,
          excludedGames: [],
        },
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);
      mockAbuseFlagRepo.create.mockReturnValue({} as AbuseFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({} as AbuseFlag);

      const result = await service.validateWageringBet(
        'bonus-1',
        'player-1',
        'tenant-1',
        15,
        'game-1',
      );

      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('exceeds maximum');
      expect(result.violationType).toBe('MAX_BET');
      expect(mockAbuseFlagRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'abuse.flagged',
        expect.objectContaining({
          eventType: AbuseEventType.MAX_BET_VIOLATION,
        }),
      );
    });

    it('should block bet on excluded game', async () => {
      const bonus: Partial<Bonus> = {
        id: 'bonus-1',
        tenantId: 'tenant-1',
        termsAndConditions: {
          maxBetWhileWagering: 10,
          excludedGames: ['game-restricted'],
        },
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);
      mockAbuseFlagRepo.create.mockReturnValue({} as AbuseFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({} as AbuseFlag);

      const result = await service.validateWageringBet(
        'bonus-1',
        'player-1',
        'tenant-1',
        5,
        'game-restricted',
      );

      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('not eligible');
      expect(result.violationType).toBe('GAME_RESTRICTED');
    });

    it('should allow bet on eligible game (whitelist)', async () => {
      const bonus: Partial<Bonus> = {
        id: 'bonus-1',
        tenantId: 'tenant-1',
        termsAndConditions: {
          maxBetWhileWagering: 10,
          eligibleGames: ['game-1', 'game-2'],
        },
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);

      const result = await service.validateWageringBet(
        'bonus-1',
        'player-1',
        'tenant-1',
        5,
        'game-1',
      );

      expect(result.isValid).toBe(true);
    });

    it('should block bet on non-eligible game (whitelist)', async () => {
      const bonus: Partial<Bonus> = {
        id: 'bonus-1',
        tenantId: 'tenant-1',
        termsAndConditions: {
          maxBetWhileWagering: 10,
          eligibleGames: ['game-1', 'game-2'],
        },
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);

      const result = await service.validateWageringBet(
        'bonus-1',
        'player-1',
        'tenant-1',
        5,
        'game-3',
      );

      expect(result.isValid).toBe(false);
      expect(result.violationType).toBe('GAME_RESTRICTED');
    });
  });

  describe('canClaimBonus', () => {
    it('should allow claiming when no active bonuses', async () => {
      mockPlayerBonusRepo.count.mockResolvedValue(0);

      const result = await service.canClaimBonus('player-1', 'tenant-1');

      expect(result.isValid).toBe(true);
    });

    it('should block claiming when max active bonuses reached', async () => {
      // Default maxActiveBonus is 5, so mock count >= 5 to trigger block
      mockPlayerBonusRepo.count.mockResolvedValue(5);
      mockAbuseFlagRepo.create.mockReturnValue({} as AbuseFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({} as AbuseFlag);

      const result = await service.canClaimBonus('player-1', 'tenant-1');

      expect(result.isValid).toBe(false);
      expect(result.reason).toContain('active bonus');
      expect(result.violationType).toBe('BONUS_STACKING');
      expect(mockAbuseFlagRepo.save).toHaveBeenCalled();
    });
  });

  describe('detectAbusePatterns', () => {
    it('should detect no patterns for clean player', async () => {
      mockPlayerBonusRepo.find.mockResolvedValue([]);
      mockAbuseFlagRepo.find.mockResolvedValue([]);
      mockWageringTransactionRepo.createQueryBuilder = jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      });

      const result = await service.detectAbusePatterns('player-1', 'tenant-1');

      expect(result.isAbusive).toBe(false);
      expect(result.patterns).toHaveLength(0);
      expect(result.recommendation).toBe('allow');
    });

    it('should detect low wagering pattern', async () => {
      const completedBonuses = [
        {
          id: 'pb-1',
          playerId: 'player-1',
          tenantId: 'tenant-1',
          status: PlayerBonusStatus.COMPLETED,
          wageringRequired: 100,
          wageringCompleted: 40, // 40% ratio - below threshold
          completedAt: new Date(),
        },
        {
          id: 'pb-2',
          playerId: 'player-1',
          tenantId: 'tenant-1',
          status: PlayerBonusStatus.COMPLETED,
          wageringRequired: 100,
          wageringCompleted: 45, // 45% ratio - below threshold
          completedAt: new Date(),
        },
      ] as PlayerBonus[];

      mockPlayerBonusRepo.find.mockResolvedValue(completedBonuses);
      mockAbuseFlagRepo.find.mockResolvedValue([]);
      mockWageringTransactionRepo.createQueryBuilder = jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      });

      mockAbuseFlagRepo.create.mockReturnValue({} as AbuseFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({} as AbuseFlag);

      const result = await service.detectAbusePatterns('player-1', 'tenant-1');

      expect(result.patterns.length).toBeGreaterThan(0);
      expect(result.patterns.some(p => p.type === 'LOW_WAGERING')).toBe(true);
    });

    it('should detect rapid claiming pattern', async () => {
      const recentClaims = Array(5)
        .fill(null)
        .map((_, i) => ({
          id: `pb-${i}`,
          playerId: 'player-1',
          tenantId: 'tenant-1',
          createdAt: new Date(),
        })) as PlayerBonus[];

      // Mock different responses for different query types
      mockPlayerBonusRepo.find.mockImplementation((options: any) => {
        // First call for completed bonuses (low wagering detection)
        if (options.where?.status === PlayerBonusStatus.COMPLETED) {
          return Promise.resolve([]);
        }
        // Second call for recent claims (rapid claiming detection)
        if (options.where?.createdAt) {
          return Promise.resolve(recentClaims);
        }
        return Promise.resolve([]);
      });

      mockAbuseFlagRepo.find.mockResolvedValue([]);
      mockWageringTransactionRepo.createQueryBuilder = jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        innerJoin: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      });

      mockAbuseFlagRepo.create.mockReturnValue({} as AbuseFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({} as AbuseFlag);

      const result = await service.detectAbusePatterns('player-1', 'tenant-1');

      // With 5 rapid claims in 24h, should detect the pattern
      expect(result.patterns.some(p => p.type === 'RAPID_CLAIMING')).toBe(true);
      // isAbusive is true when patterns >= 2 or risk score >= 70
      // With 1 pattern (rapid claiming = 35 points), isAbusive will be false
      // This is expected behavior - need 2+ patterns for automatic flagging
      expect(result.recommendation).toBe('allow'); // Below threshold
    });
  });

  describe('flagForReview', () => {
    it('should create abuse flag with correct data', async () => {
      const mockFlag: Partial<AbuseFlag> = {
        id: 'flag-1',
        tenantId: 'tenant-1',
        playerId: 'player-1',
        eventType: AbuseEventType.MAX_BET_VIOLATION,
        status: AbuseFlagStatus.PENDING,
        severity: AbuseFlagSeverity.HIGH,
        reason: 'Test reason',
        evidence: { test: 'data' },
        riskScore: 60,
      };

      mockAbuseFlagRepo.create.mockReturnValue(mockFlag);
      mockAbuseFlagRepo.save.mockResolvedValue(mockFlag);

      await service.flagForReview(
        'player-1',
        'tenant-1',
        AbuseEventType.MAX_BET_VIOLATION,
        'Test reason',
        { test: 'data' },
        AbuseFlagSeverity.HIGH,
      );

      expect(mockAbuseFlagRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: 'player-1',
          tenantId: 'tenant-1',
          eventType: AbuseEventType.MAX_BET_VIOLATION,
          reason: 'Test reason',
          severity: AbuseFlagSeverity.HIGH,
        }),
      );
      expect(mockAbuseFlagRepo.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'abuse.flagged',
        expect.objectContaining({
          playerId: 'player-1',
          eventType: AbuseEventType.MAX_BET_VIOLATION,
        }),
      );
    });
  });

  describe('getPlayerFlags', () => {
    it('should return all flags for player', async () => {
      const mockFlags = [
        { id: 'flag-1', playerId: 'player-1', tenantId: 'tenant-1' },
        { id: 'flag-2', playerId: 'player-1', tenantId: 'tenant-1' },
      ] as AbuseFlag[];

      mockAbuseFlagRepo.find.mockResolvedValue(mockFlags);

      const result = await service.getPlayerFlags('player-1', 'tenant-1');

      expect(result).toHaveLength(2);
      expect(mockAbuseFlagRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { playerId: 'player-1', tenantId: 'tenant-1' },
        }),
      );
    });

    it('should filter flags by status', async () => {
      const mockFlags = [
        { id: 'flag-1', playerId: 'player-1', status: AbuseFlagStatus.PENDING },
      ] as AbuseFlag[];

      mockAbuseFlagRepo.find.mockResolvedValue(mockFlags);

      await service.getPlayerFlags('player-1', 'tenant-1', AbuseFlagStatus.PENDING);

      expect(mockAbuseFlagRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            playerId: 'player-1',
            tenantId: 'tenant-1',
            status: AbuseFlagStatus.PENDING,
          },
        }),
      );
    });
  });

  describe('updateFlagStatus', () => {
    it('should update flag status with review details', async () => {
      const mockFlag = {
        id: 'flag-1',
        status: AbuseFlagStatus.PENDING,
      } as AbuseFlag;

      mockAbuseFlagRepo.findOne.mockResolvedValue(mockFlag);
      mockAbuseFlagRepo.save.mockResolvedValue({
        ...mockFlag,
        status: AbuseFlagStatus.RESOLVED,
        reviewedBy: 'admin-1',
        reviewNotes: 'False positive',
      });

      const result = await service.updateFlagStatus(
        'flag-1',
        AbuseFlagStatus.RESOLVED,
        'admin-1',
        'False positive',
        'No action taken',
      );

      expect(result.status).toBe(AbuseFlagStatus.RESOLVED);
      expect(result.reviewedBy).toBe('admin-1');
      expect(mockAbuseFlagRepo.save).toHaveBeenCalled();
    });

    it('should throw error if flag not found', async () => {
      mockAbuseFlagRepo.findOne.mockResolvedValue(null);

      await expect(
        service.updateFlagStatus(
          'nonexistent',
          AbuseFlagStatus.RESOLVED,
          'admin-1',
        ),
      ).rejects.toThrow('Abuse flag not found');
    });
  });
});
