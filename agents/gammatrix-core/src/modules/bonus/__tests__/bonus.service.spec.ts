import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { BonusService } from '../services/bonus.service';
import { WageringService } from '../services/wagering.service';
import { NotificationService } from '../services/notification.service';
import { BonusTemplate, BonusStatus, BonusType, TriggerType } from '../entities/bonus-template.entity';
import { PlayerBonus, PlayerBonusStatus } from '../entities/player-bonus.entity';

describe('BonusService', () => {
  let service: BonusService;
  let bonusTemplateRepo: Repository<BonusTemplate>;
  let playerBonusRepo: Repository<PlayerBonus>;

  const mockBonusTemplate: Partial<BonusTemplate> = {
    id: 'template-1',
    tenantId: 'default',
    name: 'Welcome Bonus 100%',
    bonusType: BonusType.WELCOME,
    triggerType: TriggerType.CODE,
    status: BonusStatus.ACTIVE,
    valueConfig: {
      type: 'percentage',
      percentage: 100,
      maxAmount: 500,
      currency: 'USD',
    },
    wageringConfig: {
      multiplier: 35,
      wagerOnBonus: true,
      wagerOnDeposit: false,
      validityDays: 30,
    },
    totalBudget: 50000,
    usedBudget: 0,
    maxClaims: 1000,
    totalClaims: 0,
    eligibilityCriteria: {
      maxUsagePerPlayer: 1,
    },
  };

  const mockPlayerBonus: Partial<PlayerBonus> = {
    id: 'bonus-1',
    playerId: 'player-1',
    bonusTemplateId: 'template-1',
    status: PlayerBonusStatus.ACTIVE,
    bonusAmount: 100,
    currency: 'USD',
    wageringRequirement: 3500,
    wageredAmount: 0,
    remainingWagering: 3500,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BonusService,
        {
          provide: getRepositoryToken(BonusTemplate),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
            count: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
            count: jest.fn(),
          },
        },
        {
          provide: WageringService,
          useValue: {
            trackWagering: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            sendBonusAwardedNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<BonusService>(BonusService);
    bonusTemplateRepo = module.get<Repository<BonusTemplate>>(getRepositoryToken(BonusTemplate));
    playerBonusRepo = module.get<Repository<PlayerBonus>>(getRepositoryToken(PlayerBonus));
  });

  describe('createBonusTemplate', () => {
    it('should create a bonus template', async () => {
      jest.spyOn(bonusTemplateRepo, 'create').mockReturnValue(mockBonusTemplate as BonusTemplate);
      jest.spyOn(bonusTemplateRepo, 'save').mockResolvedValue(mockBonusTemplate as BonusTemplate);

      const result = await service.createBonusTemplate(mockBonusTemplate);

      expect(result).toEqual(mockBonusTemplate);
      expect(bonusTemplateRepo.create).toHaveBeenCalledWith(mockBonusTemplate);
      expect(bonusTemplateRepo.save).toHaveBeenCalled();
    });
  });

  describe('getBonusTemplate', () => {
    it('should return a bonus template by id', async () => {
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(mockBonusTemplate as BonusTemplate);

      const result = await service.getBonusTemplate('template-1');

      expect(result).toEqual(mockBonusTemplate);
      expect(bonusTemplateRepo.findOne).toHaveBeenCalledWith({ where: { id: 'template-1' } });
    });

    it('should throw NotFoundException if template not found', async () => {
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(null);

      await expect(service.getBonusTemplate('invalid-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('awardBonus', () => {
    it('should award a deposit bonus to player', async () => {
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(mockBonusTemplate as BonusTemplate);
      jest.spyOn(playerBonusRepo, 'count').mockResolvedValue(0);
      jest.spyOn(playerBonusRepo, 'create').mockReturnValue(mockPlayerBonus as PlayerBonus);
      jest.spyOn(playerBonusRepo, 'save').mockResolvedValue(mockPlayerBonus as PlayerBonus);
      jest.spyOn(bonusTemplateRepo, 'update').mockResolvedValue({} as any);

      const result = await service.awardBonus('player-1', 'template-1', { depositAmount: 100 });

      expect(result.bonusAmount).toBe(100); // 100% of $100
      expect(result.wageringRequirement).toBe(3500); // 35x wagering
      expect(playerBonusRepo.save).toHaveBeenCalled();
    });

    it('should throw error if bonus template is not active', async () => {
      const inactiveTemplate = { ...mockBonusTemplate, status: BonusStatus.DRAFT };
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(inactiveTemplate as BonusTemplate);

      await expect(
        service.awardBonus('player-1', 'template-1', { depositAmount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw error if budget is exhausted', async () => {
      const exhaustedBudget = {
        ...mockBonusTemplate,
        totalBudget: 1000,
        usedBudget: 1000,
      };
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(exhaustedBudget as BonusTemplate);

      await expect(
        service.awardBonus('player-1', 'template-1', { depositAmount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw error if max claims reached', async () => {
      const maxClaims = {
        ...mockBonusTemplate,
        maxClaims: 10,
        totalClaims: 10,
      };
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(maxClaims as BonusTemplate);

      await expect(
        service.awardBonus('player-1', 'template-1', { depositAmount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should enforce max usage per player', async () => {
      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(mockBonusTemplate as BonusTemplate);
      jest.spyOn(playerBonusRepo, 'count').mockResolvedValue(1); // Already used once

      await expect(
        service.awardBonus('player-1', 'template-1', { depositAmount: 100 }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getPlayerBonuses', () => {
    it('should return all player bonuses', async () => {
      jest.spyOn(playerBonusRepo, 'find').mockResolvedValue([mockPlayerBonus] as PlayerBonus[]);

      const result = await service.getPlayerBonuses('player-1');

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual(mockPlayerBonus);
    });

    it('should filter by status', async () => {
      jest.spyOn(playerBonusRepo, 'find').mockResolvedValue([mockPlayerBonus] as PlayerBonus[]);

      await service.getPlayerBonuses('player-1', PlayerBonusStatus.ACTIVE);

      expect(playerBonusRepo.find).toHaveBeenCalledWith({
        where: { playerId: 'player-1', status: PlayerBonusStatus.ACTIVE },
        relations: ['bonusTemplate'],
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('getBonusStats', () => {
    it('should calculate bonus statistics', async () => {
      const bonuses: Partial<PlayerBonus>[] = [
        { ...mockPlayerBonus, status: PlayerBonusStatus.COMPLETED, convertedAmount: 100 },
        { ...mockPlayerBonus, status: PlayerBonusStatus.WAGERING },
        { ...mockPlayerBonus, status: PlayerBonusStatus.EXPIRED },
      ];

      jest.spyOn(bonusTemplateRepo, 'findOne').mockResolvedValue(mockBonusTemplate as BonusTemplate);
      jest.spyOn(playerBonusRepo, 'find').mockResolvedValue(bonuses as PlayerBonus[]);

      const stats = await service.getBonusStats('template-1');

      expect(stats.totalClaims).toBe(0);
      expect(stats.completedCount).toBe(1);
      expect(stats.activeCount).toBe(1);
      expect(stats.expiredCount).toBe(1);
      expect(stats.averageConversion).toBe(100);
    });
  });

  describe('forfeitBonus', () => {
    it('should forfeit a player bonus', async () => {
      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(mockPlayerBonus as PlayerBonus);
      jest.spyOn(playerBonusRepo, 'update').mockResolvedValue({} as any);

      await service.forfeitBonus('player-1', 'bonus-1');

      expect(playerBonusRepo.update).toHaveBeenCalledWith('bonus-1', {
        status: PlayerBonusStatus.FORFEITED,
        cancelledAt: expect.any(Date),
      });
    });

    it('should throw NotFoundException if bonus not found', async () => {
      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(null);

      await expect(service.forfeitBonus('player-1', 'invalid-id')).rejects.toThrow(NotFoundException);
    });
  });
});
