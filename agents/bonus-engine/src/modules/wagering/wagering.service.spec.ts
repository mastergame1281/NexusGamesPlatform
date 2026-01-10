import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WageringService } from './wagering.service';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { AbusePreventionService } from '../abuse-prevention/abuse-prevention.service';

describe('WageringService', () => {
  let service: WageringService;
  let playerBonusRepo: any;

  beforeEach(async () => {
    const mockPlayerBonusRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      save: jest.fn(),
    };

    const mockWageringTransactionRepo = {
      find: jest.fn().mockResolvedValue([]),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      create: jest.fn().mockImplementation((data) => data),
      save: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WageringService,
        {
          provide: getRepositoryToken(WageringTransaction),
          useValue: mockWageringTransactionRepo,
        },
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: mockPlayerBonusRepo,
        },
        {
          provide: getRepositoryToken(Bonus),
          useValue: { findOne: jest.fn() },
        },
        {
          provide: EventEmitter2,
          useValue: { emit: jest.fn() },
        },
        {
          provide: KafkaService,
          useValue: { publishWageringCompleted: jest.fn() },
        },
        {
          provide: AbusePreventionService,
          useValue: { validateWageringBet: jest.fn() },
        },
      ],
    }).compile();

    service = module.get<WageringService>(WageringService);
    playerBonusRepo = module.get(getRepositoryToken(PlayerBonus));
  });

  describe('getPlayerTenantId', () => {
    it('should return tenantId from player bonus record', async () => {
      playerBonusRepo.findOne.mockResolvedValue({
        id: 'pb-123',
        playerId: 'player-456',
        tenantId: 'tenant-789',
      });

      const result = await service.getPlayerTenantId('player-456');

      expect(result).toBe('tenant-789');
      expect(playerBonusRepo.findOne).toHaveBeenCalledWith({
        where: { playerId: 'player-456' },
        select: ['tenantId'],
      });
    });

    it('should return null when player has no bonuses', async () => {
      playerBonusRepo.findOne.mockResolvedValue(null);

      const result = await service.getPlayerTenantId('player-456');

      expect(result).toBeNull();
    });

    it('should return null when bonus has no tenantId', async () => {
      playerBonusRepo.findOne.mockResolvedValue({
        id: 'pb-123',
        playerId: 'player-456',
        tenantId: null,
      });

      const result = await service.getPlayerTenantId('player-456');

      expect(result).toBeNull();
    });
  });

  describe('getPlayerWageringProgress', () => {
    it('should return wagering progress for active bonuses', async () => {
      const mockBonuses = [
        {
          id: 'pb-1',
          bonusId: 'bonus-1',
          playerId: 'player-123',
          tenantId: 'tenant-456',
          wageringRequired: 1000,
          wageringCompleted: 500,
          status: PlayerBonusStatus.WAGERING,
          bonus: { name: 'Welcome Bonus' },
        },
      ];
      playerBonusRepo.find.mockResolvedValue(mockBonuses);

      const result = await service.getPlayerWageringProgress('player-123');

      expect(result).toHaveLength(1);
      expect(result[0].remaining).toBe(500);
      expect(result[0].percentage).toBe(50);
      expect(result[0].bonusName).toBe('Welcome Bonus');
    });

    it('should filter by tenantId when provided', async () => {
      playerBonusRepo.find.mockResolvedValue([]);

      await service.getPlayerWageringProgress('player-123', 'tenant-456');

      expect(playerBonusRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            playerId: 'player-123',
            tenantId: 'tenant-456',
          }),
        }),
      );
    });

    it('should calculate remaining correctly', async () => {
      const mockBonuses = [
        {
          id: 'pb-1',
          bonusId: 'bonus-1',
          playerId: 'player-123',
          wageringRequired: 52500,
          wageringCompleted: 0,
          status: PlayerBonusStatus.WAGERING,
          bonus: { name: 'Welcome 100' },
        },
      ];
      playerBonusRepo.find.mockResolvedValue(mockBonuses);

      const result = await service.getPlayerWageringProgress('player-123');

      expect(result[0].remaining).toBe(52500);
      expect(result[0].percentage).toBe(0);
    });

    it('should cap percentage at 100', async () => {
      const mockBonuses = [
        {
          id: 'pb-1',
          bonusId: 'bonus-1',
          playerId: 'player-123',
          wageringRequired: 1000,
          wageringCompleted: 1500, // Over-wagered
          status: PlayerBonusStatus.COMPLETED,
          bonus: { name: 'Bonus' },
        },
      ];
      playerBonusRepo.find.mockResolvedValue(mockBonuses);

      const result = await service.getPlayerWageringProgress('player-123');

      expect(result[0].percentage).toBe(100);
      expect(result[0].remaining).toBe(0);
    });
  });
});
