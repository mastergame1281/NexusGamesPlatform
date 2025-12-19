import { Injectable, Logger } from '@nestjs/common';

/**
 * Permission format: resource:action:scope
 * Examples:
 * - wallet:read:own
 * - player:write:tenant
 * - bonus:admin:global
 */

export interface Role {
  name: string;
  permissions: string[];
  tenantId?: string | null;
}

export const SYSTEM_ROLES: Record<string, string[]> = {
  PLAYER: ['wallet:read:own', 'wallet:write:own', 'game:play:own', 'profile:*:own'],
  AFFILIATE: ['referral:read:own', 'commission:read:own', 'player:read:referred'],
  TENANT_ADMIN: ['player:*:tenant', 'bonus:*:tenant', 'report:*:tenant'],
  SUPER_ADMIN: ['*:*:global'],
};

@Injectable()
export class RbacService {
  private readonly logger = new Logger(RbacService.name);

  /**
   * Check if user has permission
   */
  hasPermission(
    userPermissions: string[],
    requiredPermission: string,
    scope: 'own' | 'tenant' | 'global' = 'own',
  ): boolean {
    // Check for wildcard permission
    if (userPermissions.includes('*:*:*') || userPermissions.includes('*:*:global')) {
      return true;
    }

    // Parse required permission
    const [resource, action, _] = requiredPermission.split(':');

    // Check exact match
    const exactMatch = `${resource}:${action}:${scope}`;
    if (userPermissions.includes(exactMatch)) {
      return true;
    }

    // Check wildcard action
    const wildcardAction = `${resource}:*:${scope}`;
    if (userPermissions.includes(wildcardAction)) {
      return true;
    }

    // Check wildcard resource
    const wildcardResource = `*:${action}:${scope}`;
    if (userPermissions.includes(wildcardResource)) {
      return true;
    }

    return false;
  }

  /**
   * Check if user has any of the required permissions
   */
  hasAnyPermission(userPermissions: string[], requiredPermissions: string[]): boolean {
    return requiredPermissions.some((permission) =>
      this.hasPermission(userPermissions, permission),
    );
  }

  /**
   * Check if user has all required permissions
   */
  hasAllPermissions(userPermissions: string[], requiredPermissions: string[]): boolean {
    return requiredPermissions.every((permission) =>
      this.hasPermission(userPermissions, permission),
    );
  }

  /**
   * Get permissions for a role
   */
  getRolePermissions(roleName: string): string[] {
    return SYSTEM_ROLES[roleName] || [];
  }

  /**
   * Merge permissions from multiple roles
   */
  mergeRolePermissions(roleNames: string[]): string[] {
    const permissions = new Set<string>();

    for (const roleName of roleNames) {
      const rolePermissions = this.getRolePermissions(roleName);
      rolePermissions.forEach((permission) => permissions.add(permission));
    }

    return Array.from(permissions);
  }
}
