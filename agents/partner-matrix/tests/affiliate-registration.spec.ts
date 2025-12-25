import { Test, TestingModule } from '@nestjs/testing';
import { AffiliateService } from '../src/modules/affiliate/affiliate.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { ConflictException, BadRequestException } from '@nestjs/common';
import { AffiliateType, AffiliateStatus } from '@prisma/client';

describe('Affiliate Registration Tests', () => {
  let service: AffiliateService;
  let prisma: PrismaService;

  const TEST_TENANT_ID = 'test-tenant-001';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AffiliateService,
        {
          provide: PrismaService,
          useValue: {
            affiliate: {
              create: jest.fn(),
              findMany: jest.fn(),
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              update: jest.fn(),
              count: jest.fn(),
            },
          },
        },
      ],
    }).compile();

    service = module.get<AffiliateService>(AffiliateService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Test 1: Basic Affiliate Registration', () => {
    it('should successfully register a new affiliate with valid data', async () => {
      const createDto = {
        companyName: 'Test Gaming Partners',
        contactEmail: 'partners@testgaming.com',
        contactPhone: '+1234567890',
        website: 'https://testgaming.com',
        type: AffiliateType.AFFILIATE,
        password: 'SecurePass123!',
        defaultCurrency: 'USD',
      };

      const mockAffiliate = {
        id: 'aff-001',
        tenantId: TEST_TENANT_ID,
        code: 'AFFTEST001',
        ...createDto,
        passwordHash: 'hashed-password',
        apiKey: 'test-api-key-123',
        status: AffiliateStatus.PENDING,
        kycStatus: 'NOT_STARTED',
        tierLevel: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        activatedAt: null,
        parentId: null,
        defaultCurrency: 'USD',
        timezone: 'UTC',
        language: 'en',
        metadata: null,
        tags: null,
        parent: null,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockAffiliate as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result).toBeDefined();
      expect(result.companyName).toBe(createDto.companyName);
      expect(result.contactEmail).toBe(createDto.contactEmail);
      expect(result.status).toBe(AffiliateStatus.PENDING);
      expect(result.tierLevel).toBe(1);
      expect(result.code).toMatch(/^AFF/);
      expect(result).not.toHaveProperty('passwordHash');
      expect(prisma.affiliate.create).toHaveBeenCalledTimes(1);
    });

    it('should reject registration with duplicate email in same tenant', async () => {
      const createDto = {
        companyName: 'Duplicate Test',
        contactEmail: 'existing@partner.com',
        type: AffiliateType.AFFILIATE,
        password: 'password123',
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue({
        id: 'existing-001',
        contactEmail: 'existing@partner.com',
        tenantId: TEST_TENANT_ID,
      } as any);

      await expect(service.create(TEST_TENANT_ID, createDto)).rejects.toThrow(
        ConflictException,
      );
      expect(prisma.affiliate.create).not.toHaveBeenCalled();
    });

    it('should reject registration without tenant ID', async () => {
      const createDto = {
        companyName: 'Test Company',
        contactEmail: 'test@company.com',
        type: AffiliateType.AFFILIATE,
        password: 'password123',
      };

      await expect(service.create('', createDto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should generate unique API key upon registration', async () => {
      const createDto = {
        companyName: 'API Test Partner',
        contactEmail: 'api@testpartner.com',
        type: AffiliateType.AFFILIATE,
        password: 'password123',
      };

      const mockAffiliate = {
        id: 'aff-002',
        apiKey: 'unique-api-key-xyz789',
        tenantId: TEST_TENANT_ID,
        ...createDto,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockAffiliate as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result.apiKey).toBeDefined();
      expect(result.apiKey).toHaveLength(32);
    });
  });

  describe('Test 2: Agent Registration with Parent', () => {
    it('should register agent with valid parent affiliate', async () => {
      const parentId = 'parent-aff-001';
      const createDto = {
        companyName: 'Sub Agent Company',
        contactEmail: 'subagent@test.com',
        type: AffiliateType.AGENT,
        password: 'password123',
        parentId,
      };

      const mockParent = {
        id: parentId,
        tenantId: TEST_TENANT_ID,
        tierLevel: 1,
        code: 'PARENT001',
      };

      const mockAgent = {
        id: 'agent-001',
        tenantId: TEST_TENANT_ID,
        ...createDto,
        tierLevel: 2,
        parent: mockParent,
      };

      jest.spyOn(prisma.affiliate, 'findFirst')
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(mockParent as any) // Parent validation
        .mockResolvedValueOnce(mockParent as any); // Tier level calculation

      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockAgent as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result).toBeDefined();
      expect(result.parentId).toBe(parentId);
      expect(result.tierLevel).toBe(2);
    });

    it('should reject registration with invalid parent ID', async () => {
      const createDto = {
        companyName: 'Invalid Parent Test',
        contactEmail: 'invalid@test.com',
        type: AffiliateType.AGENT,
        password: 'password123',
        parentId: 'non-existent-parent',
      };

      jest.spyOn(prisma.affiliate, 'findFirst')
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(null); // Parent not found

      await expect(service.create(TEST_TENANT_ID, createDto)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject registration with parent from different tenant', async () => {
      const createDto = {
        companyName: 'Cross Tenant Test',
        contactEmail: 'crosstenant@test.com',
        type: AffiliateType.AGENT,
        password: 'password123',
        parentId: 'other-tenant-parent',
      };

      jest.spyOn(prisma.affiliate, 'findFirst')
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(null); // Parent in different tenant

      await expect(service.create(TEST_TENANT_ID, createDto)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('Test 3: Multi-tier Hierarchy Registration', () => {
    it('should register master agent at tier 1', async () => {
      const createDto = {
        companyName: 'Master Agent Corp',
        contactEmail: 'master@agent.com',
        type: AffiliateType.MASTER_AGENT,
        password: 'password123',
      };

      const mockMasterAgent = {
        id: 'master-001',
        tenantId: TEST_TENANT_ID,
        ...createDto,
        tierLevel: 1,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockMasterAgent as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result.tierLevel).toBe(1);
      expect(result.type).toBe(AffiliateType.MASTER_AGENT);
    });

    it('should correctly calculate tier levels in deep hierarchy', async () => {
      // Tier 1 (Master Agent)
      const tier1Parent = { id: 'tier1', tierLevel: 1, tenantId: TEST_TENANT_ID };

      // Tier 2 (Agent under Master)
      const tier2Parent = { id: 'tier2', tierLevel: 2, tenantId: TEST_TENANT_ID };

      // Creating Tier 3 (Sub-agent)
      const createDto = {
        companyName: 'Tier 3 Sub Agent',
        contactEmail: 'tier3@test.com',
        type: AffiliateType.AGENT,
        password: 'password123',
        parentId: 'tier2',
      };

      const mockTier3 = {
        id: 'tier3',
        tenantId: TEST_TENANT_ID,
        ...createDto,
        tierLevel: 3,
      };

      jest.spyOn(prisma.affiliate, 'findFirst')
        .mockResolvedValueOnce(null) // Email check
        .mockResolvedValueOnce(tier2Parent as any) // Parent validation
        .mockResolvedValueOnce(tier2Parent as any); // Tier calculation

      jest.spyOn(prisma.affiliate, 'create').mockResolvedValue(mockTier3 as any);

      const result = await service.create(TEST_TENANT_ID, createDto);

      expect(result.tierLevel).toBe(3);
    });
  });

  describe('Test 4: Affiliate Activation and Status Management', () => {
    it('should activate pending affiliate', async () => {
      const affiliateId = 'aff-pending-001';

      const mockAffiliate = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        status: AffiliateStatus.PENDING,
      };

      const mockActivated = {
        ...mockAffiliate,
        status: AffiliateStatus.ACTIVE,
        activatedAt: new Date(),
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(prisma.affiliate, 'update').mockResolvedValue(mockActivated as any);

      const result = await service.activate(TEST_TENANT_ID, affiliateId);

      expect(result.status).toBe(AffiliateStatus.ACTIVE);
      expect(result.activatedAt).toBeDefined();
    });

    it('should suspend active affiliate', async () => {
      const affiliateId = 'aff-active-001';

      const mockAffiliate = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        status: AffiliateStatus.ACTIVE,
      };

      const mockSuspended = {
        ...mockAffiliate,
        status: AffiliateStatus.SUSPENDED,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(prisma.affiliate, 'update').mockResolvedValue(mockSuspended as any);

      const result = await service.suspend(TEST_TENANT_ID, affiliateId, 'Suspicious activity');

      expect(result.status).toBe(AffiliateStatus.SUSPENDED);
    });

    it('should terminate affiliate with reason', async () => {
      const affiliateId = 'aff-term-001';

      const mockAffiliate = {
        id: affiliateId,
        tenantId: TEST_TENANT_ID,
        status: AffiliateStatus.ACTIVE,
      };

      const mockTerminated = {
        ...mockAffiliate,
        status: AffiliateStatus.TERMINATED,
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(prisma.affiliate, 'update').mockResolvedValue(mockTerminated as any);

      const result = await service.terminate(TEST_TENANT_ID, affiliateId, 'Contract violation');

      expect(result.status).toBe(AffiliateStatus.TERMINATED);
    });
  });

  describe('Test 5: Tenant Isolation', () => {
    it('should not allow access to affiliates from different tenant', async () => {
      const affiliateId = 'other-tenant-aff';

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);

      await expect(
        service.findOne(TEST_TENANT_ID, affiliateId),
      ).rejects.toThrow();
    });

    it('should only list affiliates within same tenant', async () => {
      const mockAffiliates = [
        { id: 'aff1', tenantId: TEST_TENANT_ID, companyName: 'Company 1' },
        { id: 'aff2', tenantId: TEST_TENANT_ID, companyName: 'Company 2' },
      ];

      jest.spyOn(prisma.affiliate, 'findMany').mockResolvedValue(mockAffiliates as any);

      const result = await service.findAll(TEST_TENANT_ID);

      expect(result).toHaveLength(2);
      expect(result.every(aff => aff.tenantId === TEST_TENANT_ID)).toBe(true);
    });
  });
});
