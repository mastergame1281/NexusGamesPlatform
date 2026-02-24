import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SKIP_TENANT_VALIDATION_KEY } from '../decorators/skip-tenant-validation.decorator';
import { AuthenticatedRequest } from './jwt-auth.guard';

/**
 * Guard that validates X-Tenant-ID header matches JWT tenantId
 *
 * This guard ensures that:
 * 1. Requests include X-Tenant-ID header for tenant-specific operations
 * 2. The JWT's tenantId matches the X-Tenant-ID header
 * 3. Super-admins (tenantId = 'default') can access any tenant
 *
 * Should be used after JwtAuthGuard to ensure user is authenticated first.
 */
@Injectable()
export class TenantValidationGuard implements CanActivate {
  private readonly logger = new Logger(TenantValidationGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    // Check if tenant validation should be skipped for this route
    const skipValidation = this.reflector.getAllAndOverride<boolean>(
      SKIP_TENANT_VALIDATION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (skipValidation) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      // JwtAuthGuard should have already rejected, but just in case
      throw new ForbiddenException('User not authenticated');
    }

    // Get tenant from header and normalize (trim + lowercase)
    const rawHeaderTenantId = request.headers['x-tenant-id'] as string;
    const headerTenantId = rawHeaderTenantId?.trim().toLowerCase();

    // If no header tenant, allow request (backwards compatibility)
    // The user's tenantId from JWT will be used
    if (!headerTenantId) {
      return true;
    }

    const jwtTenantId = user.tenantId?.toLowerCase();

    // Super admins (tenantId = 'default') can access any tenant
    if (jwtTenantId === 'default') {
      this.logger.debug(`Super-admin accessing tenant: ${headerTenantId}`);
      return true;
    }

    // Validate tenant match
    if (jwtTenantId !== headerTenantId) {
      this.logger.warn(
        `Tenant mismatch: JWT tenant=${jwtTenantId}, header tenant=${headerTenantId}, user=${user.sub}`,
      );
      throw new ForbiddenException({
        message: 'Access denied: tenant mismatch',
        code: 'TENANT_MISMATCH',
      });
    }

    return true;
  }
}
