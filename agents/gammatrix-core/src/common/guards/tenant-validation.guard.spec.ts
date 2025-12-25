import { Test, TestingModule } from '@nestjs/testing';
import { TenantValidationGuard, SkipTenantValidation } from './tenant-validation.guard';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';

/**
 * TenantValidationGuard - Cross-Tenant Data Leakage Prevention Tests
 *
 * Testing:
 * - Header-based tenant validation
 * - Cross-tenant request blocking
 * - Super admin bypass
 * - Metadata-based skip validation
 */
describe('TenantValidationGuard - Data Leakage Prevention', () => {
  let guard: TenantValidationGuard;
  let reflector: Reflector;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantValidationGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<TenantValidationGuard>(TenantValidationGuard);
    reflector = module.get<Reflector>(Reflector);

    jest.clearAllMocks();
  });

  const createMockExecutionContext = (request: any, skipValidation = false): ExecutionContext => {
    (reflector.getAllAndOverride as jest.Mock).mockReturnValue(skipValidation);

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

  describe('Cross-Tenant Request Prevention', () => {
    it('should block request when user tenantId does not match header tenantId', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Access denied: tenant mismatch');
    });

    it('should block tenant A user from accessing tenant B via header', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-a', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(context)).toThrow('Access denied: tenant mismatch');
    });

    it('should block tenant B user from accessing tenant A via header', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-b', tenantId: 'tenant-b-id', roles: ['player'] },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should block player from accessing different tenant data', () => {
      const context = createMockExecutionContext({
        user: { sub: 'player-1', tenantId: 'tenant-a-id', roles: ['player'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should block admin from accessing different tenant data', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', tenantId: 'tenant-a-id', roles: ['tenant_admin'] },
        headers: { 'x-tenant-id': 'tenant-c-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
  });

  describe('Valid Tenant Access', () => {
    it('should allow request when user tenantId matches header tenantId', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow request when no x-tenant-id header is present', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow request when x-tenant-id header is empty string', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: { 'x-tenant-id': '' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow request when x-tenant-id header is undefined', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: { 'x-tenant-id': undefined },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });
  });

  describe('Super Admin Bypass', () => {
    it('should allow super admin to access any tenant via roles', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', tenantId: 'tenant-a-id', roles: ['super_admin'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow super admin to access any tenant via default tenantId', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', tenantId: 'default', roles: ['admin'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow super admin with SUPER_ADMIN role via default tenantId', () => {
      const context = createMockExecutionContext({
        user: { sub: 'admin-1', tenantId: 'default', roles: ['SUPER_ADMIN'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow super admin to switch between tenants', () => {
      const context1 = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['super_admin'] },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      const context2 = createMockExecutionContext({
        user: { sub: 'admin-1', roles: ['super_admin'] },
        headers: { 'x-tenant-id': 'tenant-b-id' },
      });

      expect(guard.canActivate(context1)).toBe(true);
      expect(guard.canActivate(context2)).toBe(true);
    });
  });

  describe('Skip Validation Decorator', () => {
    it('should skip validation when SkipTenantValidation decorator is applied', () => {
      const context = createMockExecutionContext(
        {
          user: { sub: 'user-1', tenantId: 'tenant-a-id' },
          headers: { 'x-tenant-id': 'tenant-b-id' },
        },
        true, // skipValidation = true
      );

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow cross-tenant access with skip validation decorator', () => {
      const context = createMockExecutionContext(
        {
          user: { sub: 'user-1', tenantId: 'tenant-a-id', roles: ['player'] },
          headers: { 'x-tenant-id': 'tenant-c-id' },
        },
        true,
      );

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should enforce validation when decorator is not applied', () => {
      const context = createMockExecutionContext(
        {
          user: { sub: 'user-1', tenantId: 'tenant-a-id' },
          headers: { 'x-tenant-id': 'tenant-b-id' },
        },
        false, // skipValidation = false
      );

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
  });

  describe('Backwards Compatibility', () => {
    it('should allow requests without x-tenant-id header for backwards compatibility', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow internal service calls without user context', () => {
      const context = createMockExecutionContext({
        user: null,
        headers: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow requests when user is undefined', () => {
      const context = createMockExecutionContext({
        headers: {},
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });
  });

  describe('Edge Cases and Security', () => {
    it('should handle case-sensitive tenant IDs', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'Tenant-A-ID' },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should prevent tenant enumeration via header manipulation', () => {
      const tenantIds = ['tenant-1', 'tenant-2', 'tenant-3'];
      const user = { sub: 'user-1', tenantId: 'tenant-1' };

      tenantIds.forEach((tenantId) => {
        if (tenantId !== user.tenantId) {
          const context = createMockExecutionContext({
            user,
            headers: { 'x-tenant-id': tenantId },
          });

          expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
        }
      });
    });

    it('should handle null tenantId in user object', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: null },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should handle undefined tenantId in user object', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1' },
        headers: { 'x-tenant-id': 'tenant-a-id' },
      });

      const result = guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should handle malformed x-tenant-id header', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: { 'x-tenant-id': '../../etc/passwd' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });

    it('should handle numeric tenant IDs', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 123 },
        headers: { 'x-tenant-id': '123' },
      });

      expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    });
  });

  describe('Multiple Tenants Isolation', () => {
    it('should maintain strict isolation between 3 different tenants', () => {
      const tenants = ['tenant-a', 'tenant-b', 'tenant-c'];

      tenants.forEach((userTenant) => {
        tenants.forEach((headerTenant) => {
          const context = createMockExecutionContext({
            user: { sub: 'user-1', tenantId: userTenant },
            headers: { 'x-tenant-id': headerTenant },
          });

          if (userTenant === headerTenant) {
            expect(guard.canActivate(context)).toBe(true);
          } else {
            expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
          }
        });
      });
    });

    it('should prevent cross-tenant access in multi-tenant scenario', () => {
      const scenarios = [
        { user: 'tenant-1', header: 'tenant-2', shouldAllow: false },
        { user: 'tenant-1', header: 'tenant-3', shouldAllow: false },
        { user: 'tenant-2', header: 'tenant-1', shouldAllow: false },
        { user: 'tenant-2', header: 'tenant-3', shouldAllow: false },
        { user: 'tenant-3', header: 'tenant-1', shouldAllow: false },
        { user: 'tenant-3', header: 'tenant-2', shouldAllow: false },
        { user: 'tenant-1', header: 'tenant-1', shouldAllow: true },
        { user: 'tenant-2', header: 'tenant-2', shouldAllow: true },
        { user: 'tenant-3', header: 'tenant-3', shouldAllow: true },
      ];

      scenarios.forEach((scenario) => {
        const context = createMockExecutionContext({
          user: { sub: 'user-1', tenantId: scenario.user },
          headers: { 'x-tenant-id': scenario.header },
        });

        if (scenario.shouldAllow) {
          expect(guard.canActivate(context)).toBe(true);
        } else {
          expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
        }
      });
    });
  });

  describe('Reflector Metadata Validation', () => {
    it('should call reflector to check for skip validation metadata', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: {},
      });

      guard.canActivate(context);

      expect(reflector.getAllAndOverride).toHaveBeenCalled();
    });

    it('should pass correct metadata key to reflector', () => {
      const context = createMockExecutionContext({
        user: { sub: 'user-1', tenantId: 'tenant-a-id' },
        headers: {},
      });

      guard.canActivate(context);

      expect(reflector.getAllAndOverride).toHaveBeenCalledWith(
        'skipTenantValidation',
        expect.any(Array),
      );
    });
  });
});
