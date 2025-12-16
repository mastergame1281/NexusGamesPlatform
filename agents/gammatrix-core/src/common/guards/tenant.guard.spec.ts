import { Test, TestingModule } from '@nestjs/testing';
import { TenantGuard } from './tenant.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

/**
 * TenantGuard - Access Control & Isolation Tests
 *
 * Testing:
 * - Tenant-scoped access control
 * - Cross-tenant access prevention
 * - Super admin privileges
 * - Query parameter tenant filtering
 */
describe('TenantGuard - Isolation Tests', () => {
  let guard: TenantGuard;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<TenantGuard>(TenantGuard);
    reflector = module.get<Reflector>(Reflector);

    jest.clearAllMocks();
  });

  const createMockExecutionContext = (request: any): ExecutionContext => {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
        getResponse: jest.fn(),
        getNext: jest.fn(),
      }),
      getClass: jest.fn(),
      getHandler: jest.fn(),
      getArgs: jest.fn(),
      getArgByIndex: jest.fn(),
      switchToRpc: jest.fn(),
      switchToWs: jest.fn(),
      getType: jest.fn(),
    } as ExecutionContext;
  };

  describe('Authentication Requirements', () => {
    it('should throw ForbiddenException when user is not authenticated', () => {
      const context = createMockExecutionContext({
        user: null,
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Authentication required');
    });

    it('should throw ForbiddenException when user is undefined', () => {
      const context = createMockExecutionContext({});

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Authentication required');
    });
  });

  describe('Super Admin Access', () => {
    it('should allow super admin with SUPER_ADMIN role', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['SUPER_ADMIN'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBeNull();
    });

    it('should allow super admin with super_admin role (lowercase)', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['super_admin'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should allow super admin with legacy role field', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', role: 'SUPER_ADMIN' },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should allow super admin with global wildcard permission', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', permissions: ['*:*'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should allow super admin with global permission', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', permissions: ['*:*:global'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should allow super admin to filter by specific tenant via query param', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['SUPER_ADMIN'] },
        query: { tenantId: 'tenant-a-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should allow super admin to view all tenants when no query param', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['SUPER_ADMIN'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBeNull();
    });
  });

  describe('Tenant User Access Control', () => {
    it('should allow tenant user to access their own tenant data', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(false);
    });

    it('should throw ForbiddenException when tenant user has no tenantId', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', roles: ['tenant_admin'] },
        query: {},
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Tenant context required for this operation');
    });

    it('should prevent tenant user from accessing different tenant data', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        query: { tenantId: 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Access denied: Cannot access data from different tenant');
    });

    it('should allow tenant user when no query tenantId specified', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
    });

    it('should allow tenant user when query tenantId matches their tenant', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        query: { tenantId: 'tenant-a-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
    });
  });

  describe('Cross-Tenant Data Leakage Prevention', () => {
    it('should prevent tenant A user from accessing tenant B data via query param', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-a', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        query: { tenantId: 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Access denied: Cannot access data from different tenant');
    });

    it('should prevent tenant B user from accessing tenant A data via query param', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-b', tenantId: 'tenant-b-id', roles: ['player'] },
        query: { tenantId: 'tenant-a-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should prevent player from accessing different tenant data', () => {
      const context = createMockExecutionContext({
        user: { sub: 'player-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: { tenantId: 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should ensure tenantContext is always set for non-super-admin users', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: {},
      });

      guard.canActivate(context);

      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
      expect(context.switchToHttp().getRequest().tenantContext).not.toBeNull();
      expect(context.switchToHttp().getRequest().tenantContext).not.toBeUndefined();
    });
  });

  describe('Role-Based Access Patterns', () => {
    it('should handle users with multiple roles including super admin', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['super_admin', 'tenant_admin'], tenantId: 'tenant-a-id' },
        query: { tenantId: 'tenant-b-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-b-id');
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(true);
    });

    it('should handle users with multiple non-admin roles', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', roles: ['player', 'vip'], tenantId: 'tenant-a-id' },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().tenantContext).toBe('tenant-a-id');
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(false);
    });

    it('should not grant super admin access with partial matching role', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', roles: ['admin', 'tenant_super_admin'], tenantId: 'tenant-a-id' },
        query: { tenantId: 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty roles array', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', roles: [], tenantId: 'tenant-a-id' },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(false);
    });

    it('should handle missing roles field', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        query: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
      expect(context.switchToHttp().getRequest().isSuperAdmin).toBe(false);
    });

    it('should handle null query object', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: null,
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should handle undefined query object', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should handle empty string tenantId in query', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: { tenantId: '' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });
  });

  describe('Tenant Context Propagation', () => {
    it('should set tenantContext correctly for downstream services', () => {
      const request: any = {
        user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
        query: {},
      };
      const context = createMockExecutionContext(request);

      guard.canActivate(context);

      expect(request.tenantContext).toBe('tenant-a-id');
      expect(request.isSuperAdmin).toBe(false);
    });

    it('should set null tenantContext for super admin viewing all tenants', () => {
      const request: any = {
        user: { sub: 'admin-1', roles: ['SUPER_ADMIN'] },
        query: {},
      };
      const context = createMockExecutionContext(request);

      guard.canActivate(context);

      expect(request.tenantContext).toBeNull();
      expect(request.isSuperAdmin).toBe(true);
    });

    it('should override tenantContext when super admin filters by tenant', () => {
      const request: any = {
        user: { sub: 'admin-1', roles: ['SUPER_ADMIN'], tenantId: 'tenant-a-id' },
        query: { tenantId: 'tenant-b-id' },
      };
      const context = createMockExecutionContext(request);

      guard.canActivate(context);

      expect(request.tenantContext).toBe('tenant-b-id');
      expect(request.isSuperAdmin).toBe(true);
    });
  });
});
