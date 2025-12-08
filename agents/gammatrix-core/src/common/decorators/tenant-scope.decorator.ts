import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * TenantScope decorator extracts the effective tenantId for data filtering
 *
 * Usage:
 * @Get()
 * @UseGuards(JwtAuthGuard, TenantGuard)
 * async getPlayers(@TenantScope() tenantId: string | null) {
 *   return this.playerService.findAll({ tenantId });
 * }
 *
 * Returns:
 * - For super admin: null (can see all tenants) or specific tenantId if filtered
 * - For tenant admin: their tenantId (always scoped)
 * - For players: their tenantId (always scoped)
 */
export const TenantScope = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string | null => {
    const request = ctx.switchToHttp().getRequest();

    // Use tenantContext set by TenantGuard
    if (request.tenantContext !== undefined) {
      return request.tenantContext;
    }

    // Fallback: check user's tenantId
    const user = request.user;
    if (!user) {
      return null;
    }

    // Super admin without tenant filter = null (all tenants)
    if (request.isSuperAdmin) {
      return request.query?.tenantId || null;
    }

    // Regular users always scoped to their tenant
    return user.tenantId || null;
  },
);

/**
 * RequireTenantScope decorator marks an endpoint as tenant-scoped
 * Use with @SetMetadata to indicate the endpoint requires tenant context
 */
export const TENANT_SCOPED_KEY = 'tenant_scoped';
export const RequireTenantScope = () => {
  return (target: any, key: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata(TENANT_SCOPED_KEY, true, descriptor.value);
    return descriptor;
  };
};

/**
 * Helper to check if current user can access a specific tenant's data
 */
export function canAccessTenant(user: any, targetTenantId: string): boolean {
  if (!user) return false;

  // Super admin can access any tenant
  if (Array.isArray(user.roles)) {
    if (user.roles.includes('super_admin') || user.roles.includes('SUPER_ADMIN')) {
      return true;
    }
  }
  if (user.role === 'SUPER_ADMIN' || user.role === 'super_admin') {
    return true;
  }

  // Others can only access their own tenant
  return user.tenantId === targetTenantId;
}
