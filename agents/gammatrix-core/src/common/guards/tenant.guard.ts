import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/**
 * TenantGuard ensures tenant-scoped access control
 *
 * - Super admins (roles includes 'super_admin' or 'SUPER_ADMIN') can access any tenant
 * - Tenant admins must have tenantId in their JWT and can only access their tenant's data
 * - Players are automatically scoped to their tenantId
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    // Check if user is a super admin (can access any tenant)
    const isSuperAdmin = this.isSuperAdmin(user);
    if (isSuperAdmin) {
      // Super admin can optionally filter by tenant via query param
      const queryTenantId = request.query?.tenantId;
      request.tenantContext = queryTenantId || null; // null means all tenants
      request.isSuperAdmin = true;
      return true;
    }

    // Non-super admin must have tenantId in JWT
    if (!user.tenantId) {
      throw new ForbiddenException('Tenant context required for this operation');
    }

    // Check if request is trying to access a different tenant
    const queryTenantId = request.query?.tenantId;
    if (queryTenantId && queryTenantId !== user.tenantId) {
      throw new ForbiddenException('Access denied: Cannot access data from different tenant');
    }

    // Set tenant context for downstream services
    request.tenantContext = user.tenantId;
    request.isSuperAdmin = false;

    return true;
  }

  private isSuperAdmin(user: any): boolean {
    // Check roles array
    if (Array.isArray(user.roles)) {
      if (user.roles.includes('super_admin') || user.roles.includes('SUPER_ADMIN')) {
        return true;
      }
    }

    // Check single role (legacy format)
    if (user.role === 'SUPER_ADMIN' || user.role === 'super_admin') {
      return true;
    }

    // Check permissions for global wildcard
    if (Array.isArray(user.permissions)) {
      if (user.permissions.includes('*:*') || user.permissions.includes('*:*:global')) {
        return true;
      }
    }

    return false;
  }
}
