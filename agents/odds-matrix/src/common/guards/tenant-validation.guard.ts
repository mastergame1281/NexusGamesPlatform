import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SetMetadata } from '@nestjs/common';

export const SKIP_TENANT_VALIDATION = 'skipTenantValidation';
export const SkipTenantValidation = () =>
  SetMetadata(SKIP_TENANT_VALIDATION, true);

@Injectable()
export class TenantValidationGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Check if route should skip validation
    const skipValidation = this.reflector.getAllAndOverride<boolean>(
      SKIP_TENANT_VALIDATION,
      [context.getHandler(), context.getClass()],
    );
    if (skipValidation) return true;

    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const headerTenantId = request.headers['x-tenant-id'] as string;

    // No header = allow (backwards compatibility for internal calls)
    if (!headerTenantId) return true;

    // Super admin can access any tenant
    if (
      user?.roles?.includes('super_admin') ||
      user?.tenantId === 'default'
    )
      return true;

    // Validate tenant match
    if (user?.tenantId && user.tenantId !== headerTenantId) {
      throw new ForbiddenException('Access denied: tenant mismatch');
    }

    return true;
  }
}
