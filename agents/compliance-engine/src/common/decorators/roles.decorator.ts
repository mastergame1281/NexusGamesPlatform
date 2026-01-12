import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Require specific roles to access an endpoint
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
