import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BonusService } from './bonus.service';
import { Bonus, BonusStatus, BonusType } from './entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { DepositWagering } from './entities/deposit-wagering.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';

/**
 * Multi-Tenant Isolation Tests for BonusService
 *
 * These tests validate:
 * 1. Cross-tenant access prevention for bonuses
 * 2. Tenant ID requirement enforcement
 * 3. Player bonus tenant isolation
 * 4. Bonus code uniqueness per tenant
 */
describe('BonusService - Tenant Isolation', () => {
  let service: BonusService;
  let bonusRepo: jest.Mocked<Repository<Bonus>>;
  let playerBonusRepo: jest.Mocked<Repository<PlayerBonus>>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let kafkaService: jest.Mocked<KafkaService>;

  // Test tenant IDs
  const TENANT_A = 'tenant-a-uuid';
  const TENANT_B = 'tenant-b-uuid';
  const PLAYER_A = 'player-a-uuid';
  const PLAYER_B = 'player-b-uuid';

  // Mock bonuses for different tenants
  const mockBonusTenantA: Bonus = {
    id: 'bonus-a-1',
    tenantId: TENANT_A,
    name: 'Welcome Bonus Tenant A',
    type: BonusType.WELCOME,
    status: BonusStatus.ACTIVE,
    wageringMultiplier: 35,
    validityDays: 30,
    percentage: 100,
    maxBonus: 500,
    isAutoClaim: false,
    requiresCode: false,
    bonusCode: 'WELCOME-A',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Bonus;

  const mockBonusTenantB: Bonus = {
    id: 'bonus-b-1',
    tenantId: TENANT_B,
    name: 'Welcome Bonus Tenant B',
    type: BonusType.WELCOME,
    status: BonusStatus.ACTIVE,
    wageringMultiplier: 30,
    validityDays: 14,
    percentage: 150,
    maxBonus: 1000,
    isAutoClaim: false,
    requiresCode: false,
    bonusCode: 'WELCOME-B',
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Bonus;

  const mockPlayerBonusTenantA: PlayerBonus = {
    id: 'pb-a-1',
    tenantId: TENANT_A,
    playerId: PLAYER_A,
    bonusId: mockBonusTenantA.id,
    bonus: mockBonusTenantA,
    status: PlayerBonusStatus.ACTIVE,
    bonusAmount: 100,
    wageringRequired: 3500,
    wageringCompleted: 0,
    bonusBalance: 100,
    withdrawableAmount: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as PlayerBonus;

  const createMockQueryBuilder = () => ({
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
    getOne: jest.fn(),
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
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: entity.id || 'new-id' })),
            findOne: jest.fn(),
            find: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
          },
        },
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: {
            create: jest.fn((entity) => entity),
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: entity.id || 'new-pb-id' })),
            findOne: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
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
          provide: getRepositoryToken(DepositWagering),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn(),
            create: jest.fn((entity) => entity),
            save: jest.fn((entity) => Promise.resolve({ ...entity, id: 'deposit-wager-id' })),
            createQueryBuilder: jest.fn(() => createMockQueryBuilder()),
          },
        },
      ],
    }).compile();

    service = module.get<BonusService>(BonusService);
    bonusRepo = module.get(getRepositoryToken(Bonus));
    playerBonusRepo = module.get(getRepositoryToken(PlayerBonus));
    eventEmitter = module.get(EventEmitter2);
    kafkaService = module.get(KafkaService);

    jest.clearAllMocks();
  });

  describe('Tenant ID Requirement', () => {
    it('should reject createBonus without tenantId', async () => {
      const dto = {
        name: 'Test Bonus',
        type: BonusType.WELCOME,
        wageringMultiplier: 35,
        validityDays: 30,
      };

      await expect(service.createBonus('', dto as any)).rejects.toThrow(BadRequestException);
      await expect(service.createBonus(null as any, dto as any)).rejects.toThrow(BadRequestException);
      await expect(service.createBonus(undefined as any, dto as any)).rejects.toThrow(BadRequestException);
    });

    it('should reject findAll without tenantId', async () => {
      await expect(service.findAll('')).rejects.toThrow(BadRequestException);
      await expect(service.findAll(null as any)).rejects.toThrow(BadRequestException);
    });

    it('should reject findOne without tenantId', async () => {
      await expect(service.findOne('', 'bonus-id')).rejects.toThrow(BadRequestException);
    });

    it('should reject updateBonus without tenantId', async () => {
      await expect(service.updateBonus('', 'bonus-id', {})).rejects.toThrow(BadRequestException);
    });

    it('should reject claimBonus without tenantId', async () => {
      await expect(service.claimBonus('', { bonusId: 'b', playerId: 'p' }))
        .rejects.toThrow(BadRequestException);
    });

    it('should reject getPlayerBonuses without tenantId', async () => {
      await expect(service.getPlayerBonuses('', PLAYER_A)).rejects.toThrow(BadRequestException);
    });

    it('should reject deleteBonus without tenantId', async () => {
      await expect(service.deleteBonus('', 'bonus-id')).rejects.toThrow(BadRequestException);
    });
  });

  describe('Cross-Tenant Access Prevention - Bonuses', () => {
    it('should not return bonus from different tenant in findOne', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(TENANT_B, mockBonusTenantA.id))
        .rejects.toThrow(NotFoundException);

      expect(bonusRepo.findOne).toHaveBeenCalledWith({
        where: { id: mockBonusTenantA.id, tenantId: TENANT_B },
      });
    });

    it('should only return bonuses from requested tenant in findAll', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([mockBonusTenantA]);
      bonusRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await service.findAll(TENANT_A);

      expect(mockQb.where).toHaveBeenCalledWith('bonus.tenantId = :tenantId', { tenantId: TENANT_A });
    });

    it('should prevent update of bonus from different tenant', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      await expect(service.updateBonus(TENANT_B, mockBonusTenantA.id, {
        name: 'Hacked Bonus',
      })).rejects.toThrow(NotFoundException);

      expect(bonusRepo.save).not.toHaveBeenCalled();
    });

    it('should prevent deletion of bonus from different tenant', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      await expect(service.deleteBonus(TENANT_B, mockBonusTenantA.id))
        .rejects.toThrow(NotFoundException);

      expect(bonusRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('Cross-Tenant Access Prevention - Player Bonuses', () => {
    it('should not allow claiming bonus from different tenant', async () => {
      bonusRepo.findOne.mockResolvedValue(null); // Bonus not found in Tenant B

      await expect(service.claimBonus(TENANT_B, {
        bonusId: mockBonusTenantA.id,
        playerId: PLAYER_B,
      })).rejects.toThrow(NotFoundException);

      expect(playerBonusRepo.save).not.toHaveBeenCalled();
    });

    it('should only return player bonuses from requested tenant', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([mockPlayerBonusTenantA]);
      playerBonusRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await service.getPlayerBonuses(TENANT_A, PLAYER_A);

      expect(mockQb.where).toHaveBeenCalledWith('pb.tenantId = :tenantId', { tenantId: TENANT_A });
    });

    it('should not return player bonuses when querying wrong tenant', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([]);
      playerBonusRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.getPlayerBonuses(TENANT_B, PLAYER_A);

      expect(result).toEqual([]);
      expect(mockQb.where).toHaveBeenCalledWith('pb.tenantId = :tenantId', { tenantId: TENANT_B });
    });

    it('should prevent forfeiting bonus from different tenant', async () => {
      playerBonusRepo.findOne.mockResolvedValue(null);

      await expect(service.forfeitBonus(TENANT_B, mockPlayerBonusTenantA.id, PLAYER_A))
        .rejects.toThrow(NotFoundException);

      expect(playerBonusRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('Bonus Code Uniqueness per Tenant', () => {
    it('should allow same bonus code in different tenants', async () => {
      // Code exists in Tenant A
      bonusRepo.findOne.mockImplementation(async ({ where }: any) => {
        if (where.tenantId === TENANT_A && where.bonusCode === 'SHARED-CODE') {
          return mockBonusTenantA;
        }
        return null;
      });

      const dto = {
        name: 'Tenant B Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 30,
        validityDays: 14,
        bonusCode: 'SHARED-CODE',
      };

      // Should succeed in Tenant B
      await service.createBonus(TENANT_B, dto as any);

      expect(bonusRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_B,
          bonusCode: 'SHARED-CODE',
        })
      );
    });

    it('should reject duplicate bonus code within same tenant', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);

      const dto = {
        name: 'Duplicate Code Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 30,
        validityDays: 14,
        bonusCode: mockBonusTenantA.bonusCode,
      };

      await expect(service.createBonus(TENANT_A, dto as any))
        .rejects.toThrow(ConflictException);

      expect(bonusRepo.save).not.toHaveBeenCalled();
    });

    it('should validate code uniqueness in update within same tenant', async () => {
      const existingBonus = { ...mockBonusTenantA, id: 'different-id' };

      bonusRepo.findOne.mockImplementation(async ({ where }: any) => {
        // FindOne for tenant validation
        if (where.id === mockBonusTenantA.id && where.tenantId === TENANT_A) {
          return mockBonusTenantA;
        }
        // Check for existing code
        if (where.tenantId === TENANT_A && where.bonusCode === 'EXISTING-CODE') {
          return existingBonus;
        }
        return null;
      });

      await expect(service.updateBonus(TENANT_A, mockBonusTenantA.id, {
        bonusCode: 'EXISTING-CODE',
      })).rejects.toThrow(ConflictException);
    });
  });

  describe('Tenant Data Isolation in Create', () => {
    it('should create bonus with correct tenantId', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      const dto = {
        name: 'New Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 25,
        validityDays: 7,
      };

      await service.createBonus(TENANT_A, dto as any);

      expect(bonusRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
        })
      );

      expect(bonusRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
        })
      );
    });

    it('should emit event with tenantId', async () => {
      bonusRepo.findOne.mockResolvedValue(null);

      const dto = {
        name: 'Event Bonus',
        type: BonusType.DEPOSIT,
        wageringMultiplier: 25,
        validityDays: 7,
      };

      await service.createBonus(TENANT_A, dto as any);

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'bonus.created',
        expect.objectContaining({
          tenantId: TENANT_A,
        })
      );
    });
  });

  describe('Player Bonus Claim Tenant Isolation', () => {
    it('should create player bonus with tenantId', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);
      playerBonusRepo.findOne.mockResolvedValue(null); // No existing claim
      playerBonusRepo.count.mockResolvedValue(0); // No active bonuses

      await service.claimBonus(TENANT_A, {
        bonusId: mockBonusTenantA.id,
        playerId: PLAYER_A,
        depositAmount: 100,
      });

      expect(playerBonusRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
          playerId: PLAYER_A,
        })
      );
    });

    it('should check for existing claims within tenant only', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);
      playerBonusRepo.findOne.mockResolvedValue(mockPlayerBonusTenantA); // Already claimed

      await expect(service.claimBonus(TENANT_A, {
        bonusId: mockBonusTenantA.id,
        playerId: PLAYER_A,
      })).rejects.toThrow(ConflictException);

      expect(playerBonusRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TENANT_A,
            playerId: PLAYER_A,
            bonusId: mockBonusTenantA.id,
          }),
        })
      );
    });

    it('should publish Kafka event with tenantId', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0);

      await service.claimBonus(TENANT_A, {
        bonusId: mockBonusTenantA.id,
        playerId: PLAYER_A,
        depositAmount: 100,
      });

      expect(kafkaService.publishBonusClaimed).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
        })
      );
    });
  });

  describe('Update Tenant Modification Prevention', () => {
    it('should strip tenantId from update data', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);

      await service.updateBonus(TENANT_A, mockBonusTenantA.id, {
        name: 'Updated Name',
        tenantId: TENANT_B, // Attempt to change tenant
      } as any);

      // Should not include tenantId in the saved object (it's deleted from updates)
      expect(bonusRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A, // Original tenant preserved
        })
      );
    });
  });

  describe('Delete Bonus Tenant Validation', () => {
    it('should check active player bonuses within same tenant', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);
      playerBonusRepo.count.mockResolvedValue(0);

      await service.deleteBonus(TENANT_A, mockBonusTenantA.id);

      expect(playerBonusRepo.count).toHaveBeenCalledWith({
        where: expect.objectContaining({
          bonusId: mockBonusTenantA.id,
          tenantId: TENANT_A,
        }),
      });
    });

    it('should prevent deletion when active player bonuses exist', async () => {
      bonusRepo.findOne.mockResolvedValue(mockBonusTenantA);
      playerBonusRepo.count.mockResolvedValue(5);

      await expect(service.deleteBonus(TENANT_A, mockBonusTenantA.id))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('Auto-claim Bonuses Tenant Filtering', () => {
    it('should only return auto-claim bonuses for specified tenant', async () => {
      bonusRepo.find.mockResolvedValue([{ ...mockBonusTenantA, isAutoClaim: true }]);

      await service.findAutoclaimBonuses(TENANT_A, BonusType.WELCOME);

      expect(bonusRepo.find).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_A,
          type: BonusType.WELCOME,
          status: BonusStatus.ACTIVE,
          isAutoClaim: true,
        },
      });
    });
  });

  describe('Eligibility Check Tenant Isolation', () => {
    it('should validate eligibility within tenant context', async () => {
      // This test verifies that when claiming a bonus:
      // 1. The bonus lookup includes tenantId
      // 2. The player bonus lookup includes tenantId
      // Both are already tested above, so this confirms the full flow

      const activeBonus = {
        ...mockBonusTenantA,
        status: BonusStatus.ACTIVE, // Ensure it's active
      };

      bonusRepo.findOne.mockResolvedValue(activeBonus);
      playerBonusRepo.findOne.mockResolvedValue(null);
      playerBonusRepo.count.mockResolvedValue(0); // No active bonuses

      await service.claimBonus(TENANT_A, {
        bonusId: mockBonusTenantA.id,
        playerId: PLAYER_A,
        depositAmount: 100,
      });

      // Verify bonus lookup used tenantId
      expect(bonusRepo.findOne).toHaveBeenCalledWith({
        where: { id: mockBonusTenantA.id, tenantId: TENANT_A },
      });

      // Verify player bonus was created with tenantId
      expect(playerBonusRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
        })
      );
    });
  });
});
