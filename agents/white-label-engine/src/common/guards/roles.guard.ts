import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthServiceClient } from '../../clients/auth-service.client';
import { DEFAULT_ROLES } from '../auth-utils';

export const ROLES_KEY = 'roles';
export const TENANT_SCOPED_KEY = 'tenantScoped';

/**
 * Roles decorator to mark endpoints with required roles
 * @param roles - Array of role names
 * @param tenantScoped - If true, validates user belongs to the tenant being accessed
 * @example @Roles('admin', 'operator')
 * @example @Roles('tenant_admin', true) // tenant-scoped access
 */
export const Roles = (roles: string[], tenantScoped = false) => {
  return (target: any, propertyKey?: string, descriptor?: PropertyDescriptor) => {
    if (propertyKey && descriptor) {
      Reflect.defineMetadata(ROLES_KEY, roles, descriptor.value);
      Reflect.defineMetadata(TENANT_SCOPED_KEY, tenantScoped, descriptor.value);
    } else {
      Reflect.defineMetadata(ROLES_KEY, roles, target);
      Reflect.defineMetadata(TENANT_SCOPED_KEY, tenantScoped, target);
    }
  };
};

/**
 * Tier-based role hierarchy for permission inheritance
 */
const ROLE_HIERARCHY = {
  [DEFAULT_ROLES.SUPER_ADMIN]: [
    DEFAULT_ROLES.ADMIN,
    DEFAULT_ROLES.TENANT_ADMIN,
    DEFAULT_ROLES.PLAYER,
  ],
  [DEFAULT_ROLES.ADMIN]: [DEFAULT_ROLES.TENANT_ADMIN, DEFAULT_ROLES.PLAYER],
  [DEFAULT_ROLES.TENANT_ADMIN]: [DEFAULT_ROLES.PLAYER],
};

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly authServiceClient: AuthServiceClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No roles required
    }

    const tenantScoped = this.reflector.getAllAndOverride<boolean>(
      TENANT_SCOPED_KEY,
      [context.getHandler(), context.getClass()],
    ) ?? false;

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    // For tenant-scoped access, validate tenant context
    if (tenantScoped) {
      const tenantId = request.params.id || request.params.tenantId;
      if (tenantId && user.tenantId !== tenantId && !this.hasGlobalRole(user)) {
        this.logger.warn(
          `User ${user.sub} denied access. Tenant mismatch: ${user.tenantId} vs ${tenantId}`,
        );
        throw new ForbiddenException(
          'Access denied. You can only manage your own tenant.',
        );
      }
    }

    // Check if user has required role or inherited role
    const userRoles = this.getAllUserRoles(user);
    const hasRole = requiredRoles.some((role) => userRoles.includes(role));

    if (hasRole) {
      this.logger.debug(
        `User ${user.sub} granted access via roles: ${userRoles.join(', ')}`,
      );
      return true;
    }

    // Fallback: Check with auth-service
    for (const role of requiredRoles) {
      const hasRole = await this.authServiceClient.hasRole(user.sub, role);
      if (hasRole) {
        this.logger.debug(
          `User ${user.sub} granted access via auth-service for role: ${role}`,
        );
        return true;
      }
    }

    this.logger.warn(
      `User ${user.sub} (roles: ${userRoles.join(', ')}) denied access. Required roles: ${requiredRoles.join(', ')}`,
    );
    throw new ForbiddenException(
      `Insufficient permissions. Required roles: ${requiredRoles.join(', ')}`,
    );
  }

  /**
   * Get all roles including inherited roles based on hierarchy
   */
  private getAllUserRoles(user: any): string[] {
    const directRoles = new Set<string>();

    // Add user type as a role
    if (user.type) {
      directRoles.add(user.type);
    }

    // Add explicit roles from JWT
    if (user.roles && Array.isArray(user.roles)) {
      user.roles.forEach((role) => directRoles.add(role));
    }

    // Add inherited roles
    const allRoles = new Set(directRoles);
    for (const role of directRoles) {
      const inheritedRoles = ROLE_HIERARCHY[role] || [];
      inheritedRoles.forEach((inherited) => allRoles.add(inherited));
    }

    return Array.from(allRoles);
  }

  /**
   * Check if user has global admin role
   */
  private hasGlobalRole(user: any): boolean {
    return (
      user.type === DEFAULT_ROLES.SUPER_ADMIN ||
      user.type === DEFAULT_ROLES.ADMIN ||
      (user.roles && (
        user.roles.includes(DEFAULT_ROLES.SUPER_ADMIN) ||
        user.roles.includes(DEFAULT_ROLES.ADMIN)
      ))
    );
  }
}
