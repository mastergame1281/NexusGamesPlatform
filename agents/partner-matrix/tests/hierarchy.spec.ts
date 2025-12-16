import { Test, TestingModule } from '@nestjs/testing';
import { HierarchyService } from '../src/modules/affiliate/hierarchy.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';

describe('Affiliate Hierarchy Tests', () => {
  let service: HierarchyService;
  let prisma: PrismaService;

  const TEST_TENANT_ID = 'test-tenant-001';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HierarchyService,
        {
          provide: PrismaService,
          useValue: {
            affiliate: {
              findFirst: jest.fn(),
              findMany: jest.fn(),
              findUnique: jest.fn(),
              count: jest.fn(),
            },
            playerAttribution: {
              findFirst: jest.fn(),
              count: jest.fn(),
            },
            commission: {
              aggregate: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<HierarchyService>(HierarchyService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Test 1: Get Hierarchy Tree', () => {
    it('should retrieve complete hierarchy for affiliate', async () => {
      const affiliateId = 'aff-master-001';

      const mockAffiliate = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        code: 'MASTER001',
        companyName: 'Master Affiliate',
        type: 'MASTER_AGENT',
        tierLevel: 1,
        parent: null,
        children: [
          {
            id: 'aff-child-001',
            tenantId: TEST_TENANT_ID,
            code: 'CHILD001',
            companyName: 'Child 1',
            _count: { children: 2, attributions: 10 },
          },
          {
            id: 'aff-child-002',
            tenantId: TEST_TENANT_ID,
            code: 'CHILD002',
            companyName: 'Child 2',
            _count: { children: 0, attributions: 5 },
          },
        ],
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);

      const result = await service.getHierarchy(TEST_TENANT_ID, affiliateId);

      expect(result).toBeDefined();
      expect(result.children).toHaveLength(2);
      expect(result.children.every(c => c.tenantId === TEST_TENANT_ID)).toBe(true);
    });

    it('should reject hierarchy request without tenant ID', async () => {
      await expect(
        service.getHierarchy('', 'aff-001'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject hierarchy request for non-existent affiliate', async () => {
      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);

      await expect(
        service.getHierarchy(TEST_TENANT_ID, 'non-existent'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Test 2: Get Upline Chain', () => {
    it('should retrieve complete upline chain', async () => {
      const affiliateId = 'tier3-affiliate';

      // Mock tier 3 affiliate
      const tier3 = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        code: 'TIER3',
        tierLevel: 3,
        parent: {
          id: 'tier2-affiliate',
          code: 'TIER2',
          companyName: 'Tier 2 Agent',
          type: 'AGENT',
          tierLevel: 2,
          tenantId: TEST_TENANT_ID,
        },
      };

      // Mock tier 2 affiliate
      const tier2 = {
        id: 'tier2-affiliate',
        tenantId: TEST_TENANT_ID,
        code: 'TIER2',
        tierLevel: 2,
        parent: {
          id: 'tier1-affiliate',
          code: 'TIER1',
          companyName: 'Master Agent',
          type: 'MASTER_AGENT',
          tierLevel: 1,
          tenantId: TEST_TENANT_ID,
        },
      };

      // Mock tier 1 affiliate (no parent)
      const tier1 = {
        id: 'tier1-affiliate',
        tenantId: TEST_TENANT_ID,
        code: 'TIER1',
        tierLevel: 1,
        parent: null,
      };

      jest.spyOn(prisma.affiliate, 'findFirst')
        .mockResolvedValueOnce(tier3 as any) // Initial affiliate
        .mockResolvedValueOnce(tier2 as any) // Parent tier 2
        .mockResolvedValueOnce(tier1 as any); // Parent tier 1

      const result = await service.getUpline(TEST_TENANT_ID, affiliateId);

      expect(result).toHaveLength(2);
      expect(result[0].code).toBe('TIER2');
      expect(result[1].code).toBe('TIER1');
      expect(result[0].tierLevel).toBe(2);
      expect(result[1].tierLevel).toBe(1);
    });

    it('should return empty array for top-level affiliate', async () => {
      const topLevelAffiliate = {
        id: 'master-001',
        tenantId: TEST_TENANT_ID,
        code: 'MASTER001',
        tierLevel: 1,
        parent: null,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(topLevelAffiliate as any);

      const result = await service.getUpline(TEST_TENANT_ID, 'master-001');

      expect(result).toHaveLength(0);
    });

    it('should stop upline chain at tenant boundary', async () => {
      const affiliateId = 'cross-tenant-aff';

      const currentAffiliate = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        parent: {
          id: 'other-tenant-parent',
          tenantId: 'other-tenant-002', // Different tenant
          code: 'OTHER',
        },
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(currentAffiliate as any);

      const result = await service.getUpline(TEST_TENANT_ID, affiliateId);

      expect(result).toHaveLength(0); // Should stop at tenant boundary
    });
  });

  describe('Test 3: Get Downline Tree', () => {
    it('should retrieve complete downline tree with depth limit', async () => {
      const masterId = 'master-001';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: masterId,
        tenantId: TEST_TENANT_ID,
      } as any);

      // Tier 1 children
      const tier1Children = [
        { id: 'agent1', tenantId: TEST_TENANT_ID, code: 'AGENT1', _count: { children: 2, attributions: 20, commissions: 10 } },
        { id: 'agent2', tenantId: TEST_TENANT_ID, code: 'AGENT2', _count: { children: 1, attributions: 15, commissions: 8 } },
      ];

      // Tier 2 children (under agent1)
      const tier2ChildrenAgent1 = [
        { id: 'sub1', tenantId: TEST_TENANT_ID, code: 'SUB1', _count: { children: 0, attributions: 5, commissions: 3 } },
        { id: 'sub2', tenantId: TEST_TENANT_ID, code: 'SUB2', _count: { children: 0, attributions: 8, commissions: 5 } },
      ];

      // Tier 2 children (under agent2)
      const tier2ChildrenAgent2 = [
        { id: 'sub3', tenantId: TEST_TENANT_ID, code: 'SUB3', _count: { children: 0, attributions: 3, commissions: 2 } },
      ];

      jest.spyOn(prisma.affiliate, 'findMany')
        .mockResolvedValueOnce(tier1Children as any)
        .mockResolvedValueOnce(tier2ChildrenAgent1 as any)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(tier2ChildrenAgent2 as any)
        .mockResolvedValueOnce([]);

      const result = await service.getDownline(TEST_TENANT_ID, masterId, 3);

      expect(result).toHaveLength(2); // 2 direct children
      expect(result[0].children).toHaveLength(2); // agent1 has 2 children
      expect(result[1].children).toHaveLength(1); // agent2 has 1 child
    });

    it('should respect depth limit', async () => {
      const affiliateId = 'aff-001';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
      } as any);

      const children = [
        { id: 'child1', tenantId: TEST_TENANT_ID, _count: { children: 0, attributions: 5, commissions: 2 } },
      ];

      jest.spyOn(prisma.affiliate, 'findMany').mockResolvedValue(children as any);

      const result = await service.getDownline(TEST_TENANT_ID, affiliateId, 1);

      expect(result).toHaveLength(1);
      expect(result[0].children).toHaveLength(0); // Depth 1 reached
    });

    it('should only include same-tenant affiliates in downline', async () => {
      const affiliateId = 'aff-001';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
      } as any);

      const children = [
        { id: 'child1', tenantId: TEST_TENANT_ID, code: 'CHILD1' },
        { id: 'child2', tenantId: TEST_TENANT_ID, code: 'CHILD2' },
      ];

      jest.spyOn(prisma.affiliate, 'findMany').mockResolvedValue(children as any);

      await service.getDownline(TEST_TENANT_ID, affiliateId, 2);

      expect(prisma.affiliate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TEST_TENANT_ID,
          }),
        }),
      );
    });
  });

  describe('Test 4: Get Attribution Chain', () => {
    it('should retrieve player attribution chain', async () => {
      const playerId = 'player-001';

      const mockAttribution = {
        playerId,
        tenantId: TEST_TENANT_ID,
        affiliateId: 'tier3-aff',
        affiliate: {
          id: 'tier3-aff',
          code: 'TIER3',
          companyName: 'Tier 3 Affiliate',
          tierLevel: 3,
        },
      };

      const uplineChain = [
        { id: 'tier2-aff', code: 'TIER2', companyName: 'Tier 2', tierLevel: 2 },
        { id: 'tier1-aff', code: 'TIER1', companyName: 'Tier 1', tierLevel: 1 },
      ];

      jest.spyOn(prisma.playerAttribution, 'findFirst').mockResolvedValue(mockAttribution as any);
      jest.spyOn(service, 'getUpline').mockResolvedValue(uplineChain);

      const result = await service.getAttributionChain(TEST_TENANT_ID, playerId);

      expect(result).toBeDefined();
      expect(result.player).toBe(playerId);
      expect(result.directAffiliate.code).toBe('TIER3');
      expect(result.chain).toHaveLength(2);
      expect(result.fullChain).toHaveLength(3);
    });

    it('should return null for non-attributed player', async () => {
      jest.spyOn(prisma.playerAttribution, 'findFirst').mockResolvedValue(null);

      const result = await service.getAttributionChain(TEST_TENANT_ID, 'non-existent-player');

      expect(result).toBeNull();
    });
  });

  describe('Test 5: Count Total Downline', () => {
    it('should accurately count all downline affiliates', async () => {
      const masterId = 'master-001';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: masterId,
        tenantId: TEST_TENANT_ID,
      } as any);

      // 2 direct children
      const tier1 = [
        { id: 'child1', tenantId: TEST_TENANT_ID, children: [] },
        { id: 'child2', tenantId: TEST_TENANT_ID, children: [] },
      ];

      // 3 children under child1
      const tier2Child1 = [
        { id: 'sub1', tenantId: TEST_TENANT_ID, children: [] },
        { id: 'sub2', tenantId: TEST_TENANT_ID, children: [] },
        { id: 'sub3', tenantId: TEST_TENANT_ID, children: [] },
      ];

      // 1 child under child2
      const tier2Child2 = [
        { id: 'sub4', tenantId: TEST_TENANT_ID, children: [] },
      ];

      jest.spyOn(prisma.affiliate, 'findMany')
        .mockResolvedValueOnce(tier1 as any)
        .mockResolvedValueOnce(tier2Child1 as any)
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(tier2Child2 as any)
        .mockResolvedValueOnce([]);

      const result = await service.countTotalDownline(TEST_TENANT_ID, masterId);

      expect(result).toBe(6); // 2 + 3 + 1
    });
  });

  describe('Test 6: Network Statistics', () => {
    it('should calculate comprehensive network statistics', async () => {
      const affiliateId = 'master-001';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
      } as any);

      jest.spyOn(service, 'countTotalDownline').mockResolvedValue(25);
      jest.spyOn(prisma.affiliate, 'count')
        .mockResolvedValueOnce(5) // direct children
        .mockResolvedValueOnce(4); // active downline

      jest.spyOn(prisma.playerAttribution, 'count').mockResolvedValue(150);
      jest.spyOn(prisma.commission, 'aggregate').mockResolvedValue({
        _sum: {
          commissionAmount: { toString: () => '50000' },
        },
      } as any);

      const result = await service.getNetworkStats(TEST_TENANT_ID, affiliateId);

      expect(result).toEqual({
        totalDownline: 25,
        directChildren: 5,
        activeDownline: 4,
        totalPlayers: 150,
        totalRevenue: 50000,
        currency: 'USD',
      });
    });

    it('should handle network with no revenue', async () => {
      const affiliateId = 'new-master';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
      } as any);

      jest.spyOn(service, 'countTotalDownline').mockResolvedValue(0);
      jest.spyOn(prisma.affiliate, 'count').mockResolvedValue(0);
      jest.spyOn(prisma.playerAttribution, 'count').mockResolvedValue(0);
      jest.spyOn(prisma.commission, 'aggregate').mockResolvedValue({
        _sum: {
          commissionAmount: null,
        },
      } as any);

      const result = await service.getNetworkStats(TEST_TENANT_ID, affiliateId);

      expect(result.totalRevenue).toBe(0);
      expect(result.totalPlayers).toBe(0);
    });
  });
});
