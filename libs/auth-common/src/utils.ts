import { JwtPayload, Permission, PermissionScope } from './types';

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
  const actionMatch = userPerm.action === '*' || userPerm.action === requiredPerm.action;
  const scopeMatch =
    userPerm.scope === PermissionScope.GLOBAL ||
    userPerm.scope === requiredPerm.scope;

  return resourceMatch && actionMatch && scopeMatch;
}

/**
 * Extract JWT payload from token (without verification)
 * WARNING: Use only for non-security purposes. Always verify tokens on server.
 */
export function decodeJwt(token: string): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const payload = parts[1];
    const decoded = Buffer.from(payload, 'base64').toString('utf8');
    return JSON.parse(decoded) as JwtPayload;
  } catch (error) {
    return null;
  }
}

/**
 * Check if token is expired (based on decoded payload)
 */
export function isTokenExpired(payload: JwtPayload): boolean {
  if (!payload.exp) {
    return false;
  }

  const now = Math.floor(Date.now() / 1000);
  return now >= payload.exp;
}

/**
 * Format tenant-specific resource identifier
 */
export function formatTenantResource(tenantId: string, resource: string): string {
  return `tenant:${tenantId}:${resource}`;
}
