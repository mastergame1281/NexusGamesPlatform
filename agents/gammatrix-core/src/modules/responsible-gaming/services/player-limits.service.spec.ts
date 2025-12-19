import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { PlayerLimitsService } from './player-limits.service';
import { PlayerLimit, LimitType, LimitStatus, LimitPeriod } from '../entities/player-limit.entity';
import { LimitChangeRequest, RequestStatus, RequestType } from '../entities/limit-change-request.entity';
import { Transaction, TransactionType, TransactionStatus } from '../../transaction/entities/transaction.entity';
import { Session } from '../../session/entities/session.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { KafkaService } from '../../../shared/kafka/kafka.service';
import { AuditService } from '../../audit/audit.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('PlayerLimitsService - GLI-19 §2.5 Player Limits Enforcement', () => {
  let service: PlayerLimitsService;
  let playerLimitRepo: Repository<PlayerLimit>;
  let changeRequestRepo: Repository<LimitChangeRequest>;
  let transactionRepo: Repository<Transaction>;
  let sessionRepo: Repository<Session>;
  let walletRepo: Repository<Wallet>;
  let kafkaService: KafkaService;
  let auditService: AuditService;
  let configService: ConfigService;

  const mockPlayerId = 'player-123';
  const mockTenantId = 'tenant-001';
  const mockWalletId = 'wallet-123';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PlayerLimitsService,
        {
          provide: getRepositoryToken(PlayerLimit),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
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
          provide: KafkaService,
          useValue: {
            publish: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            log: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, defaultValue?: any) => {
              if (key.includes('COOLING_OFF_HOURS')) return 24;
              return defaultValue;
            }),
          },
        },
      ],
    }).compile();

    service = module.get<PlayerLimitsService>(PlayerLimitsService);
    playerLimitRepo = module.get<Repository<PlayerLimit>>(getRepositoryToken(PlayerLimit));
    changeRequestRepo = module.get<Repository<LimitChangeRequest>>(getRepositoryToken(LimitChangeRequest));
    transactionRepo = module.get<Repository<Transaction>>(getRepositoryToken(Transaction));
    sessionRepo = module.get<Repository<Session>>(getRepositoryToken(Session));
    walletRepo = module.get<Repository<Wallet>>(getRepositoryToken(Wallet));
    kafkaService = module.get<KafkaService>(KafkaService);
    auditService = module.get<AuditService>(AuditService);
    configService = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Test 1: Create new deposit limit', () => {
    it('should create a new daily deposit limit for a player', async () => {
      const dto = {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
      };

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(null);
      jest.spyOn(playerLimitRepo, 'create').mockReturnValue({
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        period: LimitPeriod.DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
        effectiveAt: new Date(),
        setByPlayer: true,
      } as PlayerLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        period: LimitPeriod.DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
        effectiveAt: new Date(),
        setByPlayer: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as PlayerLimit);

      const result = await service.setLimit(mockPlayerId, mockTenantId, dto);

      expect(result).toBeDefined();
      expect(result).toHaveProperty('limitType', LimitType.DEPOSIT_DAILY);
      expect(result).toHaveProperty('amount', 100);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_set',
        expect.objectContaining({
          playerId: mockPlayerId,
          tenantId: mockTenantId,
          limitType: LimitType.DEPOSIT_DAILY,
          amount: 100,
        }),
      );
      expect(auditService.log).toHaveBeenCalled();
    });
  });

  describe('Test 2: Decrease limit (immediate effect)', () => {
    it('should immediately apply a limit decrease', async () => {
      const existingLimit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const dto = {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 50, // Decrease from 100 to 50
      };

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(existingLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...existingLimit,
        amount: 50,
        previousAmount: 100,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as PlayerLimit);

      const result = await service.setLimit(mockPlayerId, mockTenantId, dto);

      expect(result).toHaveProperty('amount', 50);
      expect(result).toHaveProperty('previousAmount', 100);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_decreased',
        expect.objectContaining({
          playerId: mockPlayerId,
          previousAmount: 100,
          newAmount: 50,
        }),
      );
    });
  });

  describe('Test 3: Increase limit (cooling off period)', () => {
    it('should create a limit change request for increase with cooling off period', async () => {
      const existingLimit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const dto = {
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 200, // Increase from 100 to 200
      };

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
        coolingOffHours: 24,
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
        effectiveAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        coolingOffHours: 24,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as LimitChangeRequest);

      const result = await service.setLimit(mockPlayerId, mockTenantId, dto);

      expect(result).toHaveProperty('requestType', RequestType.INCREASE);
      expect(result).toHaveProperty('currentAmount', 100);
      expect(result).toHaveProperty('requestedAmount', 200);
      expect(result).toHaveProperty('coolingOffHours', 24);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_increase_requested',
        expect.any(Object),
      );
    });
  });

  describe('Test 4: Check limit - within limit', () => {
    it('should allow transaction when within daily deposit limit', async () => {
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
        getRawOne: jest.fn().mockResolvedValue({ total: 30 }), // $30 already deposited
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 50, // Trying to deposit $50, total would be $80 (within $100 limit)
      };

      const result = await service.checkLimit(dto);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(20); // $100 - $30 - $50 = $20
      expect(result.limitAmount).toBe(100);
      expect(result.usedAmount).toBe(30);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_checked',
        expect.objectContaining({
          allowed: true,
          remaining: 20,
        }),
      );
    });
  });

  describe('Test 5: Check limit - exceeds limit', () => {
    it('should deny transaction when exceeding daily deposit limit', async () => {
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
        getRawOne: jest.fn().mockResolvedValue({ total: 80 }), // $80 already deposited
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 30, // Trying to deposit $30, total would be $110 (exceeds $100 limit)
      };

      const result = await service.checkLimit(dto);

      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(20);
      expect(result.reason).toContain('limit exceeded');
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_checked',
        expect.objectContaining({
          allowed: false,
        }),
      );
    });
  });

  describe('Test 6: Check limit - no limit set', () => {
    it('should allow transaction when no limit is set', async () => {
      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(null);

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 1000,
      };

      const result = await service.checkLimit(dto);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(Number.MAX_SAFE_INTEGER);
      expect(result.limitAmount).toBe(0);
    });
  });

  describe('Test 7: Process limit increase after cooling off', () => {
    it('should apply limit increase after cooling off period expires', async () => {
      const pastDate = new Date(Date.now() - 1000); // 1 second ago
      const changeRequest = {
        id: 'request-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        requestType: RequestType.INCREASE,
        currentAmount: 100,
        requestedAmount: 200,
        status: RequestStatus.PENDING,
        effectiveAt: pastDate, // Cooling off has elapsed
        playerLimitId: 'limit-1',
      } as LimitChangeRequest;

      const playerLimit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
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
        createdAt: new Date(),
        updatedAt: new Date(),
      } as PlayerLimit);
      jest.spyOn(changeRequestRepo, 'save').mockResolvedValue({
        ...changeRequest,
        status: RequestStatus.APPROVED,
        processedAt: new Date(),
      } as LimitChangeRequest);

      const result = await service.processLimitIncrease('request-1');

      expect(result.amount).toBe(200);
      expect(result.previousAmount).toBe(100);
      expect(result.status).toBe(LimitStatus.ACTIVE);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_increased',
        expect.any(Object),
      );
    });
  });

  describe('Test 8: Process limit increase - cooling off not elapsed', () => {
    it('should throw error if cooling off period has not elapsed', async () => {
      const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours from now
      const changeRequest = {
        id: 'request-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: RequestStatus.PENDING,
        effectiveAt: futureDate, // Cooling off not yet elapsed
      } as LimitChangeRequest;

      jest.spyOn(changeRequestRepo, 'findOne').mockResolvedValue(changeRequest);

      await expect(service.processLimitIncrease('request-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('Test 9: Cancel limit increase request', () => {
    it('should cancel a pending limit increase request', async () => {
      const changeRequest = {
        id: 'request-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        status: RequestStatus.PENDING,
        playerLimitId: 'limit-1',
      } as LimitChangeRequest;

      const playerLimit = {
        id: 'limit-1',
        status: LimitStatus.PENDING_INCREASE,
      } as PlayerLimit;

      jest.spyOn(changeRequestRepo, 'findOne').mockResolvedValue(changeRequest);
      jest.spyOn(changeRequestRepo, 'save').mockResolvedValue({
        ...changeRequest,
        status: RequestStatus.CANCELLED,
        cancellationReason: 'Player cancelled',
      } as LimitChangeRequest);
      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(playerLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...playerLimit,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit);

      await service.cancelLimitRequest('request-1', mockPlayerId, mockTenantId, 'Player cancelled');

      expect(changeRequestRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: RequestStatus.CANCELLED,
          cancellationReason: 'Player cancelled',
        }),
      );
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_request_cancelled',
        expect.any(Object),
      );
    });
  });

  describe('Test 10: Get all player limits and usage', () => {
    it('should return all limits, pending requests, and current usage', async () => {
      const limits = [
        {
          id: 'limit-1',
          playerId: mockPlayerId,
          tenantId: mockTenantId,
          limitType: LimitType.DEPOSIT_DAILY,
          period: LimitPeriod.DAILY,
          amount: 100,
          status: LimitStatus.ACTIVE,
          setByPlayer: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as PlayerLimit,
      ];

      const pendingRequests = [
        {
          id: 'request-1',
          playerId: mockPlayerId,
          tenantId: mockTenantId,
          limitType: LimitType.DEPOSIT_WEEKLY,
          requestType: RequestType.INCREASE,
          currentAmount: 500,
          requestedAmount: 1000,
          status: RequestStatus.PENDING,
          requestedAt: new Date(),
          effectiveAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
          coolingOffHours: 24,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as LimitChangeRequest,
      ];

      jest.spyOn(playerLimitRepo, 'find').mockResolvedValue(limits);
      jest.spyOn(changeRequestRepo, 'find').mockResolvedValue(pendingRequests);
      jest.spyOn(walletRepo, 'findOne').mockResolvedValue({
        id: mockWalletId,
        playerId: mockPlayerId,
      } as unknown as Wallet);

      const queryBuilder = {
        select: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getRawOne: jest.fn().mockResolvedValue({ total: 0 }),
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(null);

      const result = await service.getLimits(mockPlayerId, mockTenantId);

      expect(result.limits).toHaveLength(1);
      expect(result.pendingRequests).toHaveLength(1);
      expect(result.currentUsage).toBeDefined();
      expect(result.currentUsage).toHaveProperty('dailyDeposits');
      expect(result.currentUsage).toHaveProperty('weeklyDeposits');
      expect(result.currentUsage).toHaveProperty('monthlyDeposits');
    });
  });

  describe('Test 11: Loss limit calculation', () => {
    it('should correctly calculate losses (bets - wins)', async () => {
      const limit = {
        id: 'limit-1',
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
          .mockResolvedValueOnce({ total: 60 }), // Total wins = $60, so losses = $40
      };
      jest.spyOn(transactionRepo, 'createQueryBuilder').mockReturnValue(queryBuilder as any);

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.LOSS_DAILY,
        amount: 5, // Trying to bet $5, which would result in potential additional loss
      };

      const result = await service.checkLimit(dto);

      expect(result.usedAmount).toBe(40); // $100 bets - $60 wins = $40 losses
      expect(result.limitAmount).toBe(50);
      expect(result.allowed).toBe(true); // $40 + $5 = $45, still within $50 limit
    });
  });

  describe('Test 12: Admin override with skip cooling off', () => {
    it('should allow admin to set limit without cooling off period', async () => {
      const existingLimit = {
        id: 'limit-1',
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 100,
        status: LimitStatus.ACTIVE,
      } as PlayerLimit;

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.DEPOSIT_DAILY,
        amount: 200,
        skipCoolingOff: true,
      };

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(existingLimit);
      jest.spyOn(playerLimitRepo, 'save').mockResolvedValue({
        ...existingLimit,
        amount: 200,
        status: LimitStatus.ACTIVE,
        setByPlayer: false,
        setByAdminId: 'admin-123',
        createdAt: new Date(),
        updatedAt: new Date(),
      } as PlayerLimit);

      const result = await service.adminSetLimit(dto, 'admin-123');

      expect(result.amount).toBe(200);
      expect(result.setByPlayer).toBe(false);
      expect(kafkaService.publish).toHaveBeenCalledWith(
        'gammatrix.player.limit_set_by_admin',
        expect.objectContaining({
          skipCoolingOff: true,
          adminId: 'admin-123',
        }),
      );
    });
  });

  describe('Test 13: Session duration limit', () => {
    it('should check session duration limit correctly', async () => {
      const limit = {
        id: 'limit-1',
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
        status: 'ACTIVE',
      } as unknown as Session;

      jest.spyOn(playerLimitRepo, 'findOne').mockResolvedValue(limit);
      jest.spyOn(sessionRepo, 'findOne').mockResolvedValue(activeSession);

      const dto = {
        playerId: mockPlayerId,
        tenantId: mockTenantId,
        limitType: LimitType.SESSION_DURATION,
        amount: 0, // Checking current session duration
      };

      const result = await service.checkLimit(dto);

      expect(result.usedAmount).toBe(45); // 45 minutes used
      expect(result.remaining).toBe(15); // 15 minutes remaining
      expect(result.allowed).toBe(true);
    });
  });
});
