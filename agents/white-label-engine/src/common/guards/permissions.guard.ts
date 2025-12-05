import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { matchesPermission } from '../auth-utils';

export const PERMISSIONS_KEY = 'permissions';
export const REQUIRE_ALL_PERMISSIONS_KEY = 'requireAllPermissions';

/**
 * Permissions decorator to mark endpoints with required permissions
 * @param permissions - Array of permissions in format "resource:action:scope"
 * @param requireAll - If true, user must have all permissions. If false, any permission is sufficient.
 * @example @Permissions(['tenant:create:global'], true)
 */
export const Permissions = (permissions: string[], requireAll = false) => {
  return (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (propertyKey && descriptor) {
      Reflect.defineMetadata(PERMISSIONS_KEY, permissions, descriptor.value);
      Reflect.defineMetadata(REQUIRE_ALL_PERMISSIONS_KEY, requireAll, descriptor.value);
    } else {
      Reflect.defineMetadata(PERMISSIONS_KEY, permissions, target);
      Reflect.defineMetadata(REQUIRE_ALL_PERMISSIONS_KEY, requireAll, target);
    }
  };
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly authServiceClient: AuthServiceClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true; // No permissions required
    }

    const requireAll = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_ALL_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    ) ?? false;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    // Check permissions from JWT payload first (for performance)
    if (user.permissions && Array.isArray(user.permissions)) {
      const hasPermissions = requireAll
        ? this.checkAllPermissions(user.permissions, requiredPermissions)
        : this.checkAnyPermission(user.permissions, requiredPermissions);

      if (hasPermissions) {
        this.logger.debug(
          `User ${user.sub} granted access via JWT permissions`,
        );
        return true;
      }
    }

    // Fallback: Check with auth-service for fresh permissions
    const hasPermissions = requireAll
      ? await this.authServiceClient.hasAllPermissions(user.sub, requiredPermissions)
      : await this.authServiceClient.hasAnyPermission(user.sub, requiredPermissions);

    if (hasPermissions) {
      this.logger.debug(
        `User ${user.sub} granted access via auth-service permissions`,
      );
      return true;
    }

    this.logger.warn(
      `User ${user.sub} denied access. Required permissions: ${requiredPermissions.join(', ')} (requireAll: ${requireAll})`,
    );
    throw new ForbiddenException(
      `Insufficient permissions. Required: ${requiredPermissions.join(', ')}`,
    );
  }

  private checkAnyPermission(
    userPermissions: string[],
    requiredPermissions: string[],
  ): boolean {
    return requiredPermissions.some((required) =>
      userPermissions.some((userPerm) =>
        matchesPermission(userPerm, required),
      ),
    );
  }

  private checkAllPermissions(
    userPermissions: string[],
    requiredPermissions: string[],
  ): boolean {
    return requiredPermissions.every((required) =>
      userPermissions.some((userPerm) =>
        matchesPermission(userPerm, required),
      ),
    );
  }
}
