import { Injectable, NotFoundException, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { GscPlayerMapping } from '../entities/gsc-player-mapping.entity';
import { SessionStoreService } from '../session/session-store.service';

@Injectable()
export class PlayerMappingService {
  private readonly logger = new Logger(PlayerMappingService.name);
  private readonly defaultTenantId: string;

  constructor(
    @InjectRepository(GscPlayerMapping)
    private mappingRepository: Repository<GscPlayerMapping>,
    @Inject(forwardRef(() => SessionStoreService))
    private sessionStoreService: SessionStoreService,
    private configService: ConfigService,
  ) {
    this.defaultTenantId = this.configService.get('DEFAULT_TENANT_ID', 'default');
  }

  /**
   * Get or create member account for a player
   */
  async getOrCreateMemberAccount(playerId: string, tenantId?: string): Promise<string> {
    // Check existing mapping
    const existing = await this.mappingRepository.findOne({
      where: { playerId }
    });

    if (existing) {
      // Update tenantId if not set and we have one now
      if (!existing.tenantId && tenantId) {
        await this.mappingRepository.update(existing.id, { tenantId });
      }
      return existing.memberAccount;
    }

    // Generate new member account
    const memberAccount = this.generateMemberAccount(playerId, tenantId);

    await this.mappingRepository.save({
      playerId,
      memberAccount,
      tenantId: tenantId || null,
    });

    this.logger.log(`Created member account mapping: ${playerId} -> ${memberAccount} (tenant: ${tenantId || 'none'})`);

    return memberAccount;
  }

  /**
   * Get player ID from member account
   * Falls back to session store if DB mapping not found
   */
  async getPlayerId(memberAccount: string): Promise<string> {
    // First check the DB mapping
    const mapping = await this.mappingRepository.findOne({
      where: { memberAccount }
    });

    if (mapping) {
      return mapping.playerId;
    }

    // Fallback: Check session store for active session with this member account
    const session = await this.sessionStoreService.getSessionByMemberAccount(memberAccount);
    if (session && session.playerId) {
      this.logger.log(`Found player ${session.playerId} via session for member ${memberAccount} (tenant: ${session.tenantId || 'none'})`);

      // Create the mapping for future lookups (include tenantId from session)
      try {
        await this.mappingRepository.save({
          playerId: session.playerId,
          memberAccount,
          tenantId: session.tenantId || null,
        });
        this.logger.log(`Created mapping from session: ${memberAccount} -> ${session.playerId} (tenant: ${session.tenantId || 'none'})`);
      } catch (error) {
        // Ignore duplicate key errors - mapping might have been created concurrently
        this.logger.warn(`Could not save mapping: ${error.message}`);
      }

      return session.playerId;
    }

    throw new NotFoundException(`Player not found for member_account: ${memberAccount}`);
  }

  /**
   * Check if member account exists
   */
  async memberAccountExists(memberAccount: string): Promise<boolean> {
    const count = await this.mappingRepository.count({
      where: { memberAccount }
    });
    return count > 0;
  }

  /**
   * Get member account for player ID (returns null if not found)
   */
  async getMemberAccount(playerId: string): Promise<string | null> {
    const mapping = await this.mappingRepository.findOne({
      where: { playerId }
    });

    return mapping?.memberAccount || null;
  }

  /**
   * Get tenant ID for a member account
   * Tries to get from DB mapping first, then falls back to default
   */
  async getTenantId(memberAccount: string): Promise<string | null> {
    const mapping = await this.mappingRepository.findOne({
      where: { memberAccount }
    });

    if (mapping?.tenantId) {
      return mapping.tenantId;
    }

    // Return default tenant ID from config if available
    return this.defaultTenantId || null;
  }

  /**
   * Generate unique member account
   * Format: {tenantPrefix}_{shortHash}
   * Max length: 50 characters (GSC spec)
   */
  private generateMemberAccount(playerId: string, tenantId?: string): string {
    const hash = crypto
      .createHash('sha256')
      .update(playerId)
      .digest('hex')
      .substring(0, 16);

    if (tenantId) {
      // Use first 8 chars of tenant + hash
      const tenantPrefix = tenantId.substring(0, 8);
      return `${tenantPrefix}_${hash}`;
    }

    return hash;
  }
}
