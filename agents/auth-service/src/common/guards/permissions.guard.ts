import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    // If no permissions required, allow access
    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    const userPermissions: string[] = user.permissions || [];

    // Check if user has any of the required permissions
    const hasPermission = this.checkPermissions(userPermissions, requiredPermissions);

    if (!hasPermission) {
      throw new ForbiddenException(
        `Insufficient permissions. Required: ${requiredPermissions.join(' OR ')}`,
      );
    }

    return true;
  }

  private checkPermissions(
    userPermissions: string[],
    requiredPermissions: string[],
  ): boolean {
    // Super admin wildcard
    if (userPermissions.includes('*:*')) {
      return true;
    }

    return requiredPermissions.some((required) =>
      this.hasPermission(userPermissions, required),
    );
  }

  private hasPermission(userPermissions: string[], required: string): boolean {
    const [resource, action] = required.split(':');

    // Exact match
    if (userPermissions.includes(required)) {
      return true;
    }

    // Resource wildcard (e.g., "players:*")
    if (userPermissions.includes(`${resource}:*`)) {
      return true;
    }

    // Check comma-separated actions (e.g., "players:view,edit")
    for (const perm of userPermissions) {
      const [permResource, permActions] = perm.split(':');
      if (permResource === resource) {
        const actions = permActions.split(',');
        if (actions.includes(action) || actions.includes('*')) {
          return true;
        }
      }
    }

    return false;
  }
}
