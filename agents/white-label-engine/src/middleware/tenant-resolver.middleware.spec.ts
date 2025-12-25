import { Test, TestingModule } from '@nestjs/testing';
import { TenantResolverMiddleware } from './tenant-resolver.middleware';
import { DomainService } from '../modules/tenant/domain.service';
import { TenantService } from '../modules/tenant/tenant.service';
import { Request, Response, NextFunction } from 'express';
import { Tenant, TenantStatus } from '../modules/tenant/entities/tenant.entity';

/**
 * Tenant Resolver Middleware - Isolation Tests
 *
 * Testing tenant resolution from:
 * - Subdomain detection
 * - Header context (X-Tenant-ID, X-Tenant-Slug)
 * - Custom domain resolution
 * - Cross-tenant access prevention
 */
describe('TenantResolverMiddleware - Isolation Tests', () => {
  let middleware: TenantResolverMiddleware;
  let domainService: jest.Mocked<DomainService>;
  let tenantService: jest.Mocked<TenantService>;

  const mockTenantA: Tenant = {
    id: 'tenant-a-id',
    name: 'Tenant A',
    slug: 'tenant-a',
    subdomain: 'tenanta',
    status: TenantStatus.ACTIVE,
    isActive: true,
    domains: [],
    metadata: {},
    resourceLimits: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Tenant;

  const mockTenantB: Tenant = {
    id: 'tenant-b-id',
    name: 'Tenant B',
    slug: 'tenant-b',
    subdomain: 'tenantb',
    status: TenantStatus.ACTIVE,
    isActive: true,
    domains: [],
    metadata: {},
    resourceLimits: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Tenant;

  const mockInactiveTenant: Tenant = {
    id: 'inactive-tenant-id',
    name: 'Inactive Tenant',
    slug: 'inactive',
    subdomain: 'inactive',
    status: TenantStatus.SUSPENDED,
    isActive: false,
    domains: [],
    metadata: {},
    resourceLimits: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Tenant;

  const mockCustomDomain = {
    id: 'domain-id',
    domain: 'custom.tenanta.com',
    tenantId: 'tenant-a-id',
    dnsVerified: true,
    isPrimary: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantResolverMiddleware,
        {
          provide: DomainService,
          useValue: {
            findByDomain: jest.fn(),
          },
        },
        {
          provide: TenantService,
          useValue: {
            findOne: jest.fn(),
            findBySubdomain: jest.fn(),
            findBySlug: jest.fn(),
          },
        },
      ],
    }).compile();

    middleware = module.get<TenantResolverMiddleware>(TenantResolverMiddleware);
    domainService = module.get(DomainService);
    tenantService = module.get(TenantService);

    jest.clearAllMocks();
  });

  const createMockRequest = (overrides?: Partial<Request>): Partial<Request> => ({
    hostname: 'localhost',
    path: '/api/test',
    headers: {},
    ...overrides,
  });

  const createMockResponse = (): Partial<Response> => {
    const res: Partial<Response> = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    return res;
  };

  const createMockNext = (): NextFunction => jest.fn();

  describe('Subdomain Detection', () => {
    beforeEach(() => {
      process.env.BASE_DOMAINS = 'nexusgames.xyz,nexusgames.com';
    });

    it('should resolve tenant from subdomain on base domain', async () => {
      const req = createMockRequest({ hostname: 'tenanta.nexusgames.xyz' });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findBySubdomain.mockResolvedValue(mockTenantA);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findBySubdomain).toHaveBeenCalledWith('tenanta');
      expect(req.tenant).toEqual(mockTenantA);
      expect(req.tenantId).toBe('tenant-a-id');
      expect(next).toHaveBeenCalled();
    });

    it('should resolve different tenant from different subdomain', async () => {
      const req = createMockRequest({ hostname: 'tenantb.nexusgames.com' });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findBySubdomain.mockResolvedValue(mockTenantB);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findBySubdomain).toHaveBeenCalledWith('tenantb');
      expect(req.tenant).toEqual(mockTenantB);
      expect(req.tenantId).toBe('tenant-b-id');
      expect(next).toHaveBeenCalled();
    });

    it('should not resolve tenant from invalid subdomain', async () => {
      const req = createMockRequest({ hostname: 'invalid.nexusgames.xyz' });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findBySubdomain.mockRejectedValue(new Error('Not found'));

      await middleware.use(req as Request, res as Response, next);

      expect(req.tenant).toBeUndefined();
      expect(req.tenantId).toBeUndefined();
      expect(next).toHaveBeenCalled();
    });

    it('should reject inactive tenant from subdomain', async () => {
      const req = createMockRequest({ hostname: 'inactive.nexusgames.xyz' });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findBySubdomain.mockResolvedValue(mockInactiveTenant);

      await middleware.use(req as Request, res as Response, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Tenant context required',
        code: 'TENANT_REQUIRED',
      });
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Header Context Resolution', () => {
    it('should resolve tenant from X-Tenant-ID header', async () => {
      const req = createMockRequest({
        hostname: 'api.nexusgames.xyz',
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findOne.mockResolvedValue(mockTenantA);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findOne).toHaveBeenCalledWith('tenant-a-id');
      expect(req.tenant).toEqual(mockTenantA);
      expect(req.tenantId).toBe('tenant-a-id');
      expect(next).toHaveBeenCalled();
    });

    it('should resolve tenant from X-Tenant-Slug header', async () => {
      const req = createMockRequest({
        hostname: 'api.nexusgames.xyz',
        headers: { 'x-tenant-slug': 'tenant-b' },
      });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findBySlug.mockResolvedValue(mockTenantB);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findBySlug).toHaveBeenCalledWith('tenant-b');
      expect(req.tenant).toEqual(mockTenantB);
      expect(req.tenantId).toBe('tenant-b-id');
      expect(next).toHaveBeenCalled();
    });

    it('should prioritize X-Tenant-ID over X-Tenant-Slug', async () => {
      const req = createMockRequest({
        hostname: 'api.nexusgames.xyz',
        headers: {
          'x-tenant-id': 'tenant-a-id',
          'x-tenant-slug': 'tenant-b',
        },
      });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findOne.mockResolvedValue(mockTenantA);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findOne).toHaveBeenCalledWith('tenant-a-id');
      expect(tenantService.findBySlug).not.toHaveBeenCalled();
      expect(req.tenantId).toBe('tenant-a-id');
      expect(next).toHaveBeenCalled();
    });

    it('should reject inactive tenant from header', async () => {
      const req = createMockRequest({
        hostname: 'api.nexusgames.xyz',
        headers: { 'x-tenant-id': 'inactive-tenant-id' },
      });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockRejectedValue(new Error('Not found'));
      tenantService.findOne.mockResolvedValue(mockInactiveTenant);

      await middleware.use(req as Request, res as Response, next);

      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: 'Tenant context required',
        code: 'TENANT_REQUIRED',
      });
      expect(next).not.toHaveBeenCalled();
    });
  });

  describe('Custom Domain Resolution', () => {
    it('should resolve tenant from verified custom domain', async () => {
      const req = createMockRequest({ hostname: 'custom.tenanta.com' });
      const res = createMockResponse();
      const next = createMockNext();

      domainService.findByDomain.mockResolvedValue(mockCustomDomain as any);
      tenantService.findOne.mockResolvedValue(mockTenantA);

      await middleware.use(req as Request, res as Response, next);

      expect(domainService.findByDomain).toHaveBeenCalledWith('custom.tenanta.com');
      expect(tenantService.findOne).toHaveBeenCalledWith('tenant-a-id');
      expect(req.tenant).toEqual(mockTenantA);
      expect(req.tenantId).toBe('tenant-a-id');
      expect(next).toHaveBeenCalled();
    });

    it('should not resolve tenant from unverified custom domain', async () => {
      const req = createMockRequest({ hostname: 'unverified.custom.com' });
      const res = createMockResponse();
      const next = createMockNext();

      const unverifiedDomain = { ...mockCustomDomain, dnsVerified: false };
      domainService.findByDomain.mockResolvedValue(unverifiedDomain as any);

      await middleware.use(req as Request, res as Response, next);

      expect(tenantService.findOne).not.toHaveBeenCalled();
      expect(req.tenant).toBeUndefined();
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Public Routes Bypass', () => {
    it('should bypass tenant resolution for health check', async () => {
      const req = createMockRequest({ path: '/health' });
      const res = createMockResponse();
      const next = createMockNext();

      await middleware.use(req as Request, res as Response, next);

      expect(domainService.findByDomain).not.toHaveBeenCalled();
      expect(tenantService.findOne).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });

    it('should bypass tenant resolution for public routes', async () => {
      const req = createMockRequest({ path: '/api/public/status' });
      const res = createMockResponse();
      const next = createMockNext();

      await middleware.use(req as Request, res as Response, next);

      expect(domainService.findByDomain).not.toHaveBeenCalled();
      expect(tenantService.findOne).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });
  });

  describe('Tenant Access Validation', () => {
    it('should allow access when user tenantId matches resolved tenant', () => {
      const req = createMockRequest({
        tenantId: 'tenant-a-id',
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
      });

      const result = middleware.validateTenantAccess(req as Request);

      expect(result).toBe(true);
    });

    it('should deny access when user tenantId does not match resolved tenant', () => {
      const req = createMockRequest({
        tenantId: 'tenant-a-id',
        user: { sub: 'user-1', tenantId: 'tenant-b-id' },
      });

      const result = middleware.validateTenantAccess(req as Request);

      expect(result).toBe(false);
    });

    it('should allow super admin to access any tenant', () => {
      const req = createMockRequest({
        tenantId: 'tenant-a-id',
        user: { sub: 'admin-1', tenantId: 'tenant-b-id', roles: ['SUPER_ADMIN'] },
      });

      const result = middleware.validateTenantAccess(req as Request);

      expect(result).toBe(true);
    });

    it('should allow when no tenant is resolved', () => {
      const req = createMockRequest({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
      });

      const result = middleware.validateTenantAccess(req as Request);

      expect(result).toBe(true);
    });

    it('should allow when no user is authenticated', () => {
      const req = createMockRequest({
        tenantId: 'tenant-a-id',
      });

      const result = middleware.validateTenantAccess(req as Request);

      expect(result).toBe(true);
    });
  });
});
