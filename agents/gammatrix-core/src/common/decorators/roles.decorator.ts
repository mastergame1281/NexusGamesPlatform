import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Roles decorator to mark endpoints with required roles
 * @example @Roles('admin', 'operator')
 * @example @Roles('admin') // Single role
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
