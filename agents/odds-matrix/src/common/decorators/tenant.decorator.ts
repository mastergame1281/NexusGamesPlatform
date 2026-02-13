import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Extract the tenant ID from the authenticated request.
 * Priority: user JWT tenantId > X-Tenant-Id header
 */
export const TenantId = createParamDecorator(
  (data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest();
    return (
      request.user?.tenantId ||
      (request.headers['x-tenant-id'] as string) ||
      ''
    );
  },
);
