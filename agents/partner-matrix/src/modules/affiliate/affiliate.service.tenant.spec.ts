import { Test, TestingModule } from '@nestjs/testing';
import { AffiliateService } from './affiliate.service';
import { PrismaService } from '../../prisma/prisma.service';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';

/**
 * Multi-Tenant Isolation Tests for AffiliateService
 *
 * These tests validate:
 * 1. Cross-tenant access prevention
 * 2. Tenant ID requirement enforcement
 * 3. Data isolation between tenants
 * 4. Tenant boundary security
 */
describe('AffiliateService - Tenant Isolation', () => {
  let service: AffiliateService;
  let prisma: PrismaService;

  // Test tenant IDs
  const TENANT_A = 'tenant-a-uuid';
  const TENANT_B = 'tenant-b-uuid';

  // Mock affiliates for different tenants
  const mockAffiliateTenantA = {
    id: 'affiliate-1',
    tenantId: TENANT_A,
    code: 'AFFA001',
    companyName: 'Tenant A Company',
    contactEmail: 'affiliate@tenanta.com',
    status: 'ACTIVE',
    type: 'AFFILIATE',
    tierLevel: 1,
    passwordHash: 'hashed',
    apiKey: 'api-key-a',
    parentId: null,
  };

  const mockAffiliateTenantB = {
    id: 'affiliate-2',
    tenantId: TENANT_B,
    code: 'AFFB001',
    companyName: 'Tenant B Company',
    contactEmail: 'affiliate@tenantb.com',
    status: 'ACTIVE',
    type: 'AFFILIATE',
    tierLevel: 1,
    passwordHash: 'hashed',
    apiKey: 'api-key-b',
    parentId: null,
  };

  const mockPrismaService = {
    affiliate: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AffiliateService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
      ],
    }).compile();

    service = module.get<AffiliateService>(AffiliateService);
    prisma = module.get<PrismaService>(PrismaService);

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('Tenant ID Requirement', () => {
    it('should reject create without tenantId', async () => {
      const createDto = {
        companyName: 'Test Company',
        contactEmail: 'test@example.com',
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      await expect(service.create('', createDto)).rejects.toThrow(BadRequestException);
      await expect(service.create(null as any, createDto)).rejects.toThrow(BadRequestException);
      await expect(service.create(undefined as any, createDto)).rejects.toThrow(BadRequestException);
    });

    it('should reject findAll without tenantId', async () => {
      await expect(service.findAll('')).rejects.toThrow(BadRequestException);
      await expect(service.findAll(null as any)).rejects.toThrow(BadRequestException);
      await expect(service.findAll(undefined as any)).rejects.toThrow(BadRequestException);
    });

    it('should reject findOne without tenantId', async () => {
      await expect(service.findOne('', 'affiliate-1')).rejects.toThrow(BadRequestException);
      await expect(service.findOne(null as any, 'affiliate-1')).rejects.toThrow(BadRequestException);
    });

    it('should reject update without tenantId', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.update('', 'affiliate-1', { companyName: 'New Name' }))
        .rejects.toThrow(BadRequestException);
    });

    it('should reject activate without tenantId', async () => {
      await expect(service.activate('', 'affiliate-1')).rejects.toThrow(BadRequestException);
    });

    it('should reject suspend without tenantId', async () => {
      await expect(service.suspend('', 'affiliate-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('Cross-Tenant Access Prevention', () => {
    it('should not return affiliate from different tenant in findOne', async () => {
      // Tenant A affiliate exists
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null); // No match with wrong tenant

      // Try to access Tenant A affiliate from Tenant B
      await expect(service.findOne(TENANT_B, mockAffiliateTenantA.id))
        .rejects.toThrow(NotFoundException);

      // Verify query included tenant filter
      expect(mockPrismaService.affiliate.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: mockAffiliateTenantA.id,
            tenantId: TENANT_B,
          }),
        })
      );
    });

    it('should only return affiliates from requested tenant in findAll', async () => {
      const tenantAAffiliates = [mockAffiliateTenantA];
      mockPrismaService.affiliate.findMany.mockResolvedValue(tenantAAffiliates);

      const result = await service.findAll(TENANT_A);

      // Verify tenant filter was applied
      expect(mockPrismaService.affiliate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TENANT_A,
          }),
        })
      );

      expect(result).toEqual(tenantAAffiliates);
    });

    it('should prevent update of affiliate from different tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.update(TENANT_B, mockAffiliateTenantA.id, { companyName: 'Hacked' }))
        .rejects.toThrow(NotFoundException);

      // Update should never be called
      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });

    it('should prevent activation of affiliate from different tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.activate(TENANT_B, mockAffiliateTenantA.id))
        .rejects.toThrow(NotFoundException);

      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });

    it('should prevent suspension of affiliate from different tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.suspend(TENANT_B, mockAffiliateTenantA.id, 'Malicious'))
        .rejects.toThrow(NotFoundException);

      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });

    it('should prevent termination of affiliate from different tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.terminate(TENANT_B, mockAffiliateTenantA.id, 'Malicious'))
        .rejects.toThrow(NotFoundException);

      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });

    it('should prevent API key regeneration for affiliate from different tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      await expect(service.regenerateApiKey(TENANT_B, mockAffiliateTenantA.id))
        .rejects.toThrow(NotFoundException);

      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });
  });

  describe('Tenant Data Isolation in Create', () => {
    it('should create affiliate with correct tenantId', async () => {
      const createDto = {
        companyName: 'New Company',
        contactEmail: 'new@tenanta.com',
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      mockPrismaService.affiliate.findFirst.mockResolvedValue(null); // No existing
      mockPrismaService.affiliate.create.mockResolvedValue({
        ...createDto,
        id: 'new-affiliate',
        tenantId: TENANT_A,
        code: 'AFFNEW01',
        status: 'PENDING',
        passwordHash: 'hashed',
      });

      await service.create(TENANT_A, createDto);

      expect(mockPrismaService.affiliate.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            tenantId: TENANT_A,
          }),
        })
      );
    });

    it('should allow same email in different tenants', async () => {
      const email = 'shared@example.com';
      const createDto = {
        companyName: 'Tenant B Company',
        contactEmail: email,
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      // Email exists in Tenant A but not in Tenant B
      mockPrismaService.affiliate.findFirst.mockImplementation(async ({ where }) => {
        if (where.tenantId === TENANT_B && where.contactEmail === email) {
          return null; // Not found in Tenant B
        }
        return null;
      });

      mockPrismaService.affiliate.create.mockResolvedValue({
        ...createDto,
        id: 'new-affiliate-b',
        tenantId: TENANT_B,
        code: 'AFFB002',
        status: 'PENDING',
        passwordHash: 'hashed',
      });

      // Should succeed - same email allowed in different tenant
      const result = await service.create(TENANT_B, createDto);
      expect(result).toBeDefined();
      expect(mockPrismaService.affiliate.create).toHaveBeenCalled();
    });

    it('should reject duplicate email within same tenant', async () => {
      const createDto = {
        companyName: 'Duplicate Company',
        contactEmail: mockAffiliateTenantA.contactEmail,
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      // Email already exists in Tenant A
      mockPrismaService.affiliate.findFirst.mockResolvedValue(mockAffiliateTenantA);

      await expect(service.create(TENANT_A, createDto))
        .rejects.toThrow(ConflictException);

      expect(mockPrismaService.affiliate.create).not.toHaveBeenCalled();
    });

    it('should allow same affiliate code in different tenants', async () => {
      // Mock that code doesn't exist in the new tenant
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);
      mockPrismaService.affiliate.create.mockResolvedValue({
        id: 'new-affiliate',
        tenantId: TENANT_B,
        code: 'AFFA001', // Same code as Tenant A affiliate
        companyName: 'New Company',
        contactEmail: 'new@tenantb.com',
        status: 'PENDING',
        passwordHash: 'hashed',
      });

      const createDto = {
        companyName: 'New Company',
        contactEmail: 'new@tenantb.com',
        type: 'AFFILIATE' as any,
        password: 'password123',
      };

      // Should succeed - codes are unique per tenant, not globally
      const result = await service.create(TENANT_B, createDto);
      expect(result).toBeDefined();
    });
  });

  describe('Parent Affiliate Tenant Validation', () => {
    it('should reject parent from different tenant', async () => {
      const createDto = {
        companyName: 'Child Company',
        contactEmail: 'child@tenantb.com',
        type: 'AGENT' as any,
        password: 'password123',
        parentId: mockAffiliateTenantA.id, // Parent is in Tenant A
      };

      // Email check passes
      mockPrismaService.affiliate.findFirst.mockImplementation(async ({ where }) => {
        if (where.contactEmail) return null;
        // Parent lookup - not found in Tenant B
        if (where.id === mockAffiliateTenantA.id && where.tenantId === TENANT_B) {
          return null;
        }
        return null;
      });

      await expect(service.create(TENANT_B, createDto))
        .rejects.toThrow(BadRequestException);

      expect(mockPrismaService.affiliate.create).not.toHaveBeenCalled();
    });

    it('should accept parent from same tenant', async () => {
      const parentAffiliate = {
        ...mockAffiliateTenantA,
        id: 'parent-affiliate',
      };

      const createDto = {
        companyName: 'Child Company',
        contactEmail: 'child@tenanta.com',
        type: 'AGENT' as any,
        password: 'password123',
        parentId: parentAffiliate.id,
      };

      mockPrismaService.affiliate.findFirst.mockImplementation(async ({ where }) => {
        // Email check
        if (where.contactEmail) return null;
        // Parent lookup in same tenant
        if (where.id === parentAffiliate.id && where.tenantId === TENANT_A) {
          return parentAffiliate;
        }
        return null;
      });

      mockPrismaService.affiliate.create.mockResolvedValue({
        ...createDto,
        id: 'child-affiliate',
        tenantId: TENANT_A,
        code: 'AFFA002',
        status: 'PENDING',
        passwordHash: 'hashed',
        tierLevel: 2,
      });

      const result = await service.create(TENANT_A, createDto);
      expect(result).toBeDefined();
    });

    it('should reject changing parent to affiliate from different tenant', async () => {
      // Existing affiliate in Tenant A
      mockPrismaService.affiliate.findFirst.mockImplementation(async ({ where }) => {
        // FindOne validation - affiliate exists in Tenant A
        if (where.id === mockAffiliateTenantA.id && where.tenantId === TENANT_A) {
          return mockAffiliateTenantA;
        }
        // Parent lookup - Tenant B affiliate not found in Tenant A
        if (where.id === mockAffiliateTenantB.id && where.tenantId === TENANT_A) {
          return null;
        }
        return null;
      });

      await expect(service.update(TENANT_A, mockAffiliateTenantA.id, {
        parentId: mockAffiliateTenantB.id, // Try to set parent from different tenant
      })).rejects.toThrow(BadRequestException);

      expect(mockPrismaService.affiliate.update).not.toHaveBeenCalled();
    });
  });

  describe('Tenant Boundary in Lookup Methods', () => {
    it('findByEmail should filter by tenant', async () => {
      mockPrismaService.affiliate.findFirst.mockResolvedValue(mockAffiliateTenantA);

      await service.findByEmail(TENANT_A, 'affiliate@tenanta.com');

      expect(mockPrismaService.affiliate.findFirst).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_A,
          contactEmail: 'affiliate@tenanta.com',
        },
      });
    });

    it('findByEmail should not return affiliate from different tenant', async () => {
      // Affiliate exists in Tenant A, lookup in Tenant B
      mockPrismaService.affiliate.findFirst.mockResolvedValue(null);

      const result = await service.findByEmail(TENANT_B, mockAffiliateTenantA.contactEmail);

      expect(result).toBeNull();
      expect(mockPrismaService.affiliate.findFirst).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_B,
          contactEmail: mockAffiliateTenantA.contactEmail,
        },
      });
    });
  });

  describe('Update Tenant Modification Prevention', () => {
    it('should strip tenantId from update data', async () => {
      // Mock findOne to return the affiliate
      mockPrismaService.affiliate.findFirst.mockResolvedValue({
        ...mockAffiliateTenantA,
        parent: null,
        children: [],
        deals: [],
        agentCredit: null,
        _count: { attributions: 0, commissions: 0, clicks: 0 },
      });

      mockPrismaService.affiliate.update.mockResolvedValue({
        ...mockAffiliateTenantA,
        companyName: 'Updated Name',
      });

      await service.update(TENANT_A, mockAffiliateTenantA.id, {
        companyName: 'Updated Name',
        tenantId: TENANT_B, // Attempt to change tenant
      } as any);

      // Verify tenantId was NOT included in update
      expect(mockPrismaService.affiliate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.not.objectContaining({
            tenantId: expect.anything(),
          }),
        })
      );
    });
  });

  describe('Filter Application with Tenant', () => {
    it('should apply all filters while maintaining tenant isolation', async () => {
      mockPrismaService.affiliate.findMany.mockResolvedValue([]);

      await service.findAll(TENANT_A, {
        status: 'ACTIVE',
        type: 'AFFILIATE',
        search: 'test',
      });

      expect(mockPrismaService.affiliate.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TENANT_A,
            status: 'ACTIVE',
            type: 'AFFILIATE',
            OR: expect.arrayContaining([
              expect.objectContaining({ companyName: expect.anything() }),
            ]),
          }),
        })
      );
    });
  });
});
