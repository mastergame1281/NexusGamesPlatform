import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('User not authenticated');
    }

    // Check if user type matches any required role
    if (requiredRoles.includes(user.type)) {
      return true;
    }

    // Check roles array from JWT
    if (user.roles && Array.isArray(user.roles)) {
      const hasRole = user.roles.some((role: string) =>
        requiredRoles.includes(role),
      );
      if (hasRole) {
        return true;
      }
    }

    this.logger.warn(
      `User ${user.sub} denied access. Required roles: ${requiredRoles.join(', ')}`,
    );
    throw new ForbiddenException(
      `Insufficient permissions. Required roles: ${requiredRoles.join(', ')}`,
    );
  }
}
