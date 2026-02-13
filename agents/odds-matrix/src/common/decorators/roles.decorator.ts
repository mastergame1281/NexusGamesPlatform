export const ROLES_KEY = 'roles';

/**
 * Roles decorator to mark endpoints with required roles.
 * @example @Roles('admin', 'operator')
 */
export const Roles = (...roles: string[]) =>
  Reflect.metadata(ROLES_KEY, roles);
