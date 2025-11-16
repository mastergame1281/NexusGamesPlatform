import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BonusService } from '../src/modules/bonus/bonus.service';
import { Bonus, BonusType, BonusStatus } from '../src/modules/bonus/entities/bonus.entity';
import { PlayerBonus, PlayerBonusStatus } from '../src/modules/bonus/entities/player-bonus.entity';

describe('BonusService', () => {
  let service: BonusService;

  const mockBonusRepo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn(),
    })),
  };

  const mockPlayerBonusRepo = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BonusService,
        { provide: getRepositoryToken(Bonus), useValue: mockBonusRepo },
        { provide: getRepositoryToken(PlayerBonus), useValue: mockPlayerBonusRepo },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<BonusService>(BonusService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createBonus', () => {
    it('should create a welcome bonus', async () => {
      const dto = {
        name: 'Welcome Bonus',
        type: BonusType.WELCOME,
        percentage: 100,
        maxBonus: 500,
        wageringMultiplier: 30,
        validityDays: 30,
      };

      const bonus = { id: '1', ...dto };
      mockBonusRepo.create.mockReturnValue(bonus);
      mockBonusRepo.save.mockResolvedValue(bonus);

      const result = await service.createBonus(dto as any);

      expect(result).toEqual(bonus);
      expect(mockEventEmitter.emit).toHaveBeenCalledWith('bonus.created', { bonusId: '1' });
    });
  });

  describe('claimBonus', () => {
    it('should claim bonus successfully', async () => {
      const bonus = {
        id: '1',
        type: BonusType.DEPOSIT,
        status: BonusStatus.ACTIVE,
        percentage: 50,
        maxBonus: 100,
        wageringMultiplier: 20,
        validityDays: 30,
        requiresCode: false,
      };

      mockBonusRepo.findOne.mockResolvedValue(bonus);
      mockPlayerBonusRepo.count.mockResolvedValue(0);
      mockPlayerBonusRepo.create.mockReturnValue({ id: 'pb-1' });
      mockPlayerBonusRepo.save.mockResolvedValue({ id: 'pb-1' });

      const result = await service.claimBonus({
        bonusId: '1',
        playerId: 'player-1',
        depositAmount: 100,
      });

      expect(result.id).toBe('pb-1');
      expect(mockEventEmitter.emit).toHaveBeenCalled();
    });
  });
});
