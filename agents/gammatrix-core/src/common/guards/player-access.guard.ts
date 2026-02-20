import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Player } from '../../modules/player/entities/player.entity';

/**
 * PlayerAccessGuard ensures users can only access player data they're authorized for.
 *
 * Authorization rules:
 * - Players can only access their own data (user.id === playerId)
 * - Super admins can access any player's data
 * - Tenant admins can only access players in their tenant
 * - Service accounts can access any player
 *
 * This guard expects the player ID to be in route param ':id'
 */
@Injectable()
export class PlayerAccessGuard implements CanActivate {
  private readonly logger = new Logger(PlayerAccessGuard.name);

  constructor(
    @InjectRepository(Player)
    private readonly playerRepo: Repository<Player>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    const playerId = request.params?.id || request.params?.playerId;

    if (!user) {
      throw new ForbiddenException('Authentication required');
    }

    if (!playerId) {
      // No player ID in route, allow (other guards should handle)
      return true;
    }

    // Service accounts can access any player
    // Check both type='service' and isService for backward compat
    if (user.type === 'service' || user.isService) {
      this.logger.debug(`Service account accessing player ${playerId}`);
      return true;
    }

    // Super admin can access any player
    if (this.isSuperAdmin(user)) {
      this.logger.debug(`Super admin accessing player ${playerId}`);
      return true;
    }

    // Admin users - check tenant
    // Check both type='admin'/'ADMIN' and isAdmin for backward compat
    if (user.type === 'admin' || user.type === 'ADMIN' || user.isAdmin) {
      return this.validateAdminAccess(user, playerId);
    }

    // Player users - can only access their own data
    return this.validatePlayerAccess(user, playerId);
  }

  /**
   * Validate that admin can only access players in their tenant
   */
  private async validateAdminAccess(user: any, playerId: string): Promise<boolean> {
    const player = await this.playerRepo.findOne({
      where: { id: playerId },
      select: ['id', 'tenantId'],
    });

    if (!player) {
      // Player not found - let the controller handle the 404
      return true;
    }

    if (player.tenantId !== user.tenantId) {
      this.logger.warn(
        `Admin ${user.email} (tenant: ${user.tenantId}) attempted to access player ${playerId} (tenant: ${player.tenantId})`,
      );
      throw new ForbiddenException('Cannot access players from other tenants');
    }

    this.logger.debug(`Admin ${user.email} accessing player ${playerId} in tenant ${user.tenantId}`);
    return true;
  }

  /**
   * Validate that player can only access their own data
   */
  private validatePlayerAccess(user: any, playerId: string): boolean {
    // With centralized auth, user.sub contains the player ID
    // For backward compat, also check user.id
    const userId = user.sub || user.id;

    if (userId !== playerId) {
      this.logger.warn(
        `Player ${userId} attempted to access player ${playerId}'s data`,
      );
      throw new ForbiddenException('Cannot access other player data');
    }

    this.logger.debug(`Player ${userId} accessing their own data`);
    return true;
  }

  /**
   * Check if user has super_admin role
   */
  private isSuperAdmin(user: any): boolean {
    if (Array.isArray(user.roles)) {
      return user.roles.includes('super_admin') || user.roles.includes('SUPER_ADMIN');
    }
    return false;
  }
}
