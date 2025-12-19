/**
 * Auth utilities and constants
 * Inlined from libs/auth-common for Docker build compatibility
 */

export const DEFAULT_ROLES = {
  PLAYER: 'player',
  ADMIN: 'admin',
  AFFILIATE: 'affiliate',
  TENANT_ADMIN: 'tenant_admin',
  SUPER_ADMIN: 'super_admin',
  SERVICE: 'service',
} as const;

export type Permission = string;

export enum PermissionScope {
  OWN = 'own',
  TENANT = 'tenant',
  GLOBAL = 'global',
}

/**
 * Parse permission string into components
 */
export function parsePermission(permission: Permission): {
  resource: string;
  action: string;
  scope: PermissionScope;
} {
  const [resource, action, scope] = permission.split(':');
  return {
    resource: resource || '*',
    action: action || '*',
    scope: (scope as PermissionScope) || PermissionScope.OWN,
  };
}

/**
 * Check if permission matches pattern
 */
export function matchesPermission(
  userPermission: Permission,
  requiredPermission: Permission,
): boolean {
  const userPerm = parsePermission(userPermission);
  const requiredPerm = parsePermission(requiredPermission);

  const resourceMatch =
    userPerm.resource === '*' || userPerm.resource === requiredPerm.resource;
  const actionMatch =
    userPerm.action === '*' || userPerm.action === requiredPerm.action;
  const scopeMatch =
    userPerm.scope === PermissionScope.GLOBAL ||
    userPerm.scope === requiredPerm.scope;

  return resourceMatch && actionMatch && scopeMatch;
}
