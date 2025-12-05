import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard, PERMISSIONS_KEY, REQUIRE_ALL_PERMISSIONS_KEY } from './permissions.guard';
import { AuthServiceClient } from '../../clients/auth-service.client';

describe('PermissionsGuard', () => {
  let guard: PermissionsGuard;
  let reflector: jest.Mocked<Reflector>;
  let authServiceClient: jest.Mocked<AuthServiceClient>;

  const mockExecutionContext = (user: any, permissions: string[] = [], requireAll = false) => {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ user }),
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PermissionsGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
          },
        },
        {
          provide: AuthServiceClient,
          useValue: {
            hasAnyPermission: jest.fn(),
            hasAllPermissions: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<PermissionsGuard>(PermissionsGuard);
    reflector = module.get(Reflector);
    authServiceClient = module.get(AuthServiceClient);
  });

  describe('canActivate', () => {
    it('should allow access when no permissions required', async () => {
      reflector.getAllAndOverride.mockReturnValue(null);
      const context = mockExecutionContext({ sub: 'user-123' });

      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should deny access when user not authenticated', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:read:global'])
        .mockReturnValueOnce(false);

      const context = mockExecutionContext(null);

      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow access with matching JWT permission', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:create:global'])
        .mockReturnValueOnce(false);

      const user = {
        sub: 'user-123',
        permissions: ['tenant:create:global'],
      };

      const context = mockExecutionContext(user);
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow access with wildcard permission', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:create:global'])
        .mockReturnValueOnce(false);

      const user = {
        sub: 'user-123',
        permissions: ['*:*:global'],
      };

      const context = mockExecutionContext(user);
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should check auth-service when JWT permissions insufficient', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:delete:global'])
        .mockReturnValueOnce(false);

      const user = {
        sub: 'user-123',
        permissions: ['tenant:read:global'],
      };

      authServiceClient.hasAnyPermission.mockResolvedValue(true);

      const context = mockExecutionContext(user);
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
      expect(authServiceClient.hasAnyPermission).toHaveBeenCalledWith(
        'user-123',
        ['tenant:delete:global'],
      );
    });

    it('should deny access when permissions not matched', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:delete:global'])
        .mockReturnValueOnce(false);

      const user = {
        sub: 'user-123',
        permissions: ['tenant:read:global'],
      };

      authServiceClient.hasAnyPermission.mockResolvedValue(false);

      const context = mockExecutionContext(user);

      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should require all permissions when requireAll is true', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:create:global', 'tenant:update:global'])
        .mockReturnValueOnce(true);

      const user = {
        sub: 'user-123',
        permissions: ['tenant:create:global'],
      };

      authServiceClient.hasAllPermissions.mockResolvedValue(false);

      const context = mockExecutionContext(user);

      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should allow when all required permissions present', async () => {
      reflector.getAllAndOverride
        .mockReturnValueOnce(['tenant:create:global', 'tenant:update:global'])
        .mockReturnValueOnce(true);

      const user = {
        sub: 'user-123',
        permissions: ['tenant:create:global', 'tenant:update:global'],
      };

      const context = mockExecutionContext(user);
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });
  });
});
