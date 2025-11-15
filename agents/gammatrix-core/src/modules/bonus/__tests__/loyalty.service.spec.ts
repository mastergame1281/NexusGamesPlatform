import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { LoyaltyService } from '../services/loyalty.service';
import { BonusService } from '../services/bonus.service';
import { NotificationService } from '../services/notification.service';
import { LoyaltyTier } from '../entities/loyalty-tier.entity';
import { PlayerLoyalty } from '../entities/player-loyalty.entity';

describe('LoyaltyService', () => {
  let service: LoyaltyService;
  let loyaltyTierRepo: Repository<LoyaltyTier>;
  let playerLoyaltyRepo: Repository<PlayerLoyalty>;

  const mockBronzeTier: Partial<LoyaltyTier> = {
    id: 'tier-bronze',
    tenantId: 'default',
    name: 'Bronze',
    level: 1,
    pointsRequired: 0,
    benefits: {
      cashbackPercent: 0,
      pointsMultiplier: 1,
    },
  };

  const mockSilverTier: Partial<LoyaltyTier> = {
    id: 'tier-silver',
    tenantId: 'default',
    name: 'Silver',
    level: 2,
    pointsRequired: 1000,
    benefits: {
      cashbackPercent: 3,
      pointsMultiplier: 1.2,
      weeklyBonus: 5,
    },
  };

  const mockPlayerLoyalty: Partial<PlayerLoyalty> = {
    id: 'loyalty-1',
    playerId: 'player-1',
    currentTierId: 'tier-bronze',
    totalPoints: 500,
    availablePoints: 500,
    redeemedPoints: 0,
    lifetimePoints: 500,
    currentLevel: 1,
    totalWagered: 0,
    totalDeposited: 0,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LoyaltyService,
        {
          provide: getRepositoryToken(LoyaltyTier),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PlayerLoyalty),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
          },
        },
        {
          provide: BonusService,
          useValue: {
            awardBonus: jest.fn(),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            sendLevelUpNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<LoyaltyService>(LoyaltyService);
    loyaltyTierRepo = module.get<Repository<LoyaltyTier>>(getRepositoryToken(LoyaltyTier));
    playerLoyaltyRepo = module.get<Repository<PlayerLoyalty>>(getRepositoryToken(PlayerLoyalty));
  });

  describe('initializePlayerLoyalty', () => {
    it('should initialize player with Bronze tier', async () => {
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockBronzeTier as LoyaltyTier);
      jest.spyOn(playerLoyaltyRepo, 'create').mockReturnValue(mockPlayerLoyalty as PlayerLoyalty);
      jest.spyOn(playerLoyaltyRepo, 'save').mockResolvedValue(mockPlayerLoyalty as PlayerLoyalty);

      const result = await service.initializePlayerLoyalty('player-1', 'default');

      expect(result.currentLevel).toBe(1);
      expect(result.totalPoints).toBe(500);
      expect(playerLoyaltyRepo.save).toHaveBeenCalled();
    });

    it('should throw error if no tiers configured', async () => {
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(null);

      await expect(
        service.initializePlayerLoyalty('player-1', 'default'),
      ).rejects.toThrow('No loyalty tiers configured');
    });
  });

  describe('awardPoints', () => {
    it('should award points to player', async () => {
      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(mockPlayerLoyalty as PlayerLoyalty);
      jest.spyOn(playerLoyaltyRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(loyaltyTierRepo, 'findOne')
        .mockResolvedValueOnce(mockBronzeTier as LoyaltyTier)  // Current tier
        .mockResolvedValueOnce(mockSilverTier as LoyaltyTier); // Next tier

      const checkTierUpgradeSpy = jest.spyOn(service as any, 'checkTierUpgrade');

      await service.awardPoints('player-1', 100, 'wagering');

      expect(playerLoyaltyRepo.update).toHaveBeenCalledWith(
        'loyalty-1',
        expect.objectContaining({
          totalPoints: 600,
          availablePoints: 600,
          lifetimePoints: 600,
        }),
      );
      expect(checkTierUpgradeSpy).toHaveBeenCalled();
    });
  });

  describe('redeemPoints', () => {
    it('should redeem available points', async () => {
      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(mockPlayerLoyalty as PlayerLoyalty);
      jest.spyOn(playerLoyaltyRepo, 'update').mockResolvedValue({} as any);

      await service.redeemPoints('player-1', 100, 'bonus_purchase');

      expect(playerLoyaltyRepo.update).toHaveBeenCalledWith(
        'loyalty-1',
        expect.objectContaining({
          availablePoints: 400,
          redeemedPoints: 100,
        }),
      );
    });

    it('should throw error if insufficient points', async () => {
      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(mockPlayerLoyalty as PlayerLoyalty);

      await expect(
        service.redeemPoints('player-1', 1000, 'bonus_purchase'),
      ).rejects.toThrow('Insufficient points');
    });
  });

  describe('trackWagering', () => {
    it('should award points based on wagering amount', async () => {
      const loyaltyWithTier = {
        ...mockPlayerLoyalty,
        currentTier: mockBronzeTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyWithTier as any);
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockBronzeTier as LoyaltyTier);
      jest.spyOn(playerLoyaltyRepo, 'update').mockResolvedValue({} as any);

      const awardPointsSpy = jest.spyOn(service, 'awardPoints');

      await service.trackWagering('player-1', 100);

      // Should update total wagered
      expect(playerLoyaltyRepo.update).toHaveBeenCalledWith(
        'loyalty-1',
        expect.objectContaining({
          totalWagered: 100,
        }),
      );

      // Should award 10 points (100 / 10 * 1.0 multiplier)
      expect(awardPointsSpy).toHaveBeenCalledWith('player-1', 10, 'wagering', { amount: 100 });
    });

    it('should apply tier multiplier to points', async () => {
      const loyaltyWithSilver = {
        ...mockPlayerLoyalty,
        currentTierId: 'tier-silver',
        currentTier: mockSilverTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyWithSilver as any);
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockSilverTier as LoyaltyTier);
      jest.spyOn(playerLoyaltyRepo, 'update').mockResolvedValue({} as any);

      const awardPointsSpy = jest.spyOn(service, 'awardPoints');

      await service.trackWagering('player-1', 100);

      // Should award 12 points (100 / 10 * 1.2 multiplier)
      expect(awardPointsSpy).toHaveBeenCalledWith('player-1', 12, 'wagering', { amount: 100 });
    });
  });

  describe('trackDeposit', () => {
    it('should award points for deposit', async () => {
      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(mockPlayerLoyalty as PlayerLoyalty);
      jest.spyOn(playerLoyaltyRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(loyaltyTierRepo, 'findOne')
        .mockResolvedValueOnce(mockBronzeTier as LoyaltyTier)  // Current tier
        .mockResolvedValueOnce(mockSilverTier as LoyaltyTier); // Next tier

      const awardPointsSpy = jest.spyOn(service, 'awardPoints');

      await service.trackDeposit('player-1', 100);

      expect(playerLoyaltyRepo.update).toHaveBeenCalledWith(
        'loyalty-1',
        expect.objectContaining({
          totalDeposited: 100,
        }),
      );

      // Should award 100 points (1 point per dollar)
      expect(awardPointsSpy).toHaveBeenCalledWith('player-1', 100, 'deposit', { amount: 100 });
    });
  });

  describe('checkTierUpgrade', () => {
    it('should upgrade player to next tier when points threshold met', async () => {
      const loyaltyReadyForUpgrade = {
        ...mockPlayerLoyalty,
        totalPoints: 1000, // Meets Silver requirement
        currentTier: mockBronzeTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyReadyForUpgrade as any);
      jest.spyOn(loyaltyTierRepo, 'findOne')
        .mockResolvedValueOnce(mockBronzeTier as LoyaltyTier)  // Current tier
        .mockResolvedValueOnce(mockSilverTier as LoyaltyTier); // Next tier

      const upgradeTierSpy = jest.spyOn(service as any, 'upgradeTier');

      await service['checkTierUpgrade']('player-1');

      expect(upgradeTierSpy).toHaveBeenCalledWith('player-1', mockSilverTier);
    });

    it('should not upgrade if points insufficient', async () => {
      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(mockPlayerLoyalty as any);
      jest.spyOn(loyaltyTierRepo, 'findOne')
        .mockResolvedValueOnce(mockBronzeTier as LoyaltyTier)
        .mockResolvedValueOnce(mockSilverTier as LoyaltyTier);

      const upgradeTierSpy = jest.spyOn(service as any, 'upgradeTier');

      await service['checkTierUpgrade']('player-1');

      expect(upgradeTierSpy).not.toHaveBeenCalled();
      expect(playerLoyaltyRepo.update).toHaveBeenCalledWith(
        'loyalty-1',
        expect.objectContaining({
          pointsToNextTier: 500, // 1000 - 500 current
        }),
      );
    });

    it('should not upgrade if already at highest tier', async () => {
      const highestTierLoyalty = {
        ...mockPlayerLoyalty,
        currentLevel: 5,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(highestTierLoyalty as any);
      jest.spyOn(loyaltyTierRepo, 'findOne')
        .mockResolvedValueOnce({ level: 5 } as LoyaltyTier)
        .mockResolvedValueOnce(null); // No next tier

      const upgradeTierSpy = jest.spyOn(service as any, 'upgradeTier');

      await service['checkTierUpgrade']('player-1');

      expect(upgradeTierSpy).not.toHaveBeenCalled();
    });
  });

  describe('calculateCashback', () => {
    it('should calculate cashback based on tier percentage', async () => {
      const loyaltyWithCashback = {
        ...mockPlayerLoyalty,
        currentTier: mockSilverTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyWithCashback as any);
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockSilverTier as LoyaltyTier);

      const cashback = await service.calculateCashback('player-1', 1000);

      expect(cashback).toBe(30); // 3% of 1000
    });

    it('should return 0 if no cashback configured', async () => {
      const loyaltyWithTier = {
        ...mockPlayerLoyalty,
        currentTier: mockBronzeTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyWithTier as any);
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockBronzeTier as LoyaltyTier);

      const cashback = await service.calculateCashback('player-1', 1000);

      expect(cashback).toBe(0);
    });
  });

  describe('getLoyaltyStats', () => {
    it('should return comprehensive loyalty statistics', async () => {
      const loyaltyWithTier = {
        ...mockPlayerLoyalty,
        currentTier: mockBronzeTier,
      };

      jest.spyOn(playerLoyaltyRepo, 'findOne').mockResolvedValue(loyaltyWithTier as any);
      jest.spyOn(loyaltyTierRepo, 'findOne').mockResolvedValue(mockBronzeTier as LoyaltyTier);
      jest.spyOn(loyaltyTierRepo, 'find').mockResolvedValue([
        mockBronzeTier as LoyaltyTier,
        mockSilverTier as LoyaltyTier,
      ]);

      const stats = await service.getLoyaltyStats('player-1');

      expect(stats.currentTier).toEqual(mockBronzeTier);
      expect(stats.nextTier).toEqual(mockSilverTier);
      expect(stats.totalPoints).toBe(500);
      expect(stats.pointsToNextTier).toBe(500); // 1000 - 500
      expect(stats.progressToNextTier).toBe(50); // 500/1000 * 100
    });
  });
});
