import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { GscPlayerMapping } from '../entities/gsc-player-mapping.entity';

@Injectable()
export class PlayerMappingService {
  private readonly logger = new Logger(PlayerMappingService.name);

  constructor(
    @InjectRepository(GscPlayerMapping)
    private mappingRepository: Repository<GscPlayerMapping>
  ) {}

  /**
   * Get or create member account for a player
   */
  async getOrCreateMemberAccount(playerId: string, tenantId?: string): Promise<string> {
    // Check existing mapping
    const existing = await this.mappingRepository.findOne({
      where: { playerId }
    });

    if (existing) {
      return existing.memberAccount;
    }

    // Generate new member account
    const memberAccount = this.generateMemberAccount(playerId, tenantId);

    await this.mappingRepository.save({
      playerId,
      memberAccount
    });

    this.logger.log(`Created member account mapping: ${playerId} -> ${memberAccount}`);

    return memberAccount;
  }

  /**
   * Get player ID from member account
   */
  async getPlayerId(memberAccount: string): Promise<string> {
    const mapping = await this.mappingRepository.findOne({
      where: { memberAccount }
    });

    if (!mapping) {
      throw new NotFoundException(`Player not found for member_account: ${memberAccount}`);
    }

    return mapping.playerId;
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
