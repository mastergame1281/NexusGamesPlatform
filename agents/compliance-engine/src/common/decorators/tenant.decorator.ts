import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

export const SKIP_TENANT_VALIDATION = 'skipTenantValidation';

/**
 * Skip tenant validation for internal/cross-tenant endpoints
 */
export const SkipTenantValidation = () => SetMetadata(SKIP_TENANT_VALIDATION, true);

/**
 * Extract tenant ID from request header or JWT
 */
export const TenantId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return (
      request.headers['x-tenant-id'] ||
      request.user?.tenantId ||
      'default'
    );
  },
);
