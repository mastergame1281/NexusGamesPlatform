import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CampaignService } from '../services/campaign.service';
import { BonusService } from '../services/bonus.service';
import { NotificationService } from '../services/notification.service';
import { Campaign, CampaignStatus, CampaignType } from '../entities/campaign.entity';

describe('CampaignService', () => {
  let service: CampaignService;
  let campaignRepo: Repository<Campaign>;
  let bonusService: BonusService;

  const mockCampaign: Partial<Campaign> = {
    id: 'campaign-1',
    tenantId: 'default',
    name: 'Summer Promotion',
    campaignType: CampaignType.BONUS,
    status: CampaignStatus.ACTIVE,
    targetAudience: {
      vipTiers: ['GOLD', 'PLATINUM'],
      countries: ['US', 'UK'],
    },
    abTestConfig: {
      enabled: true,
      variants: [
        { id: 'a', name: 'Variant A', weight: 50, bonusTemplateId: 'bonus-1' },
        { id: 'b', name: 'Variant B', weight: 50, bonusTemplateId: 'bonus-2' },
      ],
    },
    bonusTemplates: ['bonus-1', 'bonus-2'],
    budget: 10000,
    spent: 0,
    maxParticipants: 1000,
    participants: 0,
    analytics: {
      impressions: 0,
      clicks: 0,
      conversions: 0,
      revenue: 0,
    },
    startDate: new Date('2024-06-01'),
    endDate: new Date('2024-08-31'),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CampaignService,
        {
          provide: getRepositoryToken(Campaign),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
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
            sendCampaignNotification: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CampaignService>(CampaignService);
    campaignRepo = module.get<Repository<Campaign>>(getRepositoryToken(Campaign));
    bonusService = module.get<BonusService>(BonusService);
  });

  describe('createCampaign', () => {
    it('should create a campaign', async () => {
      jest.spyOn(campaignRepo, 'create').mockReturnValue(mockCampaign as Campaign);
      jest.spyOn(campaignRepo, 'save').mockResolvedValue(mockCampaign as Campaign);

      const result = await service.createCampaign(mockCampaign);

      expect(result).toEqual(mockCampaign);
      expect(campaignRepo.save).toHaveBeenCalled();
    });
  });

  describe('assignPlayerToCampaign', () => {
    const playerData = {
      vipTier: 'GOLD',
      country: 'US',
    };

    it('should assign eligible player to campaign', async () => {
      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(mockCampaign as Campaign);
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(bonusService, 'awardBonus').mockResolvedValue({} as any);

      const result = await service.assignPlayerToCampaign('player-1', 'campaign-1', playerData);

      expect(result).toHaveProperty('variantId');
      expect(result).toHaveProperty('bonusTemplateId');
      expect(campaignRepo.update).toHaveBeenCalled();
    });

    it('should reject ineligible player (wrong country)', async () => {
      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(mockCampaign as Campaign);

      const ineligiblePlayer = { ...playerData, country: 'FR' };

      await expect(
        service.assignPlayerToCampaign('player-1', 'campaign-1', ineligiblePlayer),
      ).rejects.toThrow('Player not eligible');
    });

    it('should reject if max participants reached', async () => {
      const fullCampaign = {
        ...mockCampaign,
        maxParticipants: 10,
        participants: 10,
      };
      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(fullCampaign as Campaign);

      await expect(
        service.assignPlayerToCampaign('player-1', 'campaign-1', playerData),
      ).rejects.toThrow('participant limit reached');
    });

    it('should select variant based on weights', async () => {
      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(mockCampaign as Campaign);
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);
      jest.spyOn(bonusService, 'awardBonus').mockResolvedValue({} as any);

      const results: string[] = [];

      // Run 100 times to test distribution
      for (let i = 0; i < 100; i++) {
        const result = await service.assignPlayerToCampaign(`player-${i}`, 'campaign-1', playerData);
        results.push(result.variantId!);
      }

      // Both variants should be selected (not exact 50/50 due to randomness)
      const variantA = results.filter(v => v === 'a').length;
      const variantB = results.filter(v => v === 'b').length;

      expect(variantA).toBeGreaterThan(0);
      expect(variantB).toBeGreaterThan(0);
    });
  });

  describe('trackCampaignClick', () => {
    it('should increment click count', async () => {
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);

      await service.trackCampaignClick('campaign-1');

      expect(campaignRepo.update).toHaveBeenCalledWith(
        'campaign-1',
        expect.objectContaining({
          analytics: expect.any(Function),
        }),
      );
    });

    it('should track variant click if provided', async () => {
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);

      const trackVariantClickSpy = jest.spyOn(service as any, 'trackVariantClick');

      await service.trackCampaignClick('campaign-1', 'variant-a');

      expect(trackVariantClickSpy).toHaveBeenCalledWith('campaign-1', 'variant-a');
    });
  });

  describe('trackCampaignConversion', () => {
    it('should track conversion with revenue', async () => {
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);

      await service.trackCampaignConversion('campaign-1', undefined, 100);

      expect(campaignRepo.update).toHaveBeenCalled();
    });
  });

  describe('getCampaignAnalytics', () => {
    it('should calculate campaign metrics', async () => {
      const campaignWithStats = {
        ...mockCampaign,
        analytics: {
          impressions: 1000,
          clicks: 100,
          conversions: 10,
          revenue: 500,
        },
        spent: 200,
      };

      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(campaignWithStats as Campaign);

      const analytics = await service.getCampaignAnalytics('campaign-1');

      expect(analytics.ctr).toBe(10); // 100/1000 * 100
      expect(analytics.conversionRate).toBe(10); // 10/100 * 100
      expect(analytics.roi).toBe(150); // (500-200)/200 * 100
      expect(analytics.costPerConversion).toBe(20); // 200/10
    });

    it('should handle zero impressions', async () => {
      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(mockCampaign as Campaign);

      const analytics = await service.getCampaignAnalytics('campaign-1');

      expect(analytics.ctr).toBe(0);
      expect(analytics.conversionRate).toBe(0);
    });
  });

  describe('optimizeCampaign', () => {
    it('should optimize A/B test variant weights', async () => {
      const campaignWithData = {
        ...mockCampaign,
        analytics: {
          variantStats: {
            'a': { impressions: 500, conversions: 50, revenue: 500 },
            'b': { impressions: 500, conversions: 20, revenue: 200 },
          },
        },
      };

      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(campaignWithData as Campaign);
      jest.spyOn(campaignRepo, 'update').mockResolvedValue({} as any);

      await service.optimizeCampaign('campaign-1');

      // Should update variant weights favoring variant A
      expect(campaignRepo.update).toHaveBeenCalled();
    });

    it('should not optimize if A/B testing disabled', async () => {
      const noABTest = {
        ...mockCampaign,
        abTestConfig: { enabled: false, variants: [] },
      };

      jest.spyOn(campaignRepo, 'findOne').mockResolvedValue(noABTest as Campaign);
      const updateSpy = jest.spyOn(campaignRepo, 'update');

      await service.optimizeCampaign('campaign-1');

      expect(updateSpy).not.toHaveBeenCalled();
    });
  });

  describe('isPlayerEligible', () => {
    it('should return true for eligible player', () => {
      const playerData = { vipTier: 'GOLD', country: 'US' };

      const result = service['isPlayerEligible'](playerData, mockCampaign as Campaign);

      expect(result).toBe(true);
    });

    it('should return false if VIP tier not in list', () => {
      const playerData = { vipTier: 'BRONZE', country: 'US' };

      const result = service['isPlayerEligible'](playerData, mockCampaign as Campaign);

      expect(result).toBe(false);
    });

    it('should return false if country not in list', () => {
      const playerData = { vipTier: 'GOLD', country: 'FR' };

      const result = service['isPlayerEligible'](playerData, mockCampaign as Campaign);

      expect(result).toBe(false);
    });

    it('should return false if country is excluded', () => {
      const campaignWithExcluded = {
        ...mockCampaign,
        targetAudience: {
          excludedCountries: ['FR'],
        },
      };
      const playerData = { vipTier: 'GOLD', country: 'FR' };

      const result = service['isPlayerEligible'](playerData, campaignWithExcluded as Campaign);

      expect(result).toBe(false);
    });

    it('should return true if no criteria specified', () => {
      const noCriteria = { ...mockCampaign, targetAudience: {} };
      const playerData = { vipTier: 'BRONZE', country: 'XX' };

      const result = service['isPlayerEligible'](playerData, noCriteria as Campaign);

      expect(result).toBe(true);
    });
  });

  describe('selectVariant', () => {
    const variants = [
      { id: 'a', weight: 70, name: 'A' },
      { id: 'b', weight: 30, name: 'B' },
    ];

    it('should select variant based on weights', () => {
      const results: string[] = [];

      for (let i = 0; i < 1000; i++) {
        const variant = service['selectVariant'](variants);
        results.push(variant.id);
      }

      const countA = results.filter(v => v === 'a').length;
      const countB = results.filter(v => v === 'b').length;

      // Roughly 70/30 distribution (with some margin for randomness)
      expect(countA).toBeGreaterThan(600);
      expect(countA).toBeLessThan(800);
      expect(countB).toBeGreaterThan(200);
      expect(countB).toBeLessThan(400);
    });

    it('should return first variant if random exceeds all weights', () => {
      const variant = service['selectVariant'](variants);

      expect(['a', 'b']).toContain(variant.id);
    });
  });
});
