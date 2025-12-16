import { Test, TestingModule } from '@nestjs/testing';
import { CommissionEngineService } from '../src/modules/commission/commission-engine.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { DealType } from '@prisma/client';

describe('Revenue Share Commission Calculation Tests', () => {
  let service: CommissionEngineService;
  let prisma: PrismaService;

  const TEST_TENANT_ID = 'test-tenant-001';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommissionEngineService,
        {
          provide: PrismaService,
          useValue: {
            commissionDeal: {
              findUnique: jest.fn(),
            },
            commission: {
              findFirst: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<CommissionEngineService>(CommissionEngineService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Test 1: Basic Revenue Share Calculation', () => {
    it('should calculate 30% revenue share correctly', async () => {
      const deal = {
        id: 'deal-001',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-001',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-01',
        activity: {
          playerId: 'player-001',
          grossRevenue: 10000,
          netRevenue: 8000,
          deposits: 5000,
          withdrawals: 2000,
          bonusCosts: 500,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 50000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(2400); // 8000 * 0.30
      expect(result.rate).toBe(30);
      expect(result.type).toBe('REVENUE_SHARE');
      expect(result.netRevenue).toBe(8000);
      expect(result.grossRevenue).toBe(10000);
    });

    it('should calculate 40% revenue share correctly', async () => {
      const deal = {
        id: 'deal-002',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 40,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-002',
        affiliateId: 'aff-002',
        playerId: 'player-002',
        period: '2024-01',
        activity: {
          playerId: 'player-002',
          grossRevenue: 15000,
          netRevenue: 12000,
          deposits: 8000,
          withdrawals: 3000,
          bonusCosts: 800,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 60000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(4800); // 12000 * 0.40
      expect(result.rate).toBe(40);
    });

    it('should calculate 50% revenue share correctly', async () => {
      const deal = {
        id: 'deal-003',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 50,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-003',
        affiliateId: 'aff-003',
        playerId: 'player-003',
        period: '2024-01',
        activity: {
          playerId: 'player-003',
          grossRevenue: 20000,
          netRevenue: 16000,
          deposits: 10000,
          withdrawals: 4000,
          bonusCosts: 1000,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 80000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(8000); // 16000 * 0.50
      expect(result.rate).toBe(50);
    });
  });

  describe('Test 2: Tiered Revenue Share Rates', () => {
    it('should apply correct tier based on gross revenue', async () => {
      const deal = {
        id: 'deal-tiered',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 25,
        useTieredRates: true,
        tieredRates: [
          { from: 0, to: 5000, rate: 25 },
          { from: 5001, to: 10000, rate: 30 },
          { from: 10001, to: null, rate: 35 },
        ],
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      // Test tier 1 (0-5000): 25%
      const context1 = {
        dealId: 'deal-tiered',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-01',
        activity: {
          playerId: 'player-001',
          grossRevenue: 4000,
          netRevenue: 3000,
          deposits: 2000,
          withdrawals: 500,
          bonusCosts: 200,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 15000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result1 = await service.calculate(context1);
      expect(result1.rate).toBe(25);
      expect(result1.amount).toBe(750); // 3000 * 0.25

      // Test tier 2 (5001-10000): 30%
      const context2 = {
        ...context1,
        activity: {
          ...context1.activity,
          grossRevenue: 7000,
          netRevenue: 5500,
        },
      };

      const result2 = await service.calculate(context2);
      expect(result2.rate).toBe(30);
      expect(result2.amount).toBe(1650); // 5500 * 0.30

      // Test tier 3 (10001+): 35%
      const context3 = {
        ...context1,
        activity: {
          ...context1.activity,
          grossRevenue: 15000,
          netRevenue: 12000,
        },
      };

      const result3 = await service.calculate(context3);
      expect(result3.rate).toBe(35);
      expect(result3.amount).toBe(4200); // 12000 * 0.35
    });

    it('should apply highest tier for very high revenue', async () => {
      const deal = {
        id: 'deal-tiered',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 25,
        useTieredRates: true,
        tieredRates: [
          { from: 0, to: 10000, rate: 30 },
          { from: 10001, to: 50000, rate: 40 },
          { from: 50001, to: null, rate: 50 },
        ],
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-tiered',
        affiliateId: 'aff-vip',
        playerId: 'player-vip',
        period: '2024-01',
        activity: {
          playerId: 'player-vip',
          grossRevenue: 100000,
          netRevenue: 80000,
          deposits: 50000,
          withdrawals: 20000,
          bonusCosts: 5000,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 500000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);
      expect(result.rate).toBe(50);
      expect(result.amount).toBe(40000); // 80000 * 0.50
    });
  });

  describe('Test 3: Negative Carryover Handling', () => {
    it('should carry forward negative balance when enabled', async () => {
      const deal = {
        id: 'deal-carryover',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: true,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      // Previous period with negative -2000
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue({
        carryoverAmount: -2000,
      } as any);

      const context = {
        dealId: 'deal-carryover',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-02',
        activity: {
          playerId: 'player-001',
          grossRevenue: 5000,
          netRevenue: 3000,
          deposits: 3000,
          withdrawals: 1000,
          bonusCosts: 500,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 20000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      // (3000 - 2000) * 0.30 = 300
      expect(result.amount).toBe(300);
    });

    it('should set commission to zero and carry forward when still negative', async () => {
      const deal = {
        id: 'deal-carryover',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: true,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      // Previous negative carryover
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue({
        carryoverAmount: -5000,
      } as any);

      const context = {
        dealId: 'deal-carryover',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-02',
        activity: {
          playerId: 'player-001',
          grossRevenue: 3000,
          netRevenue: 2000,
          deposits: 2000,
          withdrawals: 500,
          bonusCosts: 300,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 12000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      // (2000 - 5000) * 0.30 = -900 -> 0 commission, -900 carried
      expect(result.amount).toBe(0);
      expect(result.carryover).toBeLessThan(0);
    });
  });

  describe('Test 4: Deductions Application', () => {
    it('should apply chargebacks, bonuses, and admin fees', async () => {
      const deal = {
        id: 'deal-deductions',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: {
          chargebacks: 500,
          bonuses: 800,
          adminFees: 200,
        },
        productRates: null,
      };

      const context = {
        dealId: 'deal-deductions',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-01',
        activity: {
          playerId: 'player-001',
          grossRevenue: 10000,
          netRevenue: 8000,
          deposits: 5000,
          withdrawals: 2000,
          bonusCosts: 500,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 40000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // Net revenue after deductions: 8000 - 500 - 800 - 200 = 6500
      // Commission: 6500 * 0.30 = 1950
      expect(result.amount).toBe(1950);
    });

    it('should handle zero or minimal deductions', async () => {
      const deal = {
        id: 'deal-no-deductions',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 35,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-no-deductions',
        affiliateId: 'aff-002',
        playerId: 'player-002',
        period: '2024-01',
        activity: {
          playerId: 'player-002',
          grossRevenue: 10000,
          netRevenue: 8000,
          deposits: 5000,
          withdrawals: 2000,
          bonusCosts: 500,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 40000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // No deductions: 8000 * 0.35 = 2800
      expect(result.amount).toBe(2800);
    });
  });

  describe('Test 5: High Roller Exclusion', () => {
    it('should exclude high roller when enabled', async () => {
      const deal = {
        id: 'deal-hr-exclusion',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: true,
        highRollerThreshold: 50000,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-hr-exclusion',
        affiliateId: 'aff-001',
        playerId: 'player-hr',
        period: '2024-01',
        activity: {
          playerId: 'player-hr',
          grossRevenue: 100000,
          netRevenue: 80000,
          deposits: 60000,
          withdrawals: 20000,
          bonusCosts: 5000,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: true,
          totalBets: 500000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      expect(result.amount).toBe(0);
      expect(result.type).toBe('HIGH_ROLLER_EXCLUDED');
    });

    it('should include high roller when exclusion disabled', async () => {
      const deal = {
        id: 'deal-hr-included',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: null,
      };

      const context = {
        dealId: 'deal-hr-included',
        affiliateId: 'aff-001',
        playerId: 'player-hr',
        period: '2024-01',
        activity: {
          playerId: 'player-hr',
          grossRevenue: 100000,
          netRevenue: 80000,
          deposits: 60000,
          withdrawals: 20000,
          bonusCosts: 5000,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: true,
          totalBets: 500000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(24000); // 80000 * 0.30
      expect(result.type).toBe('REVENUE_SHARE');
    });
  });

  describe('Test 6: Product-specific Rates', () => {
    it('should apply different rates per product', async () => {
      const deal = {
        id: 'deal-product-rates',
        dealType: DealType.REVENUE_SHARE,
        revSharePercentage: 30,
        useTieredRates: false,
        negativeCarryover: false,
        highRollerExclusion: false,
        deductions: null,
        productRates: {
          slots: 40,
          casino: 30,
          sports: 25,
        },
      };

      const context = {
        dealId: 'deal-product-rates',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-01',
        activity: {
          playerId: 'player-001',
          grossRevenue: 10000,
          netRevenue: 8000,
          deposits: 5000,
          withdrawals: 2000,
          bonusCosts: 500,
          productBreakdown: [
            { product: 'slots', ggr: 3000, ngr: 2400, bets: 20000, wins: 17600 },
            { product: 'casino', ggr: 2500, ngr: 2000, bets: 15000, wins: 13000 },
            { product: 'sports', ggr: 2000, ngr: 1600, bets: 10000, wins: 8400 },
          ],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 45000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // Slots: 2400 * 0.40 = 960
      // Casino: 2000 * 0.30 = 600
      // Sports: 1600 * 0.25 = 400
      // Total: 1960
      const expectedTotal = 960 + 600 + 400;
      expect(result.productBreakdown.slots.commission).toBe(960);
      expect(result.productBreakdown.casino.commission).toBe(600);
      expect(result.productBreakdown.sports.commission).toBe(400);
    });
  });
});
