import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WageringService } from '../services/wagering.service';
import { NotificationService } from '../services/notification.service';
import { PlayerBonus, PlayerBonusStatus } from '../entities/player-bonus.entity';
import { WageringProgress } from '../entities/wagering-progress.entity';

describe('WageringService', () => {
  let service: WageringService;
  let playerBonusRepo: Repository<PlayerBonus>;
  let wageringProgressRepo: Repository<WageringProgress>;
  let notificationService: NotificationService;

  const mockPlayerBonus: Partial<PlayerBonus> = {
    id: 'bonus-1',
    playerId: 'player-1',
    bonusTemplateId: 'template-1',
    status: PlayerBonusStatus.WAGERING,
    bonusAmount: 100,
    wageringRequirement: 3500,
    wageredAmount: 0,
    remainingWagering: 3500,
    wageringProgressPercent: 0,
    gameRestrictions: {
      gameContributions: {
        'slots': 100,
        'table-games': 20,
        'default': 100,
      },
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WageringService,
        {
          provide: getRepositoryToken(PlayerBonus),
          useValue: {
            findOne: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(WageringProgress),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            sendWageringProgressNotification: jest.fn(),
            sendBonusCompletedNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<WageringService>(WageringService);
    playerBonusRepo = module.get<Repository<PlayerBonus>>(getRepositoryToken(PlayerBonus));
    wageringProgressRepo = module.get<Repository<WageringProgress>>(getRepositoryToken(WageringProgress));
    notificationService = module.get<NotificationService>(NotificationService);
  });

  describe('trackWagering', () => {
    it('should track wagering for slots (100% contribution)', async () => {
      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(mockPlayerBonus as PlayerBonus);
      jest.spyOn(wageringProgressRepo, 'create').mockReturnValue({} as WageringProgress);
      jest.spyOn(wageringProgressRepo, 'save').mockResolvedValue({} as WageringProgress);
      jest.spyOn(playerBonusRepo, 'update').mockResolvedValue({} as any);

      await service.trackWagering({
        playerId: 'player-1',
        transactionId: 'tx-1',
        gameId: 'slot-1',
        category: 'slots',
        betAmount: 100,
      });

      expect(playerBonusRepo.update).toHaveBeenCalledWith('bonus-1', {
        wageredAmount: 100, // 100% of $100
        remainingWagering: 3400,
        wageringProgressPercent: expect.any(Number),
      });
    });

    it('should track wagering for table games (20% contribution)', async () => {
      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(mockPlayerBonus as PlayerBonus);
      jest.spyOn(wageringProgressRepo, 'create').mockReturnValue({} as WageringProgress);
      jest.spyOn(wageringProgressRepo, 'save').mockResolvedValue({} as WageringProgress);
      jest.spyOn(playerBonusRepo, 'update').mockResolvedValue({} as any);

      await service.trackWagering({
        playerId: 'player-1',
        transactionId: 'tx-1',
        gameId: 'blackjack-1',
        category: 'table-games',
        betAmount: 100,
      });

      expect(playerBonusRepo.update).toHaveBeenCalledWith('bonus-1', {
        wageredAmount: 20, // 20% of $100
        remainingWagering: 3480,
        wageringProgressPercent: expect.any(Number),
      });
    });

    it('should not track if no active bonus', async () => {
      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(null);

      await service.trackWagering({
        playerId: 'player-1',
        transactionId: 'tx-1',
        gameId: 'slot-1',
        category: 'slots',
        betAmount: 100,
      });

      expect(playerBonusRepo.update).not.toHaveBeenCalled();
    });

    it('should complete bonus when wagering requirement met', async () => {
      const almostComplete = {
        ...mockPlayerBonus,
        wageredAmount: 3450,
        remainingWagering: 50,
      };

      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(almostComplete as PlayerBonus);
      jest.spyOn(wageringProgressRepo, 'create').mockReturnValue({} as WageringProgress);
      jest.spyOn(wageringProgressRepo, 'save').mockResolvedValue({} as WageringProgress);
      jest.spyOn(playerBonusRepo, 'update').mockResolvedValue({} as any);

      const completeWageringSpy = jest.spyOn(service, 'completeWagering');

      await service.trackWagering({
        playerId: 'player-1',
        transactionId: 'tx-1',
        gameId: 'slot-1',
        category: 'slots',
        betAmount: 100,
      });

      // Should complete since 3450 + 100 = 3550 > 3500
      expect(completeWageringSpy).toHaveBeenCalled();
    });

    it('should send progress notifications at milestones', async () => {
      const halfComplete = {
        ...mockPlayerBonus,
        wageredAmount: 1700,
        remainingWagering: 1800,
      };

      jest.spyOn(playerBonusRepo, 'findOne').mockResolvedValue(halfComplete as PlayerBonus);
      jest.spyOn(wageringProgressRepo, 'create').mockReturnValue({} as WageringProgress);
      jest.spyOn(wageringProgressRepo, 'save').mockResolvedValue({} as WageringProgress);
      jest.spyOn(playerBonusRepo, 'update').mockResolvedValue({} as any);

      await service.trackWagering({
        playerId: 'player-1',
        transactionId: 'tx-1',
        gameId: 'slot-1',
        category: 'slots',
        betAmount: 50,
      });

      // Progress will be 50% (1750 / 3500), should trigger notification
      expect(notificationService.sendWageringProgressNotification).toHaveBeenCalled();
    });
  });

  describe('getWageringHistory', () => {
    it('should return wagering history', async () => {
      const mockHistory = [
        {
          id: 'progress-1',
          betAmount: 100,
          contributedAmount: 100,
          contributionPercent: 100,
        },
      ];

      jest.spyOn(wageringProgressRepo, 'find').mockResolvedValue(mockHistory as WageringProgress[]);

      const result = await service.getWageringHistory('bonus-1', 50);

      expect(result).toEqual(mockHistory);
      expect(wageringProgressRepo.find).toHaveBeenCalledWith({
        where: { playerBonusId: 'bonus-1' },
        order: { createdAt: 'DESC' },
        take: 50,
      });
    });
  });

  describe('getWageringStats', () => {
    it('should calculate wagering statistics', async () => {
      const mockProgress = [
        {
          gameId: 'slot-1',
          category: 'slots',
          betAmount: 100,
          contributedAmount: 100,
        },
        {
          gameId: 'slot-1',
          category: 'slots',
          betAmount: 50,
          contributedAmount: 50,
        },
        {
          gameId: 'blackjack-1',
          category: 'table-games',
          betAmount: 100,
          contributedAmount: 20,
        },
      ];

      jest.spyOn(wageringProgressRepo, 'find').mockResolvedValue(mockProgress as WageringProgress[]);

      const stats = await service.getWageringStats('bonus-1');

      expect(stats.totalBets).toBe(3);
      expect(stats.totalWagered).toBe(250);
      expect(stats.totalContributed).toBe(170);
      expect(stats.gameBreakdown).toHaveLength(2); // 2 unique games
    });
  });

  describe('isGameEligible', () => {
    it('should return false for excluded games', () => {
      const bonus = {
        ...mockPlayerBonus,
        gameRestrictions: {
          excludedGames: ['slot-forbidden'],
        },
      };

      const result = service['isGameEligible'](bonus as PlayerBonus, 'slot-forbidden', 'slots');

      expect(result).toBe(false);
    });

    it('should return false if not in allowed games list', () => {
      const bonus = {
        ...mockPlayerBonus,
        gameRestrictions: {
          allowedGames: ['slot-1', 'slot-2'],
        },
      };

      const result = service['isGameEligible'](bonus as PlayerBonus, 'slot-3', 'slots');

      expect(result).toBe(false);
    });

    it('should return true for eligible games', () => {
      const result = service['isGameEligible'](mockPlayerBonus as PlayerBonus, 'slot-1', 'slots');

      expect(result).toBe(true);
    });
  });

  describe('getContributionRate', () => {
    it('should return game-specific contribution rate', () => {
      const rate = service['getContributionRate'](mockPlayerBonus as PlayerBonus, 'slot-1', 'slots');

      expect(rate).toBe(100);
    });

    it('should return category contribution rate', () => {
      const rate = service['getContributionRate'](mockPlayerBonus as PlayerBonus, 'blackjack-1', 'table-games');

      expect(rate).toBe(20);
    });

    it('should return default contribution rate', () => {
      const bonus = {
        ...mockPlayerBonus,
        gameRestrictions: {
          gameContributions: {
            'default': 50,
          },
        },
      };

      const rate = service['getContributionRate'](bonus as PlayerBonus, 'unknown-game', 'unknown-category');

      expect(rate).toBe(50);
    });
  });
});
