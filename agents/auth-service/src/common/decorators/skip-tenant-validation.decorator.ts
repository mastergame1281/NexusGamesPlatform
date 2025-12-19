import { SetMetadata } from '@nestjs/common';

export const SKIP_TENANT_VALIDATION_KEY = 'skipTenantValidation';

/**
 * Decorator to skip tenant validation on specific routes
 * Use for super-admin endpoints that need cross-tenant access
 */
export const SkipTenantValidation = () =>
  SetMetadata(SKIP_TENANT_VALIDATION_KEY, true);
