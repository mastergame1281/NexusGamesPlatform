import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector, ModuleRef } from '@nestjs/core';
import { AuthServiceClient } from '../../clients/auth-service.client';

export const ROLES_KEY = 'roles';

/**
 * Roles decorator to mark endpoints with required roles
 * @example @Roles('admin', 'operator')
 */
export const Roles = (...roles: string[]) =>
  Reflect.metadata(ROLES_KEY, roles);

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);
  private authServiceClient: AuthServiceClient | null = null;

  constructor(
    private readonly reflector: Reflector,
    private readonly moduleRef: ModuleRef,
  ) {}

  private getAuthServiceClient(): AuthServiceClient | null {
    if (!this.authServiceClient) {
      try {
        this.authServiceClient = this.moduleRef.get(AuthServiceClient, { strict: false });
      } catch (e) {
        this.logger.warn('AuthServiceClient not available for role checking');
      }
    }
    return this.authServiceClient;
  }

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

    // Case-insensitive role comparison to handle mixed-case from JWT tokens
    const requiredRolesUpper = requiredRoles.map(r => r.toUpperCase());

    // Check if user type matches any required role (case-insensitive)
    if (user.type && requiredRolesUpper.includes(user.type.toUpperCase())) {
      this.logger.debug(
        `User ${user.sub} granted access via type: ${user.type}`,
      );
      return true;
    }

    // Check roles array from JWT (case-insensitive)
    if (user.roles && Array.isArray(user.roles)) {
      const hasRole = user.roles.some((role: string) =>
        requiredRolesUpper.includes(role.toUpperCase()),
      );
      if (hasRole) {
        this.logger.debug(
          `User ${user.sub} granted access via roles: ${user.roles.join(', ')}`,
        );
        return true;
      }
    }

    // Fallback: Check with auth-service if available
    const authClient = this.getAuthServiceClient();
    if (authClient) {
      try {
        for (const role of requiredRoles) {
          const hasRole = await authClient.hasRole(user.sub, role);
          if (hasRole) {
            this.logger.debug(
              `User ${user.sub} granted access via auth-service for role: ${role}`,
            );
            return true;
          }
        }
      } catch (e) {
        this.logger.warn(`Auth-service role check failed: ${e.message}`);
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
