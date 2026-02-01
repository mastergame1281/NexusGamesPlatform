import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, Not, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { BonusService } from './bonus.service';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { DepositWagering, DepositWageringStatus } from './entities/deposit-wagering.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { AbusePreventionService } from '../abuse-prevention/abuse-prevention.service';
import dayjs from 'dayjs';

/**
 * Comprehensive BonusService Test Suite
 *
 * Tests cover:
 * 1. Bonus Types - All bonus types (WELCOME, DEPOSIT, NO_DEPOSIT, etc.)
 * 2. Eligibility - Player eligibility checks
 * 3. Claiming - Bonus claiming process
 * 4. Wagering Calculation - 100% accuracy verification
 * 5. Expiration - Bonus expiration logic
 * 6. Abuse Detection - Integration with abuse prevention
 * 7. Bonus Code Validation
 * 8. Multi-bonus Scenarios
 * 9. Date Range Validation
 * 10. Percentage vs Fixed Amount Bonuses
 * 11. Free Spins and Free Bets
 * 12. Edge Cases and Error Handling
 */
describe('BonusService - Comprehensive Test Suite', () => {
  let service: BonusService;
  let bonusRepo: jest.Mocked<Repository<Bonus>>;
  let playerBonusRepo: jest.Mocked<Repository<PlayerBonus>>;
  let depositWageringRepo: jest.Mocked<Repository<DepositWagering>>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let kafkaService: jest.Mocked<KafkaService>;
  let abusePreventionService: jest.Mocked<AbusePreventionService>;

  const TENANT_ID = 'test-tenant-123';
  const PLAYER_ID = 'player-456';
  const BONUS_ID = 'bonus-789';

  // Helper to create mock query builder
  const createMockQueryBuilder = () => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    getOne: jest.fn().mockResolvedValue(null),
  });

  beforeEach(async () => {
    const mockQueryBuilder = createMockQueryBuilder();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BonusService,
        {
          provide: getRepositoryToken(Bonus),
          useValue: {
            create: jest.fn((entity) => entity),
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: entity.id || 'new-bonus-id' })),
            findOne: jest.fn(),
            find: jest.fn(),
            createQueryBuilder: jest.fn(() => mockQueryBuilder),
          },
        },
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: {
            create: jest.fn((entity) => entity),
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: entity.id || 'new-player-bonus-id' })),
            findOne: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
            createQueryBuilder: jest.fn(() => mockQueryBuilder),
          },
        },
        {
          provide: getRepositoryToken(DepositWagering),
          useValue: {
            create: jest.fn((entity) => entity),
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: entity.id || 'new-deposit-wagering-id' })),
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: EventEmitter2,
          useValue: {
            emit: jest.fn(),
          },
        },
        {
          provide: KafkaService,
          useValue: {
            publishBonusClaimed: jest.fn(),
            publishBonusForfeited: jest.fn(),
          },
        },
        {
          provide: AbusePreventionService,
          useValue: {
            canClaimBonus: jest.fn(),
            detectAbusePatterns: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<BonusService>(BonusService);
    bonusRepo = module.get(getRepositoryToken(Bonus));
    playerBonusRepo = module.get(getRepositoryToken(PlayerBonus));
    depositWageringRepo = module.get(getRepositoryToken(DepositWagering));
    eventEmitter = module.get(EventEmitter2);
    kafkaService = module.get(KafkaService);
    abusePreventionService = module.get(AbusePreventionService);

    jest.clearAllMocks();
  });

  /**
   * TEST SUITE 1: BONUS TYPES
   * Verify all bonus types can be created and claimed correctly
   */
  describe('1. Bonus Types', () => {
    const bonusTypes = [
      BonusType.WELCOME,
      BonusType.DEPOSIT,
      BonusType.NO_DEPOSIT,
      BonusType.FREE_SPINS,
      BonusType.FREE_BETS,
      BonusType.CASHBACK,
      BonusType.RELOAD,
      BonusType.VIP,
      BonusType.REFERRAL,
      BonusType.LOYALTY,
    ];

    bonusTypes.forEach((bonusType) => {
      it(`should create ${bonusType} bonus successfully`, async () => {
        bonusRepo.findOne.mockResolvedValue(null); // No existing code

        const dto = {
          name: `${bonusType} Test Bonus`,
          type: bonusType,
          wageringMultiplier: 35,
          validityDays: 30,
          status: BonusStatus.ACTIVE,
        };

        const result = await service.createBonus(TENANT_ID, dto as any);

        expect(result).toBeDefined();
        expect(result.type).toBe(bonusType);
        expect(result.tenantId).toBe(TENANT_ID);
        expect(bonusRepo.save).toHaveBeenCalled();
        expect(eventEmitter.emit).toHaveBeenCalledWith(
          'bonus.created',
          expect.objectContaining({ type: bonusType })
        );
      });
    });

    it('should handle FREE_SPINS bonus with game and count', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      const dto = {
        name: 'Free Spins Bonus',
        type: BonusType.FREE_SPINS,
        wageringMultiplier: 40,
        validityDays: 7,
        freeSpinsCount: 50,
        freeSpinsGame: 'starburst',
      };

      const result = await service.createBonus(TENANT_ID, dto as any);

      expect(result.freeSpinsCount).toBe(50);
      expect(result.freeSpinsGame).toBe('starburst');
    });

    it('should handle FREE_BETS bonus with bet amount', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      const dto = {
        name: 'Free Bet Bonus',
        type: BonusType.FREE_BETS,
        wageringMultiplier: 1,
        validityDays: 14,
        freeBetAmount: 10.00,
      };

      const result = await service.createBonus(TENANT_ID, dto as any);

      expect(result.freeBetAmount).toBe(10.00);
    });
  });

  /**
   * TEST SUITE 2: ELIGIBILITY
   * Test player eligibility criteria for claiming bonuses
   */
  describe('2. Eligibility Checks', () => {
    it('should reject claim if player has max active bonuses', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(5); // Max active reached
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      process.env.MAX_ACTIVE_BONUSES_PER_PLAYER = '5';

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject deposit bonus if deposit amount is below minimum', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        minDeposit: 50,
        percentage: 100,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 25, // Below minimum
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow claim if deposit meets minimum requirement', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        minDeposit: 50,
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result).toBeDefined();
      expect(playerBonusRepo.save).toHaveBeenCalled();
    });

    it('should reject welcome bonus if already claimed', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.WELCOME,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count
        .mockResolvedValueOnce(0) // Active bonuses count
        .mockResolvedValueOnce(1); // Previous claims of this specific bonus
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      // Mock to return 1 for the second call (checking previous claims)
      playerBonusRepo.count = jest.fn()
        .mockResolvedValueOnce(0)  // checkEligibility - active bonuses
        .mockResolvedValueOnce(1); // checkEligibility - previous claims

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow multiple claims for non-welcome bonus types', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 50,
        maxBonus: 200,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result).toBeDefined();
    });
  });

  /**
   * TEST SUITE 3: CLAIMING
   * Test the bonus claiming process
   */
  describe('3. Bonus Claiming', () => {
    it('should successfully claim an active bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result).toBeDefined();
      expect(result.tenantId).toBe(TENANT_ID);
      expect(result.playerId).toBe(PLAYER_ID);
      expect(result.bonusId).toBe(BONUS_ID);
      expect(result.status).toBe(PlayerBonusStatus.ACTIVE);
      expect(playerBonusRepo.save).toHaveBeenCalled();
    });

    it('should reject claiming inactive bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.INACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject claiming if bonus code is required but missing', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        requiresCode: true,
        bonusCode: 'SPECIAL100',
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          bonusCode: 'WRONG_CODE',
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow claiming with correct bonus code', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        requiresCode: true,
        bonusCode: 'SPECIAL100',
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        bonusCode: 'SPECIAL100',
        depositAmount: 100,
      });

      expect(result).toBeDefined();
    });

    it('should reject duplicate claim of same bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
      } as Bonus;

      const existingClaim: PlayerBonus = {
        id: 'existing-claim',
        tenantId: TENANT_ID,
        playerId: PLAYER_ID,
        bonusId: BONUS_ID,
        status: PlayerBonusStatus.ACTIVE,
      } as PlayerBonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(existingClaim);

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
        })
      ).rejects.toThrow(ConflictException);
    });

    it('should emit bonus.claimed event on successful claim', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 50,
        validityDays: 7,
        amount: 25,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'bonus.claimed',
        expect.objectContaining({
          playerId: PLAYER_ID,
          bonusId: BONUS_ID,
          tenantId: TENANT_ID,
        })
      );
    });

    it('should publish to Kafka on successful claim', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 50,
        validityDays: 7,
        amount: 25,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(kafkaService.publishBonusClaimed).toHaveBeenCalledWith(
        expect.objectContaining({
          playerId: PLAYER_ID,
          bonusId: BONUS_ID,
          tenantId: TENANT_ID,
        })
      );
    });
  });

  /**
   * TEST SUITE 4: WAGERING CALCULATION
   * CRITICAL: Verify 100% accuracy in wagering calculations
   */
  describe('4. Wagering Calculation (100% Accuracy)', () => {
    it('should calculate wagering correctly: Fixed amount bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 7,
        amount: 50, // Fixed $50
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      // bonusAmount = 50
      // wageringRequired = 50 * 40 = 2000
      expect(result.bonusAmount).toBe(50);
      expect(result.wageringRequired).toBe(2000);
      expect(result.bonusBalance).toBe(50);
    });

    it('should calculate wagering correctly: 100% match bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100, // 100% match
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      // bonusAmount = 100 * 100% = 100
      // wageringRequired = 100 * 35 = 3500
      expect(result.bonusAmount).toBe(100);
      expect(result.wageringRequired).toBe(3500);
    });

    it('should calculate wagering correctly: 50% match bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 30,
        validityDays: 30,
        percentage: 50, // 50% match
        maxBonus: 200,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 200,
      });

      // bonusAmount = 200 * 50% = 100
      // wageringRequired = 100 * 30 = 3000
      expect(result.bonusAmount).toBe(100);
      expect(result.wageringRequired).toBe(3000);
    });

    it('should calculate wagering correctly: Bonus capped by maxBonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100,
        maxBonus: 200, // Capped at $200
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 500, // Would be $500 bonus, but capped
      });

      // bonusAmount = min(500 * 100%, 200) = 200
      // wageringRequired = 200 * 35 = 7000
      expect(result.bonusAmount).toBe(200);
      expect(result.wageringRequired).toBe(7000);
    });

    it('should calculate wagering correctly: 200% match bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 14,
        percentage: 200, // 200% match
        maxBonus: 1000,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      // bonusAmount = 100 * 200% = 200
      // wageringRequired = 200 * 40 = 8000
      expect(result.bonusAmount).toBe(200);
      expect(result.wageringRequired).toBe(8000);
    });

    it('should calculate wagering correctly: Low wagering multiplier (1x)', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.FREE_BETS,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 1, // 1x wagering
        validityDays: 7,
        freeBetAmount: 10,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      // Since freeBetAmount is set, the bonus amount calculation should return 0
      // because there's no 'amount' or (percentage + depositAmount)
      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      // bonusAmount = 0 (no amount or percentage defined, freeBetAmount doesn't count)
      // wageringRequired = 0 * 1 = 0
      expect(result.wageringRequired).toBe(0);
    });

    it('should calculate wagering correctly: High wagering multiplier (60x)', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 60, // 60x wagering
        validityDays: 7,
        amount: 20,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      // bonusAmount = 20
      // wageringRequired = 20 * 60 = 1200
      expect(result.bonusAmount).toBe(20);
      expect(result.wageringRequired).toBe(1200);
    });

    it('should calculate wagering correctly: Decimal amounts', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 50,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 75.50,
      });

      // bonusAmount = 75.50 * 50% = 37.75
      // wageringRequired = 37.75 * 35 = 1321.25
      expect(result.bonusAmount).toBe(37.75);
      expect(result.wageringRequired).toBe(1321.25);
    });

    it('should calculate wagering correctly: Zero percentage should return 0', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        // No amount, no percentage - should calculate to 0
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result.bonusAmount).toBe(0);
      expect(result.wageringRequired).toBe(0);
    });
  });

  /**
   * TEST SUITE 5: EXPIRATION
   * Test bonus expiration logic
   */
  describe('5. Bonus Expiration', () => {
    it('should set correct expiration date based on validityDays', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 7,
        amount: 25,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const beforeClaim = new Date();
      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });
      const afterClaim = new Date();

      expect(result.expiresAt).toBeDefined();

      const expectedExpiry = dayjs(beforeClaim).add(7, 'day').toDate();
      const actualExpiry = new Date(result.expiresAt);

      // Allow 1 second tolerance for test execution time
      const timeDiff = Math.abs(actualExpiry.getTime() - expectedExpiry.getTime());
      expect(timeDiff).toBeLessThan(1000);
    });

    it('should reject claiming bonus before startDate', async () => {
      const futureDate = dayjs().add(1, 'day').toDate();

      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        startDate: futureDate,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject claiming bonus after endDate', async () => {
      const pastDate = dayjs().subtract(1, 'day').toDate();

      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        endDate: pastDate,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow claiming bonus within valid date range', async () => {
      const yesterday = dayjs().subtract(1, 'day').toDate();
      const tomorrow = dayjs().add(1, 'day').toDate();

      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        startDate: yesterday,
        endDate: tomorrow,
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result).toBeDefined();
    });

    it('should calculate different expiry dates for different validityDays', async () => {
      const testCases = [1, 7, 14, 30, 90];

      for (const validityDays of testCases) {
        jest.clearAllMocks();

        const bonus: Bonus = {
          id: `${BONUS_ID}-${validityDays}`,
          tenantId: TENANT_ID,
          type: BonusType.NO_DEPOSIT,
          status: BonusStatus.ACTIVE,
          wageringMultiplier: 40,
          validityDays,
          amount: 25,
        } as Bonus;

        bonusRepo.findOne.mockResolvedValue(bonus);
        playerBonusRepo.findOne.mockResolvedValue(null);
        playerBonusRepo.count.mockResolvedValue(0);
        abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

        const now = new Date();
        const result = await service.claimBonus(TENANT_ID, {
          bonusId: bonus.id,
          playerId: PLAYER_ID,
        });

        const expectedExpiry = dayjs(now).add(validityDays, 'day').toDate();
        const actualExpiry = new Date(result.expiresAt);

        const timeDiff = Math.abs(actualExpiry.getTime() - expectedExpiry.getTime());
        expect(timeDiff).toBeLessThan(1000); // 1 second tolerance
      }
    });
  });

  /**
   * TEST SUITE 6: ABUSE DETECTION
   * Test integration with abuse prevention service
   */
  describe('6. Abuse Detection Integration', () => {
    it('should reject claim if abuse prevention flags player', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      abusePreventionService.canClaimBonus.mockResolvedValue({
        isValid: false,
        reason: 'Maximum active bonuses reached',
      });

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow claim if abuse prevention approves', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 100,
      });

      expect(result).toBeDefined();
      expect(abusePreventionService.canClaimBonus).toHaveBeenCalledWith(PLAYER_ID, TENANT_ID);
    });

    it('should check abuse prevention before creating player bonus', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({
        isValid: false,
        reason: 'Suspicious activity detected',
      });

      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);

      expect(playerBonusRepo.save).not.toHaveBeenCalled();
    });
  });

  /**
   * TEST SUITE 7: BONUS CODE VALIDATION
   * Test bonus code creation and validation
   */
  describe('7. Bonus Code Validation', () => {
    it('should create bonus with unique code', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      const dto = {
        name: 'Special Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 35,
        validityDays: 30,
        bonusCode: 'SPECIAL2024',
      };

      const result = await service.createBonus(TENANT_ID, dto as any);

      expect(result.bonusCode).toBe('SPECIAL2024');
      expect(bonusRepo.findOne).toHaveBeenCalledWith({
        where: { tenantId: TENANT_ID, bonusCode: 'SPECIAL2024' },
      });
    });

    it('should reject duplicate bonus code within tenant', async () => {
      const existingBonus: Bonus = {
        id: 'existing-id',
        tenantId: TENANT_ID,
        bonusCode: 'DUPLICATE',
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(existingBonus);

      const dto = {
        name: 'New Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 35,
        validityDays: 30,
        bonusCode: 'DUPLICATE',
      };

      await expect(service.createBonus(TENANT_ID, dto as any)).rejects.toThrow(ConflictException);
    });

    it('should validate bonus code case-sensitivity', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        requiresCode: true,
        bonusCode: 'CaseSensitive',
        percentage: 100,
        maxBonus: 500,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      // Wrong case should fail
      await expect(
        service.claimBonus(TENANT_ID, {
          bonusId: BONUS_ID,
          playerId: PLAYER_ID,
          bonusCode: 'casesensitive',
          depositAmount: 100,
        })
      ).rejects.toThrow(BadRequestException);
    });

    it('should update bonus code if unique', async () => {
      const existingBonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        bonusCode: 'OLD_CODE',
      } as Bonus;

      bonusRepo.findOne
        .mockResolvedValueOnce(existingBonus) // First call for findOne in updateBonus
        .mockResolvedValueOnce(null); // Second call to check new code uniqueness

      const result = await service.updateBonus(TENANT_ID, BONUS_ID, {
        bonusCode: 'NEW_CODE',
      });

      expect(bonusRepo.save).toHaveBeenCalled();
    });
  });

  /**
   * TEST SUITE 8: MULTI-BONUS SCENARIOS
   * Test handling multiple bonuses per player
   */
  describe('8. Multi-Bonus Scenarios', () => {
    it('should retrieve all active player bonuses', async () => {
      const mockQb = createMockQueryBuilder();
      const playerBonuses: PlayerBonus[] = [
        {
          id: 'pb1',
          tenantId: TENANT_ID,
          playerId: PLAYER_ID,
          status: PlayerBonusStatus.ACTIVE,
        } as PlayerBonus,
        {
          id: 'pb2',
          tenantId: TENANT_ID,
          playerId: PLAYER_ID,
          status: PlayerBonusStatus.WAGERING,
        } as PlayerBonus,
      ];

      mockQb.getMany.mockResolvedValue(playerBonuses);
      playerBonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);

      const result = await service.getPlayerBonuses(TENANT_ID, PLAYER_ID, { activeOnly: true });

      expect(result).toHaveLength(2);
      expect(mockQb.andWhere).toHaveBeenCalledWith(
        'pb.status IN (:...activeStatuses)',
        { activeStatuses: [PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING] }
      );
    });

    it('should forfeit active bonus', async () => {
      const playerBonus: PlayerBonus = {
        id: 'pb-1',
        tenantId: TENANT_ID,
        playerId: PLAYER_ID,
        bonusId: BONUS_ID,
        status: PlayerBonusStatus.ACTIVE,
        bonusBalance: 100,
      } as PlayerBonus;

      playerBonusRepo.findOne.mockResolvedValue(playerBonus);

      const result = await service.forfeitBonus(TENANT_ID, 'pb-1', PLAYER_ID);

      expect(result.status).toBe(PlayerBonusStatus.FORFEITED);
      expect(result.bonusBalance).toBe(0);
      expect(playerBonusRepo.save).toHaveBeenCalled();
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'bonus.forfeited',
        expect.objectContaining({ playerBonusId: 'pb-1' })
      );
    });

    it('should not forfeit completed bonus', async () => {
      const playerBonus: PlayerBonus = {
        id: 'pb-1',
        tenantId: TENANT_ID,
        playerId: PLAYER_ID,
        status: PlayerBonusStatus.COMPLETED,
      } as PlayerBonus;

      playerBonusRepo.findOne.mockResolvedValue(playerBonus);

      await expect(
        service.forfeitBonus(TENANT_ID, 'pb-1', PLAYER_ID)
      ).rejects.toThrow(BadRequestException);
    });

    it('should get available bonuses excluding already claimed ones', async () => {
      const mockQb = createMockQueryBuilder();
      const activeBonuses: Bonus[] = [
        { id: 'b1', type: BonusType.DEPOSIT } as Bonus,
        { id: 'b2', type: BonusType.RELOAD } as Bonus,
        { id: 'b3', type: BonusType.WELCOME } as Bonus,
      ];

      const existingClaims: PlayerBonus[] = [
        { bonusId: 'b1', status: PlayerBonusStatus.ACTIVE } as PlayerBonus,
      ];

      mockQb.getMany.mockResolvedValue(activeBonuses);
      bonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);
      playerBonusRepo.find.mockResolvedValue(existingClaims);

      const result = await service.getAvailableBonuses(TENANT_ID, PLAYER_ID);

      // b1 should be excluded (already claimed)
      // b2 should be included (RELOAD can be claimed multiple times if not currently active)
      // b3 should be included (WELCOME, but checking if ever claimed)
      expect(result.some(b => b.id === 'b1')).toBe(false);
    });
  });

  /**
   * TEST SUITE 9: DATE RANGE VALIDATION
   * Test bonus availability based on date ranges
   */
  describe('9. Date Range Validation', () => {
    it('should include bonuses with no start/end date in findAll with activeOnly', async () => {
      const mockQb = createMockQueryBuilder();
      bonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);

      await service.findAll(TENANT_ID, { activeOnly: true });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(bonus.startDate IS NULL OR bonus.startDate <= :now)',
        expect.any(Object)
      );
      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(bonus.endDate IS NULL OR bonus.endDate >= :now)',
        expect.any(Object)
      );
    });

    it('should filter bonuses by status in findAll', async () => {
      const mockQb = createMockQueryBuilder();
      bonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);

      await service.findAll(TENANT_ID, { status: BonusStatus.ACTIVE });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        'bonus.status = :status',
        { status: BonusStatus.ACTIVE }
      );
    });

    it('should filter bonuses by type in findAll', async () => {
      const mockQb = createMockQueryBuilder();
      bonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);

      await service.findAll(TENANT_ID, { type: BonusType.WELCOME });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        'bonus.type = :type',
        { type: BonusType.WELCOME }
      );
    });

    it('should search bonuses by name or code', async () => {
      const mockQb = createMockQueryBuilder();
      bonusRepo.createQueryBuilder = jest.fn(() => mockQb as any);

      await service.findAll(TENANT_ID, { search: 'WELCOME' });

      expect(mockQb.andWhere).toHaveBeenCalledWith(
        '(bonus.name ILIKE :search OR bonus.bonusCode ILIKE :search)',
        { search: '%WELCOME%' }
      );
    });
  });

  /**
   * TEST SUITE 10: FREE SPINS AND FREE BETS
   * Test special bonus types
   */
  describe('10. Free Spins and Free Bets', () => {
    it('should create player bonus with free spins count', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.FREE_SPINS,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 7,
        freeSpinsCount: 100,
        freeSpinsGame: 'mega-moolah',
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(result.freeSpinsRemaining).toBe(100);
    });

    it('should handle free bet bonus type', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.FREE_BETS,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 1,
        validityDays: 7,
        freeBetAmount: 25.00,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(result).toBeDefined();
      expect(result.status).toBe(PlayerBonusStatus.ACTIVE);
    });
  });

  /**
   * TEST SUITE 11: BONUS DELETION
   * Test bonus deletion and soft delete
   */
  describe('11. Bonus Deletion', () => {
    it('should soft delete bonus by setting status to INACTIVE', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        status: BonusStatus.ACTIVE,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.count.mockResolvedValue(0);

      await service.deleteBonus(TENANT_ID, BONUS_ID);

      expect(bonusRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          status: BonusStatus.INACTIVE,
        })
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'bonus.deleted',
        { bonusId: BONUS_ID, tenantId: TENANT_ID }
      );
    });

    it('should prevent deletion of bonus with active player bonuses', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        status: BonusStatus.ACTIVE,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.count.mockResolvedValue(3); // 3 active player bonuses

      await expect(
        service.deleteBonus(TENANT_ID, BONUS_ID)
      ).rejects.toThrow(BadRequestException);

      expect(bonusRepo.save).not.toHaveBeenCalled();
    });

    it('should check for active and wagering player bonuses on delete', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        status: BonusStatus.ACTIVE,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.count.mockResolvedValue(0);

      await service.deleteBonus(TENANT_ID, BONUS_ID);

      expect(playerBonusRepo.count).toHaveBeenCalledWith({
        where: {
          bonusId: BONUS_ID,
          tenantId: TENANT_ID,
          status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
        },
      });
    });
  });

  /**
   * TEST SUITE 12: EDGE CASES AND ERROR HANDLING
   * Test edge cases and error scenarios
   */
  describe('12. Edge Cases and Error Handling', () => {
    it('should throw NotFoundException when bonus does not exist', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findOne(TENANT_ID, 'non-existent-id')
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when tenantId is missing', async () => {
      await expect(
        service.createBonus('', {} as any)
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.findAll('')
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.claimBonus('', {} as any)
      ).rejects.toThrow(BadRequestException);
    });

    it('should handle bonus with zero amount correctly', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 7,
        amount: 0,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(result.bonusAmount).toBe(0);
      expect(result.wageringRequired).toBe(0);
    });

    it('should handle very large deposit amounts with max cap', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 35,
        validityDays: 30,
        percentage: 100,
        maxBonus: 1000,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);
      abusePreventionService.canClaimBonus.mockResolvedValue({ isValid: true });

      const result = await service.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
        depositAmount: 999999, // Very large amount
      });

      expect(result.bonusAmount).toBe(1000); // Capped at maxBonus
      expect(result.wageringRequired).toBe(35000);
    });

    it('should emit bonus.updated event on update', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        name: 'Old Name',
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await service.updateBonus(TENANT_ID, BONUS_ID, { name: 'New Name' });

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'bonus.updated',
        expect.objectContaining({
          bonusId: BONUS_ID,
          tenantId: TENANT_ID,
          changes: ['name'],
        })
      );
    });

    it('should prevent tenantId modification during update', async () => {
      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        name: 'Test Bonus',
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);

      await service.updateBonus(TENANT_ID, BONUS_ID, {
        tenantId: 'different-tenant',
        name: 'Updated Name',
      } as any);

      expect(bonusRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_ID, // Should remain original tenant
        })
      );
    });

    it('should throw NotFoundException when forfeiting non-existent player bonus', async () => {
      playerBonusRepo.findOne.mockResolvedValue(null);

      await expect(
        service.forfeitBonus(TENANT_ID, 'non-existent', PLAYER_ID)
      ).rejects.toThrow(NotFoundException);
    });

    it('should find autoclaim bonuses for tenant', async () => {
      const bonuses: Bonus[] = [
        {
          id: 'b1',
          tenantId: TENANT_ID,
          type: BonusType.WELCOME,
          status: BonusStatus.ACTIVE,
          isAutoClaim: true,
        } as Bonus,
      ];

      bonusRepo.find.mockResolvedValue(bonuses);

      const result = await service.findAutoclaimBonuses(TENANT_ID, BonusType.WELCOME);

      expect(result).toHaveLength(1);
      expect(bonusRepo.find).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_ID,
          type: BonusType.WELCOME,
          status: BonusStatus.ACTIVE,
          isAutoClaim: true,
        },
      });
    });

    it('should handle missing optional services gracefully', async () => {
      // Create service without optional dependencies
      const moduleWithoutOptionals: TestingModule = await Test.createTestingModule({
        providers: [
          BonusService,
          {
            provide: getRepositoryToken(Bonus),
            useValue: bonusRepo,
          },
          {
            provide: getRepositoryToken(PlayerBonus),
            useValue: playerBonusRepo,
          },
          {
            provide: getRepositoryToken(DepositWagering),
            useValue: depositWageringRepo,
          },
          {
            provide: EventEmitter2,
            useValue: eventEmitter,
          },
        ],
      }).compile();

      const serviceWithoutOptionals = moduleWithoutOptionals.get<BonusService>(BonusService);

      const bonus: Bonus = {
        id: BONUS_ID,
        tenantId: TENANT_ID,
        type: BonusType.NO_DEPOSIT,
        status: BonusStatus.ACTIVE,
        wageringMultiplier: 40,
        validityDays: 7,
        amount: 25,
      } as Bonus;

      bonusRepo.findOne.mockResolvedValue(bonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);

      // Should not throw even without KafkaService and AbusePreventionService
      const result = await serviceWithoutOptionals.claimBonus(TENANT_ID, {
        bonusId: BONUS_ID,
        playerId: PLAYER_ID,
      });

      expect(result).toBeDefined();
    });
  });

  /**
   * TEST SUITE 13: CONSUME BONUS
   * Test bonus consumption during gameplay
   */
  describe('consumeBonus', () => {
    const consumeDto = {
      playerId: PLAYER_ID,
      tenantId: TENANT_ID,
      amount: 100,
      gameCode: 'SLOT001',
      gameType: 'SLOT',
      betId: 'bet-123',
      currency: 'BDT',
    };

    it('should consume full amount from bonus when bonus balance is sufficient', async () => {
      const playerBonus = {
        id: 'pb-1',
        playerId: PLAYER_ID,
        tenantId: TENANT_ID,
        bonusBalance: 200,
        status: PlayerBonusStatus.ACTIVE,
        wageringRequired: 1000,
        wageringCompleted: 0,
        bonus: { gameContributions: { slots: 100 } },
        createdAt: new Date(),
      } as unknown as PlayerBonus;

      playerBonusRepo.find.mockResolvedValue([playerBonus]);
      playerBonusRepo.createQueryBuilder.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
      } as any);
      playerBonusRepo.findOne.mockResolvedValue({ ...playerBonus, bonusBalance: 100 } as unknown as PlayerBonus);

      const result = await service.consumeBonus(consumeDto);

      expect(result.bonusDeducted).toBe(100);
      expect(result.realMoneyNeeded).toBe(0);
      expect(result.bonusBalanceAfter).toBe(100);
      expect(result.playerBonusId).toBe('pb-1');
    });

    it('should split between bonus and real money when bonus insufficient', async () => {
      const playerBonus = {
        id: 'pb-1',
        playerId: PLAYER_ID,
        tenantId: TENANT_ID,
        bonusBalance: 30,
        status: PlayerBonusStatus.ACTIVE,
        bonus: { gameContributions: { slots: 100 } },
        createdAt: new Date(),
      } as unknown as PlayerBonus;

      playerBonusRepo.find.mockResolvedValue([playerBonus]);
      playerBonusRepo.createQueryBuilder.mockReturnValue({
        update: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        execute: jest.fn().mockResolvedValue({ affected: 1 }),
      } as any);
      playerBonusRepo.findOne.mockResolvedValue({ ...playerBonus, bonusBalance: 0 } as unknown as PlayerBonus);

      const result = await service.consumeBonus(consumeDto);

      expect(result.bonusDeducted).toBe(30);
      expect(result.realMoneyNeeded).toBe(70);
      expect(result.bonusBalanceAfter).toBe(0);
    });

    it('should return full amount as realMoneyNeeded when no active bonus', async () => {
      playerBonusRepo.find.mockResolvedValue([]);

      const result = await service.consumeBonus(consumeDto);

      expect(result.bonusDeducted).toBe(0);
      expect(result.realMoneyNeeded).toBe(100);
      expect(result.bonusBalanceAfter).toBe(0);
      expect(result.playerBonusId).toBeUndefined();
    });
  });

  /**
   * TEST SUITE 14: CHECK WITHDRAWAL ELIGIBILITY
   * Test withdrawal eligibility based on wagering requirements
   */
  describe('checkWithdrawalEligibility', () => {
    it('should block withdrawal when active bonus has incomplete wagering', async () => {
      const playerBonus = {
        id: 'pb-1',
        playerId: PLAYER_ID,
        tenantId: TENANT_ID,
        wageringRequired: 1000,
        wageringCompleted: 500,
        status: PlayerBonusStatus.WAGERING,
      } as unknown as PlayerBonus;

      playerBonusRepo.find.mockResolvedValue([playerBonus]);
      depositWageringRepo.find.mockResolvedValue([]);

      const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

      expect(result.canWithdraw).toBe(false);
      expect(result.reason).toContain('wagering');
      expect(result.activeBonus).toBeDefined();
      expect(result.activeBonus?.wageringRemaining).toBe(500);
    });

    it('should allow withdrawal when wagering is complete', async () => {
      const playerBonus = {
        id: 'pb-1',
        playerId: PLAYER_ID,
        tenantId: TENANT_ID,
        wageringRequired: 1000,
        wageringCompleted: 1000,
        status: PlayerBonusStatus.COMPLETED,
      } as unknown as PlayerBonus;

      playerBonusRepo.find.mockResolvedValue([playerBonus]);
      depositWageringRepo.find.mockResolvedValue([]);

      const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

      expect(result.canWithdraw).toBe(true);
    });

    it('should block withdrawal when deposit wagering is incomplete', async () => {
      const pendingDeposit = {
        id: 'dw-1',
        playerId: PLAYER_ID,
        tenantId: TENANT_ID,
        depositId: 'dep-1',
        depositAmount: 1000,
        wageringRequired: 1000,
        wageringCompleted: 300,
        status: DepositWageringStatus.PENDING,
      } as unknown as DepositWagering;

      playerBonusRepo.find.mockResolvedValue([]);
      depositWageringRepo.find.mockResolvedValue([pendingDeposit]);

      const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

      expect(result.canWithdraw).toBe(false);
      expect(result.reason).toContain('deposit');
      expect(result.depositWagering).toBeDefined();
      expect(result.depositWagering?.remaining).toBe(700);
    });

    it('should allow withdrawal when all wagering is complete', async () => {
      playerBonusRepo.find.mockResolvedValue([]);
      depositWageringRepo.find.mockResolvedValue([]);

      const result = await service.checkWithdrawalEligibility(TENANT_ID, PLAYER_ID);

      expect(result.canWithdraw).toBe(true);
    });

    it('should throw BadRequestException when tenantId is missing', async () => {
      await expect(
        service.checkWithdrawalEligibility('', PLAYER_ID)
      ).rejects.toThrow(BadRequestException);
    });
  });
});
