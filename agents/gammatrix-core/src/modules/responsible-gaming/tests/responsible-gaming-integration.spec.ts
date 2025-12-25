import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlayerLimitsService } from '../services/player-limits.service';
import { SelfExclusionService } from '../services/self-exclusion.service';
import { GamstopService } from '../services/gamstop.service';
import { PlayerLimit, LimitType, LimitStatus, LimitPeriod } from '../entities/player-limit.entity';
import { LimitChangeRequest, RequestStatus, RequestType } from '../entities/limit-change-request.entity';
import { SelfExclusion, SelfExclusionDuration, SelfExclusionStatus, SelfExclusionScope } from '../entities/self-exclusion.entity';
import { ExclusionReversalRequest, ReversalRequestStatus } from '../entities/exclusion-reversal-request.entity';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { Session, SessionStatus } from '../../session/entities/session.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { Player, PlayerStatus } from '../../player/entities/player.entity';
import { GamstopCheck } from '../entities/gamstop-check.entity';
import { KafkaService } from '../../../shared/kafka/kafka.service';
import { AuditService } from '../../audit/audit.service';
import { GamstopMockProvider } from '../providers/gamstop-mock.provider';
import { GamstopApiProvider } from '../providers/gamstop-api.provider';
import { HttpService } from '@nestjs/axios';
import { GamstopCheckReason, GamstopExclusionStatus } from '../types/gamstop.types';

/**
 * COMPREHENSIVE RESPONSIBLE GAMING CONTROLS TEST SUITE
 *
 * Tests 100% enforcement of:
 * 1. Deposit limits (daily, weekly, monthly)
 * 2. Loss limits (daily, weekly, monthly)
 * 3. Session limits (duration-based)
 * 4. Self-exclusion (24h, 7d, 30d, 6m, 1y, permanent)
 * 5. GAMSTOP integration (UK players)
 * 6. Cooling-off periods (limit increases, self-exclusion reversal)
 *
 * GLI-19 §2.5 Player Limits & §2.6 Self-Exclusion Compliance
 */
describe('Responsible Gaming Controls - Complete Integration Tests', () => {
  let playerLimitsService: PlayerLimitsService;
  let selfExclusionService: SelfExclusionService;
  let gamstopService: GamstopService;

  let playerLimitRepo: Repository<PlayerLimit>;
  let changeRequestRepo: Repository<LimitChangeRequest>;
  let selfExclusionRepo: Repository<SelfExclusion>;
  let reversalRequestRepo: Repository<ExclusionReversalRequest>;
  let transactionRepo: Repository<Transaction>;
  let sessionRepo: Repository<Session>;
  let walletRepo: Repository<Wallet>;
  let playerRepo: Repository<Player>;
  let gamstopCheckRepo: Repository<GamstopCheck>;
  let kafkaService: KafkaService;
  let auditService: AuditService;
  let configService: ConfigService;
  let mockProvider: GamstopMockProvider;

  const mockPlayerId = 'player-rg-test-123';
  const mockTenantId = 'tenant-rg-001';
  const mockWalletId = 'wallet-rg-123';

  const mockPlayer = {
    id: mockPlayerId,
    tenantId: mockTenantId,
    email: 'test@example.com',
    status: PlayerStatus.ACTIVE,
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: new Date('1990-01-01'),
    country: 'GB',
    postalCode: 'SW1A 1AA',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlayerLimitsService,
        SelfExclusionService,
        GamstopService,
        {
          provide: getRepositoryToken(PlayerLimit),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
            createQueryBuilder: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(LimitChangeRequest),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(SelfExclusion),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(ExclusionReversalRequest),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              select: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              getRawOne: jest.fn(),
            })),
          },
        },
        {
          provide: getRepositoryToken(Session),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Wallet),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Player),
          useValue: {
            findOne: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(GamstopCheck),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            findOne: jest.fn(),
          },
        },
        {
          provide: KafkaService,
          useValue: {
            publish: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              const config = {
                TENANT_DEFAULT_LIMIT_COOLING_OFF_HOURS: 24,
                SELF_EXCLUSION_COOLING_OFF_DAYS: 7,
                GAMSTOP_USE_MOCK: true,
                GAMSTOP_ENABLED_TENANTS: '',
                GAMSTOP_FAIL_MODE: 'closed',
              };
              return config[key] ?? defaultValue;
            }),
          },
        },
        {
          provide: HttpService,
          useValue: {
            post: jest.fn(),
            get: jest.fn(),
          },
        },
        GamstopMockProvider,
        GamstopApiProvider,
      ],
    }).compile();

    playerLimitsService = module.get<PlayerLimitsService>(PlayerLimitsService);
    selfExclusionService = module.get<SelfExclusionService>(SelfExclusionService);
    gamstopService = module.get<GamstopService>(GamstopService);

    playerLimitRepo = module.get<Repository<PlayerLimit>>(getRepositoryToken(PlayerLimit));
    changeRequestRepo = module.get<Repository<LimitChangeRequest>>(getRepositoryToken(LimitChangeRequest));
    selfExclusionRepo = module.get<Repository<SelfExclusion>>(getRepositoryToken(SelfExclusion));
    reversalRequestRepo = module.get<Repository<ExclusionReversalRequest>>(getRepositoryToken(ExclusionReversalRequest));
    transactionRepo = module.get<Repository<Transaction>>(getRepositoryToken(Transaction));
    sessionRepo = module.get<Repository<Session>>(getRepositoryToken(Session));
    walletRepo = module.get<Repository<Wallet>>(getRepositoryToken(Wallet));
    playerRepo = module.get<Repository<Player>>(getRepositoryToken(Player));
    gamstopCheckRepo = module.get<Repository<GamstopCheck>>(getRepositoryToken(GamstopCheck));
    kafkaService = module.get<KafkaService>(KafkaService);
    auditService = module.get<AuditService>(AuditService);
    configService = module.get<ConfigService>(ConfigService);
    mockProvider = module.get<GamstopMockProvider>(GamstopMockProvider);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  /**
   * TEST 1: Daily Deposit Limit - Enforcement
   * Verifies that daily deposit limits are strictly enforced
   * and cannot be bypassed
   */
  describe('Test 1: Daily Deposit Limit Enforcement', () => {
    it('should enforce daily deposit limit and reject exceeding deposits', async () => {
      // Setup: Player has $100 daily deposit limit, already deposited $80
      const limit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 80 }), // Already deposited $80
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      // Test 1a: Attempt deposit within limit ($15 - should ALLOW)
      const withinLimitResult = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 15, // Total: $80 + $15 = $95 (within $100 limit)
      });

      expect(withinLimitResult.allowed).toBe(true);
      expect(withinLimitResult.remaining).toBe(20); // $100 - $80 = $20 remaining BEFORE transaction
      expect(withinLimitResult.usedAmount).toBe(80);

      // Test 1b: Attempt deposit exceeding limit ($25 - should DENY)
      const exceedingResult = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 25, // Total: $80 + $25 = $105 (exceeds $100 limit)
      });

      expect(exceedingResult.allowed).toBe(false);
      expect(exceedingResult.remaining).toBe(20);
      expect(exceedingResult.reason).toContain('limit exceeded');

      // Test 1c: Attempt exact limit match ($20 - should ALLOW)
      const exactLimitResult = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 20, // Total: $80 + $20 = $100 (exactly at limit)
      });

      expect(exactLimitResult.allowed).toBe(true);
      expect(exactLimitResult.remaining).toBe(20); // $100 - $80 = $20 remaining (same as before)

      // Verify audit logging
      expect(kafkaService.publish).toHaveBeenCalledTimes(3);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_checked',
        expect.objectContaining({
          playerId: mockPlayerId,
          limitType: LimitType.DEPOSIT_DAILY,
        }),
      );
    });

    it('should prevent bypass attempts through multiple small transactions', async () => {
      const limit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      let totalDeposited = 0;

      // Simulate 10 deposits of $10 each
      for (let i = 0; i < 11; i++) {
        const queryBuilder = {
          select: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getRawOne: jest.fn().mockResolvedValue({ total: totalDeposited }),
        };
        jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

        const result = await playerLimitsService.checkLimit({
          playerId: mockPlayerId,
          tenantId: mockTenantId,
          limitType: LimitType.DEPOSIT_DAILY,
          amount: 10,
        });

        if (i < 10) {
          expect(result.allowed).toBe(true);
          totalDeposited += 10;
        } else {
          // 11th transaction should be denied
          expect(result.allowed).toBe(false);
          expect(result.reason).toContain('limit exceeded');
        }
      }
    });
  });

  /**
   * TEST 2: Weekly and Monthly Deposit Limits
   * Verifies that weekly and monthly limits work correctly
   */
  describe('Test 2: Weekly and Monthly Deposit Limits', () => {
    it('should enforce weekly deposit limit correctly', async () => {
      const limit = {
        id: 'limit-2',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_WEEKLY,
        amount: 500,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 450 }), // $450 already deposited this week
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const result = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_WEEKLY,
        amount: 60, // Would exceed limit
      });

      expect(result.allowed).toBe(false);
      expect(result.limitAmount).toBe(500);
      expect(result.usedAmount).toBe(450);
      expect(result.remaining).toBe(50);
    });

    it('should enforce monthly deposit limit correctly', async () => {
      const limit = {
        id: 'limit-3',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_MONTHLY,
        amount: 2000,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 1900 }), // $1900 already deposited this month
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const withinLimit = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_MONTHLY,
        amount: 50,
      });

      expect(withinLimit.allowed).toBe(true);

      const exceedsLimit = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_MONTHLY,
        amount: 150,
      });

      expect(exceedsLimit.allowed).toBe(false);
    });
  });

  /**
   * TEST 3: Loss Limits (Daily, Weekly, Monthly)
   * Verifies that loss limits calculate correctly (bets - wins)
   */
  describe('Test 3: Loss Limit Enforcement', () => {
    it('should enforce daily loss limit correctly (bets - wins)', async () => {
      const limit = {
        id: 'limit-4',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 50,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      // First check - setup mocks
      let queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn()
          .mockResolvedValueOnce({ total: 100 }) // Total bets = $100
          .mockResolvedValueOnce({ total: 60 }), // Total wins = $60, losses = $40
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const result = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 5, // Potential additional loss
      });

      expect(result.usedAmount).toBe(40); // $100 bets - $60 wins
      expect(result.limitAmount).toBe(50);
      expect(result.allowed).toBe(true); // $40 + $5 = $45 < $50

      // Test exceeding loss limit - reset mocks with new query builder
      queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn()
          .mockResolvedValueOnce({ total: 100 }) // Total bets = $100
          .mockResolvedValueOnce({ total: 60 }), // Total wins = $60, losses = $40
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const exceedingResult = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 15, // Would result in $55 total loss
      });

      expect(exceedingResult.allowed).toBe(false);
    });

    it('should handle edge case where wins exceed bets (no loss)', async () => {
      const limit = {
        id: 'limit-5',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 50,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn()
          .mockResolvedValueOnce({ total: 100 }) // Total bets = $100
          .mockResolvedValueOnce({ total: 120 }), // Total wins = $120 (player is winning!)
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const result = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 20,
      });

      expect(result.usedAmount).toBe(0); // No losses (wins > bets)
      expect(result.allowed).toBe(true);
    });
  });

  /**
   * TEST 4: Session Duration Limits
   * Verifies that session time limits are enforced
   */
  describe('Test 4: Session Duration Limit Enforcement', () => {
    it('should enforce session duration limit correctly', async () => {
      const limit = {
        id: 'limit-6',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.SESSION_DURATION,
        amount: 60, // 60 minutes max
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const activeSession = {
        id: 'session-1',
        playerId: mockPlayerId,
        createdAt: new Date(Date.now() - 45 * 60 * 1000), // Started 45 minutes ago
        status: SessionStatus.ACTIVE,
      } as unknown as Session;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(activeSession);

      const result = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.SESSION_DURATION,
        amount: 0, // Just checking current session
      });

      expect(result.usedAmount).toBe(45); // 45 minutes used
      expect(result.remaining).toBe(15); // 15 minutes remaining
      expect(result.allowed).toBe(true);
    });

    it('should deny continued play when session limit exceeded', async () => {
      const limit = {
        id: 'limit-7',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.SESSION_DURATION,
        amount: 60, // 60 minutes max
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const activeSession = {
        id: 'session-2',
        playerId: mockPlayerId,
        createdAt: new Date(Date.now() - 65 * 60 * 1000), // Started 65 minutes ago
        status: SessionStatus.ACTIVE,
      } as unknown as Session;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(activeSession);

      const result = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.SESSION_DURATION,
        amount: 0,
      });

      expect(result.usedAmount).toBe(65); // 65 minutes used
      expect(result.remaining).toBe(0); // No time remaining
      expect(result.allowed).toBe(false); // Should be denied
    });
  });

  /**
   * TEST 5: Self-Exclusion - Immediate Blocking
   * Verifies that self-exclusion immediately blocks all gambling activities
   */
  describe('Test 5: Self-Exclusion Immediate Enforcement', () => {
    it('should immediately block player upon self-exclusion', async () => {
      const mockExclusion = {
        id: 'exclusion-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.DAYS_30,
        status: SelfExclusionStatus.ACTIVE,
        scope: SelfExclusionScope.MULTI_TENANT,
        startedAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        reason: 'Need a break',
      } as SelfExclusion;

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(selfExclusionRepo, 'findOne')
        .mockResolvedValueOnce(null) // No existing exclusion
        .mockResolvedValueOnce(mockExclusion); // After creation
      jest.spyOn(selfExclusionRepo, 'create').mockReturnValue(mockExclusion as any);
      jest.spyOn(selfExclusionRepo, 'save').mockResolvedValue(mockExclusion as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      // Create self-exclusion
      const result = await selfExclusionService.excludePlayer(
        mockPlayerId,
        mockTenantId,
        SelfExclusionDuration.DAYS_30,
        'Need a break',
      );

      expect(result.status).toBe(SelfExclusionStatus.ACTIVE);
      expect(playerRepo.update).toHaveBeenCalledWith(
        { id: mockPlayerId, tenantId: mockTenantId },
        { status: PlayerStatus.SELF_EXCLUDED },
      );

      // Verify player is blocked
      const checkResult = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);
      expect(checkResult.isExcluded).toBe(true);
      expect(checkResult.exclusion).toBeDefined();

      // Verify Kafka events
      expect(kafkaService.publish).toHaveBeenCalledWith(
        expect.stringContaining('self_excluded'),
        expect.objectContaining({
          playerId: mockPlayerId,
          duration: SelfExclusionDuration.DAYS_30,
        }),
        mockPlayerId,
      );
    });

    it('should prevent duplicate self-exclusion', async () => {
      const existingExclusion = {
        id: 'exclusion-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: SelfExclusionStatus.ACTIVE,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      } as SelfExclusion;

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(existingExclusion as any);

      await expect(
        selfExclusionService.excludePlayer(
          mockPlayerId,
          mockTenantId,
          SelfExclusionDuration.DAYS_7,
        ),
      ).rejects.toThrow(ConflictException);
    });
  });

  /**
   * TEST 6: Self-Exclusion Periods (24h, 7d, 30d, 6m, 1y, permanent)
   * Verifies all self-exclusion durations work correctly
   */
  describe('Test 6: Self-Exclusion Duration Periods', () => {
    const testCases = [
      { duration: SelfExclusionDuration.HOURS_24, expectedMs: 24 * 60 * 60 * 1000 },
      { duration: SelfExclusionDuration.DAYS_7, expectedMs: 7 * 24 * 60 * 60 * 1000 },
      { duration: SelfExclusionDuration.DAYS_30, expectedMs: 30 * 24 * 60 * 60 * 1000 },
      { duration: SelfExclusionDuration.MONTHS_6, expectedMs: null }, // Calculated differently
      { duration: SelfExclusionDuration.YEAR_1, expectedMs: null }, // Calculated differently
      { duration: SelfExclusionDuration.PERMANENT, expectedMs: null }, // No expiry
    ];

    testCases.forEach(({ duration, expectedMs }) => {
      it(`should correctly set expiry for ${duration} exclusion`, async () => {
        jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
        jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(null);
        jest.spyOn(selfExclusionRepo, 'create').mockImplementation((data) => data as any);
        jest.spyOn(selfExclusionRepo, 'save').mockImplementation((data) => Promise.resolve(data as any));
        jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

        const result = await selfExclusionService.excludePlayer(
          mockPlayerId,
          mockTenantId,
          duration,
        );

        if (duration === SelfExclusionDuration.PERMANENT) {
          expect(result.expiresAt).toBeNull();
        } else {
          expect(result.expiresAt).toBeDefined();
          expect(result.expiresAt).toBeInstanceOf(Date);

          if (expectedMs) {
            const actualDuration = result.expiresAt!.getTime() - result.startedAt.getTime();
            expect(actualDuration).toBeCloseTo(expectedMs, -3); // Within 1 second
          }
        }

        expect(result.duration).toBe(duration);
        expect(result.status).toBe(SelfExclusionStatus.ACTIVE);
      });
    });

    it('should auto-expire exclusion when period ends', async () => {
      const expiredExclusion = {
        id: 'exclusion-expired',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: SelfExclusionStatus.ACTIVE,
        expiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
      } as SelfExclusion;

      jest.spyOn(selfExclusionRepo, 'findOne')
        .mockResolvedValueOnce(expiredExclusion)
        .mockResolvedValueOnce(expiredExclusion);
      jest.spyOn(selfExclusionRepo, 'save').mockResolvedValue({
        ...expiredExclusion,
        status: SelfExclusionStatus.EXPIRED,
      } as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);

      expect(result.isExcluded).toBe(false);
      expect(selfExclusionRepo.save).toHaveBeenCalled();
      expect(playerRepo.update).toHaveBeenCalledWith(
        { id: mockPlayerId, tenantId: mockTenantId },
        { status: PlayerStatus.ACTIVE },
      );
    });
  });

  /**
   * TEST 7: GAMSTOP Integration - UK Players
   * Verifies GAMSTOP checks work correctly for UK players
   */
  describe('Test 7: GAMSTOP Integration', () => {
    it('should check UK players against GAMSTOP registry', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'gamstop-check-1',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-id',
        checkId: 'gamstop-check-1',
      } as any);

      const result = await gamstopService.checkPlayer(
        mockPlayerId,
        mockTenantId,
        GamstopCheckReason.REGISTRATION,
      );

      expect(result).toBeDefined();
      expect(result.isExcluded).toBe(false); // Clean player
      expect(result.status).toBe(GamstopExclusionStatus.NOT_EXCLUDED);
      expect(result.checkId).toBeDefined();

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: expect.stringContaining('GAMSTOP'),
          playerId: mockPlayerId,
        }),
      );
    });

    it('should detect GAMSTOP excluded players', async () => {
      const excludedPlayer = {
        ...mockPlayer,
        email: 'excluded.player@test.com', // Mock provider detects this as excluded
      };

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(excludedPlayer as any);
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'gamstop-check-2',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-check-id',
        checkId: 'gamstop-check-2',
      } as any);

      const result = await gamstopService.checkPlayer(
        excludedPlayer.id,
        mockTenantId,
        GamstopCheckReason.REGISTRATION,
      );

      expect(result.isExcluded).toBe(true);
      expect(result.status).toBe(GamstopExclusionStatus.EXCLUDED);
      expect(result.exclusionEndDate).toBeDefined();
    });

    it('should skip GAMSTOP check for non-UK players', async () => {
      const nonUkPlayer = { ...mockPlayer, country: 'US' };

      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(nonUkPlayer as any);

      const result = await gamstopService.checkPlayer(
        nonUkPlayer.id,
        mockTenantId,
        GamstopCheckReason.REGISTRATION,
      );

      expect(result.isExcluded).toBe(false);
      expect(result.checkId).toContain('skipped-country');
      expect(gamstopCheckRepo.save).not.toHaveBeenCalled();
    });

    it('should fail-closed when GAMSTOP API is unavailable', async () => {
      jest.spyOn(playerRepo, 'findOne').mockResolvedValue(mockPlayer as any);
      jest.spyOn(mockProvider, 'checkExclusion').mockRejectedValue(new Error('API unavailable'));
      jest.spyOn(gamstopCheckRepo, 'create').mockReturnValue({
        checkId: 'error-check',
      } as any);
      jest.spyOn(gamstopCheckRepo, 'save').mockResolvedValue({
        id: 'gamstop-error-id',
        checkId: 'error-check',
      } as any);

      const result = await gamstopService.checkPlayer(
        mockPlayerId,
        mockTenantId,
        GamstopCheckReason.DEPOSIT,
      );

      // CRITICAL: Should block player when API fails (fail-closed)
      expect(result.isExcluded).toBe(true);
      expect(result.status).toBe(GamstopExclusionStatus.ERROR);
      expect(result.errorMessage).toBe('API unavailable');

      // Verify fail-closed is logged
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            failMode: 'closed',
            failClosedApplied: true,
          }),
        }),
      );
    });
  });

  /**
   * TEST 8: Limit Increase Cooling-Off Period
   * Verifies that limit increases require cooling-off period (24-72 hours)
   */
  describe('Test 8: Limit Increase Cooling-Off Period', () => {
    it('should require cooling-off period for limit increases', async () => {
      const existingLimit = {
        id: 'limit-8',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const coolingOffHours = 24;
      const effectiveAt = new Date(Date.now() + coolingOffHours * 60 * 60 * 1000);

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(existingLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...existingLimit,
        status: LimitStatus.PENDING_INCREASE,
      } as PlayerLimit);
      jest.spyOn(changeRequestRepo, 'create').mockReturnValue({
        id: 'request-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        requestType: RequestType.INCREASE,
        currentAmount: 100,
        requestedAmount: 200,
        status: RequestStatus.PENDING,
        coolingOffHours,
        effectiveAt,
      } as LimitChangeRequest);
      jest.spyOn(changeRequestRepo, 'save').mockResolvedValue({
        id: 'request-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        requestType: RequestType.INCREASE,
        currentAmount: 100,
        requestedAmount: 200,
        status: RequestStatus.PENDING,
        requestedAt: new Date(),
        effectiveAt,
        coolingOffHours,
      } as any);

      const result = await playerLimitsService.setLimit(mockPlayerId, mockTenantId, {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 200, // Increase from 100 to 200
      });

      expect(result).toHaveProperty('requestType', RequestType.INCREASE);
      expect(result).toHaveProperty('coolingOffHours', 24);
      expect(result).toHaveProperty('effectiveAt');

      // Verify limit is marked as pending
      expect(playerLimitRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: LimitStatus.PENDING_INCREASE,
        }),
      );

      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_increase_requested',
        expect.any(Object),
      );
    });

    it('should reject limit increase processing before cooling-off period ends', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const changeRequest = {
        id: 'request-2',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: RequestStatus.PENDING,
        effectiveAt: futureDate, // Still in cooling-off
      } as LimitChangeRequest;

      jest.spyOn(changeRequestRepo, 'findOne').mockResolvedValue(changeRequest);

      await expect(
        playerLimitsService.processLimitIncrease('request-2'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow limit increase processing after cooling-off period', async () => {
      const pastDate = new Date(Date.now() - 1000);
      const changeRequest = {
        id: 'request-3',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        currentAmount: 100,
        requestedAmount: 200,
        status: RequestStatus.PENDING,
        effectiveAt: pastDate, // Cooling-off ended
        playerLimitId: 'limit-9',
      } as LimitChangeRequest;

      const playerLimit = {
        id: 'limit-9',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        amount: 100,
        status: LimitStatus.PENDING_INCREASE,
      } as PlayerLimit;

      jest.spyOn(changeRequestRepo, 'findOne').mockResolvedValue(changeRequest);
      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(playerLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...playerLimit,
        amount: 200,
        previousAmount: 100,
        status: LimitStatus.ACTIVE,
      } as any);
      jest.spyOn(changeRequestRepo, 'save').mockResolvedValue({
        ...changeRequest,
        status: RequestStatus.APPROVED,
      } as any);

      const result = await playerLimitsService.processLimitIncrease('request-3');

      expect(result.amount).toBe(200);
      expect(result.status).toBe(LimitStatus.ACTIVE);

      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_increased',
        expect.any(Object),
      );
    });
  });

  /**
   * TEST 9: Limit Decrease - Immediate Effect
   * Verifies that limit decreases take effect immediately (no cooling-off)
   */
  describe('Test 9: Limit Decrease Immediate Effect', () => {
    it('should immediately apply limit decreases without cooling-off period', async () => {
      const existingLimit = {
        id: 'limit-10',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 200,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(existingLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...existingLimit,
        amount: 50,
        previousAmount: 200,
        effectiveAt: new Date(),
      } as any);

      const result = await playerLimitsService.setLimit(mockPlayerId, mockTenantId, {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 50, // Decrease from 200 to 50
      });

      expect(result).toHaveProperty('amount', 50);
      expect(result).toHaveProperty('previousAmount', 200);

      // Should NOT create a change request
      expect(changeRequestRepo.create).not.toHaveBeenCalled();

      // Should publish decrease event
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_decreased',
        expect.objectContaining({
          previousAmount: 200,
          newAmount: 50,
        }),
      );
    });

    it('should immediately enforce decreased limits on next transaction', async () => {
      // Player has $100 daily limit, wants to decrease to $50, already deposited $75
      const existingLimit = {
        id: 'limit-11',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      jest.spyOn(playerLimitRepo, 'findOne')
        .mockResolvedValueOnce(existingLimit)
        .mockResolvedValueOnce({
          ...existingLimit,
          amount: 50, // After decrease
        } as PlayerLimit);

      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...existingLimit,
        amount: 50,
      } as any);

      // Decrease limit
      await playerLimitsService.setLimit(mockPlayerId, mockTenantId, {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 50,
      });

      // Try to deposit more (should be blocked by new lower limit)
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 45 }), // Already deposited $45
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const checkResult = await playerLimitsService.checkLimit({
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 10, // Would be allowed under old $100 limit, but not under new $50 limit
      });

      expect(checkResult.allowed).toBe(false); // Blocked by new limit
      expect(checkResult.limitAmount).toBe(50);
    });
  });

  /**
   * TEST 10: Self-Exclusion Reversal Cooling-Off Period
   * Verifies reversal requests require 7-day cooling-off and KYC re-verification
   */
  describe('Test 10: Self-Exclusion Reversal Cooling-Off', () => {
    it('should create reversal request with 7-day cooling-off period', async () => {
      const mockExclusion = {
        id: 'exclusion-10',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.DAYS_30,
        status: SelfExclusionStatus.ACTIVE,
      } as SelfExclusion;

      const coolingOffDays = 7;
      const coolingOffEndsAt = new Date();
      coolingOffEndsAt.setDate(coolingOffEndsAt.getDate() + coolingOffDays);

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(mockExclusion as any);
      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(reversalRequestRepo, 'create').mockReturnValue({
        id: 'reversal-1',
        exclusionId: 'exclusion-10',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt,
        kycReverified: false,
      } as any);
      jest.spyOn(reversalRequestRepo, 'save').mockResolvedValue({
        id: 'reversal-1',
        exclusionId: 'exclusion-10',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt,
        kycReverified: false,
      } as any);

      const result = await selfExclusionService.requestReversal(
        mockPlayerId,
        mockTenantId,
        'exclusion-10',
        'Ready to return',
      );

      expect(result.status).toBe(ReversalRequestStatus.COOLING_OFF);
      expect(result.coolingOffEndsAt).toBeDefined();
      expect(result.kycReverified).toBe(false);
    });

    it('should reject reversal before cooling-off period ends', async () => {
      const futureDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const reversalRequest = {
        id: 'reversal-2',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt: futureDate,
        kycReverified: true,
      } as ExclusionReversalRequest;

      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(reversalRequest as any);

      await expect(
        selfExclusionService.processReversal('reversal-2', mockTenantId, true),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject reversal without KYC re-verification', async () => {
      const pastDate = new Date(Date.now() - 1000);
      const reversalRequest = {
        id: 'reversal-3',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt: pastDate,
        kycReverified: false, // KYC not reverified
      } as ExclusionReversalRequest;

      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(reversalRequest as any);

      await expect(
        selfExclusionService.processReversal('reversal-3', mockTenantId, true),
      ).rejects.toThrow(BadRequestException);
    });

    it('should approve reversal after cooling-off and KYC re-verification', async () => {
      const pastDate = new Date(Date.now() - 1000);
      const reversalRequest = {
        id: 'reversal-4',
        exclusionId: 'exclusion-11',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: ReversalRequestStatus.COOLING_OFF,
        coolingOffEndsAt: pastDate,
        kycReverified: true, // KYC verified
      } as ExclusionReversalRequest;

      jest.spyOn(reversalRequestRepo, 'findOne').mockResolvedValue(reversalRequest as any);
      jest.spyOn(reversalRequestRepo, 'save').mockResolvedValue({
        ...reversalRequest,
        status: ReversalRequestStatus.APPROVED,
      } as any);
      jest.spyOn(selfExclusionRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(playerRepo, 'update').mockResolvedValue({} as any);

      const result = await selfExclusionService.processReversal(
        'reversal-4',
        mockTenantId,
        true,
        'admin-123',
        'Approved',
      );

      expect(result.status).toBe(ReversalRequestStatus.APPROVED);
      expect(selfExclusionRepo.update).toHaveBeenCalled();
      expect(playerRepo.update).toHaveBeenCalledWith(
        { id: mockPlayerId, tenantId: mockTenantId },
        { status: PlayerStatus.ACTIVE },
      );
    });
  });

  /**
   * TEST 11: Permanent Self-Exclusion Cannot Be Reversed
   * Verifies that permanent exclusions cannot be reversed
   */
  describe('Test 11: Permanent Self-Exclusion', () => {
    it('should prevent reversal of permanent exclusion', async () => {
      const permanentExclusion = {
        id: 'exclusion-perm',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.PERMANENT,
        status: SelfExclusionStatus.ACTIVE,
        expiresAt: null,
      } as SelfExclusion;

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(permanentExclusion as any);

      await expect(
        selfExclusionService.requestReversal(
          mockPlayerId,
          mockTenantId,
          'exclusion-perm',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should keep permanent exclusion active indefinitely', async () => {
      const permanentExclusion = {
        id: 'exclusion-perm-2',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.PERMANENT,
        status: SelfExclusionStatus.ACTIVE,
        startedAt: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000), // Started 1 year ago
        expiresAt: null, // Never expires
      } as SelfExclusion;

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(permanentExclusion as any);

      const result = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);

      expect(result.isExcluded).toBe(true);
      expect(result.exclusion?.expiresAt).toBeNull();

      // Should NOT auto-expire
      expect(selfExclusionRepo.save).not.toHaveBeenCalled();
    });
  });

  /**
   * TEST 12: Cross-Tenant Self-Exclusion (Multi-Tenant Scope)
   * Verifies that multi-tenant exclusions block player across all tenants
   */
  describe('Test 12: Cross-Tenant Self-Exclusion', () => {
    it('should block player across all tenants with MULTI_TENANT scope', async () => {
      const multiTenantExclusion = {
        id: 'exclusion-multi',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.MONTHS_6,
        status: SelfExclusionStatus.ACTIVE,
        scope: SelfExclusionScope.MULTI_TENANT, // Applies to ALL tenants
        expiresAt: new Date(Date.now() + 6 * 30 * 24 * 60 * 60 * 1000),
      } as SelfExclusion;

      jest.spyOn(selfExclusionRepo, 'findOne').mockResolvedValue(multiTenantExclusion as any);

      // Check on original tenant
      const result1 = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);
      expect(result1.isExcluded).toBe(true);

      // Check on different tenant
      const result2 = await selfExclusionService.isExcluded(mockPlayerId, 'tenant-different-002');
      expect(result2.isExcluded).toBe(true);
    });

    it('should only block player on single tenant with SINGLE_TENANT scope', async () => {
      const singleTenantExclusion = {
        id: 'exclusion-single',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        duration: SelfExclusionDuration.DAYS_30,
        status: SelfExclusionStatus.ACTIVE,
        scope: SelfExclusionScope.SINGLE_TENANT, // Only applies to this tenant
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      } as SelfExclusion;

      jest.spyOn(selfExclusionRepo, 'findOne')
        .mockResolvedValueOnce(singleTenantExclusion as any) // Blocked on original tenant
        .mockResolvedValueOnce(null); // Not blocked on different tenant

      // Disable GAMSTOP for second check to prevent fail-closed
      jest.spyOn(gamstopService, 'isEnabledForTenant')
        .mockResolvedValueOnce(false) // First check
        .mockResolvedValueOnce(false); // Second check

      // Check on original tenant - should be blocked
      const result1 = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);
      expect(result1.isExcluded).toBe(true);

      // Check on different tenant - should NOT be blocked
      const result2 = await selfExclusionService.isExcluded(mockPlayerId, 'tenant-different-002');
      expect(result2.isExcluded).toBe(false);
    });
  });

  /**
   * BONUS TEST: Fail-Closed Behavior
   * Verifies that the system blocks players when checks fail (safety first)
   */
  describe('Bonus Test: Fail-Closed Safety Mechanism', () => {
    it('should block player when self-exclusion check fails (fail-closed)', async () => {
      jest.spyOn(selfExclusionRepo, 'findOne').mockRejectedValue(new Error('Database error'));

      const result = await selfExclusionService.isExcluded(mockPlayerId, mockTenantId);

      // CRITICAL: Should block player on error (fail-closed)
      expect(result.isExcluded).toBe(true);

      // Should log critical error
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            failClosed: true,
          }),
        }),
      );
    });
  });
});
