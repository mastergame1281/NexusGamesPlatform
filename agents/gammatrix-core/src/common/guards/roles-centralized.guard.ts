import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthServiceClient } from '../../clients/auth-service.client';

export const ROLES_KEY = 'roles';

/**
 * Roles decorator to mark endpoints with required roles
 * @example @Roles('admin', 'operator')
 */
export const Roles = (...roles: string[]) =>
  Reflect.metadata(ROLES_KEY, roles);

@Injectable()
export class RolesCentralizedGuard implements CanActivate {
  private readonly logger = new Logger(RolesCentralizedGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly authServiceClient: AuthServiceClient,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true; // No roles required
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    // Check if user type matches any required role
    if (requiredRoles.includes(user.type)) {
      this.logger.debug(
        `User ${user.sub} granted access via type: ${user.type}`,
      );
      return true;
    }

    // Check roles array from JWT
    if (user.roles && Array.isArray(user.roles)) {
      const hasRole = user.roles.some((role: string) =>
        requiredRoles.includes(role),
      );
      if (hasRole) {
        this.logger.debug(
          `User ${user.sub} granted access via roles: ${user.roles.join(', ')}`,
        );
        return true;
      }
    }

    // Fallback: Check with auth-service
    for (const role of requiredRoles) {
      const hasRole = await this.authServiceClient.hasRole(user.sub, role);
      if (hasRole) {
        this.logger.debug(
          `User ${user.sub} granted access via auth-service for role: ${role}`,
        );
        return true;
      }
    }

    this.logger.warn(
      `User ${user.sub} (type: ${user.type}) denied access. Required roles: ${requiredRoles.join(', ')}`,
    );
    throw new ForbiddenException(
      `Insufficient permissions. Required roles: ${requiredRoles.join(', ')}`,
    );
  }
}
