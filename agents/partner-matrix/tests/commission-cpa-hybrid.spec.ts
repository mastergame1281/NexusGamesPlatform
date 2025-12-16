import { Test, TestingModule } from '@nestjs/testing';
import { CommissionEngineService } from '../src/modules/commission/commission-engine.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { DealType } from '@prisma/client';

describe('CPA and Hybrid Commission Calculation Tests', () => {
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

  describe('CPA Tests - Test 1: Basic CPA Calculation', () => {
    it('should pay CPA for new player with first deposit', async () => {
      const deal = {
        id: 'deal-cpa-001',
        dealType: DealType.CPA,
        cpaAmount: 100,
        cpaQualifyingDeposit: 20,
        revSharePercentage: null,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-001',
        affiliateId: 'aff-001',
        playerId: 'new-player-001',
        period: '2024-01',
        activity: {
          playerId: 'new-player-001',
          grossRevenue: 500,
          netRevenue: 400,
          deposits: 50,
          withdrawals: 0,
          bonusCosts: 10,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 2000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null); // No existing CPA

      const result = await service.calculate(context);

      expect(result.amount).toBe(100);
      expect(result.type).toBe('CPA');
    });

    it('should pay higher CPA amount of $150', async () => {
      const deal = {
        id: 'deal-cpa-002',
        dealType: DealType.CPA,
        cpaAmount: 150,
        cpaQualifyingDeposit: 20,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-002',
        affiliateId: 'aff-002',
        playerId: 'new-player-002',
        period: '2024-01',
        activity: {
          playerId: 'new-player-002',
          grossRevenue: 800,
          netRevenue: 650,
          deposits: 100,
          withdrawals: 0,
          bonusCosts: 20,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 3000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(150);
      expect(result.type).toBe('CPA');
    });

    it('should pay premium CPA amount of $200', async () => {
      const deal = {
        id: 'deal-cpa-003',
        dealType: DealType.CPA,
        cpaAmount: 200,
        cpaQualifyingDeposit: 50,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-003',
        affiliateId: 'aff-premium',
        playerId: 'new-player-003',
        period: '2024-01',
        activity: {
          playerId: 'new-player-003',
          grossRevenue: 1000,
          netRevenue: 850,
          deposits: 200,
          withdrawals: 0,
          bonusCosts: 30,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 5000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      expect(result.amount).toBe(200);
      expect(result.type).toBe('CPA');
    });
  });

  describe('CPA Tests - Test 2: CPA Eligibility Validation', () => {
    it('should not pay CPA for existing player', async () => {
      const deal = {
        id: 'deal-cpa-001',
        dealType: DealType.CPA,
        cpaAmount: 100,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-001',
        affiliateId: 'aff-001',
        playerId: 'existing-player',
        period: '2024-01',
        activity: {
          playerId: 'existing-player',
          grossRevenue: 500,
          netRevenue: 400,
          deposits: 50,
          withdrawals: 0,
          bonusCosts: 10,
          productBreakdown: [],
          isNewPlayer: false, // Existing player
          isHighRoller: false,
          totalBets: 2000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      expect(result.amount).toBe(0);
      expect(result.type).toBe('NOT_ELIGIBLE_CPA');
    });

    it('should not pay CPA for new player without deposit', async () => {
      const deal = {
        id: 'deal-cpa-001',
        dealType: DealType.CPA,
        cpaAmount: 100,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-001',
        affiliateId: 'aff-001',
        playerId: 'new-player-no-deposit',
        period: '2024-01',
        activity: {
          playerId: 'new-player-no-deposit',
          grossRevenue: 0,
          netRevenue: 0,
          deposits: 0, // No deposit
          withdrawals: 0,
          bonusCosts: 0,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 0,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      expect(result.amount).toBe(0);
      expect(result.type).toBe('NOT_ELIGIBLE_CPA');
    });

    it('should not pay CPA twice for same player', async () => {
      const deal = {
        id: 'deal-cpa-001',
        dealType: DealType.CPA,
        cpaAmount: 100,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-cpa-001',
        affiliateId: 'aff-001',
        playerId: 'player-already-paid',
        period: '2024-02',
        activity: {
          playerId: 'player-already-paid',
          grossRevenue: 500,
          netRevenue: 400,
          deposits: 50,
          withdrawals: 0,
          bonusCosts: 10,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 2000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue({
        id: 'existing-cpa',
        playerId: 'player-already-paid',
        affiliateId: 'aff-001',
        commissionType: 'CPA',
      } as any); // CPA already paid

      const result = await service.calculate(context);

      expect(result.amount).toBe(0);
      expect(result.type).toBe('CPA_ALREADY_PAID');
    });
  });

  describe('Hybrid Tests - Test 3: Basic Hybrid Calculation', () => {
    it('should calculate hybrid (CPA + RevShare) for new player', async () => {
      const deal = {
        id: 'deal-hybrid-001',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 100,
          revSharePercentage: 25,
        },
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-hybrid-001',
        affiliateId: 'aff-001',
        playerId: 'new-player-hybrid',
        period: '2024-01',
        activity: {
          playerId: 'new-player-hybrid',
          grossRevenue: 2000,
          netRevenue: 1600,
          deposits: 100,
          withdrawals: 0,
          bonusCosts: 50,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 8000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // CPA: 100
      // RevShare: 1600 * 0.25 = 400
      // Total: 500
      expect(result.amount).toBe(500);
      expect(result.type).toBe('HYBRID');
      expect(result.productBreakdown.cpa).toBe(100);
      expect(result.productBreakdown.revShare).toBe(400);
    });

    it('should calculate hybrid with higher CPA ($150) and 30% RevShare', async () => {
      const deal = {
        id: 'deal-hybrid-002',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 150,
          revSharePercentage: 30,
        },
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-hybrid-002',
        affiliateId: 'aff-002',
        playerId: 'new-player-hybrid-2',
        period: '2024-01',
        activity: {
          playerId: 'new-player-hybrid-2',
          grossRevenue: 3000,
          netRevenue: 2400,
          deposits: 150,
          withdrawals: 0,
          bonusCosts: 80,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 12000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // CPA: 150
      // RevShare: 2400 * 0.30 = 720
      // Total: 870
      expect(result.amount).toBe(870);
      expect(result.productBreakdown.cpa).toBe(150);
      expect(result.productBreakdown.revShare).toBe(720);
    });

    it('should calculate hybrid only RevShare for existing player', async () => {
      const deal = {
        id: 'deal-hybrid-003',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 100,
          revSharePercentage: 25,
        },
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-hybrid-003',
        affiliateId: 'aff-003',
        playerId: 'existing-player-hybrid',
        period: '2024-01',
        activity: {
          playerId: 'existing-player-hybrid',
          grossRevenue: 2000,
          netRevenue: 1600,
          deposits: 100,
          withdrawals: 50,
          bonusCosts: 50,
          productBreakdown: [],
          isNewPlayer: false, // Existing player
          isHighRoller: false,
          totalBets: 8000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      // CPA: 0 (not new player)
      // RevShare: 1600 * 0.25 = 400
      // Total: 400
      expect(result.amount).toBe(400);
      expect(result.productBreakdown.cpa).toBe(0);
      expect(result.productBreakdown.revShare).toBe(400);
    });
  });

  describe('Hybrid Tests - Test 4: Hybrid CPA One-time Payment', () => {
    it('should pay CPA only once, then continue RevShare', async () => {
      const deal = {
        id: 'deal-hybrid-001',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 100,
          revSharePercentage: 25,
        },
        highRollerExclusion: false,
      };

      // Month 1: New player
      const context1 = {
        dealId: 'deal-hybrid-001',
        affiliateId: 'aff-001',
        playerId: 'player-recurring',
        period: '2024-01',
        activity: {
          playerId: 'player-recurring',
          grossRevenue: 2000,
          netRevenue: 1600,
          deposits: 100,
          withdrawals: 0,
          bonusCosts: 50,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 8000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result1 = await service.calculate(context1);
      expect(result1.amount).toBe(500); // CPA 100 + RevShare 400

      // Month 2: Existing player (CPA already paid)
      const context2 = {
        ...context1,
        period: '2024-02',
        activity: {
          ...context1.activity,
          grossRevenue: 2500,
          netRevenue: 2000,
          deposits: 150,
        },
      };

      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue({
        id: 'existing-hybrid',
        playerId: 'player-recurring',
        affiliateId: 'aff-001',
        commissionType: 'HYBRID',
      } as any);

      const result2 = await service.calculate(context2);
      // Only RevShare: 2000 * 0.25 = 500
      expect(result2.productBreakdown.cpa).toBe(0);
      expect(result2.productBreakdown.revShare).toBe(500);
    });
  });

  describe('Hybrid Tests - Test 5: Hybrid with Different Revenue Levels', () => {
    it('should calculate hybrid for low revenue player', async () => {
      const deal = {
        id: 'deal-hybrid-low',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 50,
          revSharePercentage: 20,
        },
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-hybrid-low',
        affiliateId: 'aff-001',
        playerId: 'low-revenue-player',
        period: '2024-01',
        activity: {
          playerId: 'low-revenue-player',
          grossRevenue: 500,
          netRevenue: 400,
          deposits: 25,
          withdrawals: 0,
          bonusCosts: 10,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 2000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // CPA: 50
      // RevShare: 400 * 0.20 = 80
      // Total: 130
      expect(result.amount).toBe(130);
    });

    it('should calculate hybrid for high revenue player', async () => {
      const deal = {
        id: 'deal-hybrid-high',
        dealType: DealType.HYBRID,
        hybridConfig: {
          cpaEnabled: true,
          cpaAmount: 200,
          revSharePercentage: 35,
        },
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-hybrid-high',
        affiliateId: 'aff-premium',
        playerId: 'high-revenue-player',
        period: '2024-01',
        activity: {
          playerId: 'high-revenue-player',
          grossRevenue: 15000,
          netRevenue: 12000,
          deposits: 5000,
          withdrawals: 1000,
          bonusCosts: 500,
          productBreakdown: [],
          isNewPlayer: true,
          isHighRoller: false,
          totalBets: 60000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);
      jest.spyOn(prisma.commission, 'findFirst').mockResolvedValue(null);

      const result = await service.calculate(context);

      // CPA: 200
      // RevShare: 12000 * 0.35 = 4200
      // Total: 4400
      expect(result.amount).toBe(4400);
      expect(result.productBreakdown.cpa).toBe(200);
      expect(result.productBreakdown.revShare).toBe(4200);
    });
  });

  describe('Turnover Tests - Test 6: Turnover Commission Calculation', () => {
    it('should calculate 1% turnover commission correctly', async () => {
      const deal = {
        id: 'deal-turnover-001',
        dealType: DealType.TURNOVER,
        turnoverPercentage: 1.0,
        productRates: null,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-turnover-001',
        affiliateId: 'aff-001',
        playerId: 'player-001',
        period: '2024-01',
        activity: {
          playerId: 'player-001',
          grossRevenue: 5000,
          netRevenue: 4000,
          deposits: 2000,
          withdrawals: 500,
          bonusCosts: 200,
          productBreakdown: [],
          isNewPlayer: false,
          isHighRoller: false,
          totalBets: 100000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      // 100000 * 0.01 = 1000
      expect(result.amount).toBe(1000);
      expect(result.type).toBe('TURNOVER');
      expect(result.rate).toBe(1.0);
    });

    it('should calculate 0.5% turnover commission for high volume', async () => {
      const deal = {
        id: 'deal-turnover-002',
        dealType: DealType.TURNOVER,
        turnoverPercentage: 0.5,
        productRates: null,
        highRollerExclusion: false,
      };

      const context = {
        dealId: 'deal-turnover-002',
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
          totalBets: 500000,
        },
      };

      jest.spyOn(prisma.commissionDeal, 'findUnique').mockResolvedValue(deal as any);

      const result = await service.calculate(context);

      // 500000 * 0.005 = 2500
      expect(result.amount).toBe(2500);
      expect(result.rate).toBe(0.5);
    });
  });
});
