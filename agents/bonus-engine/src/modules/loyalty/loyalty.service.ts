import { Injectable, NotFoundException, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { PlayerLoyalty } from './entities/player-loyalty.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';

@Injectable()
export class LoyaltyService {
  private readonly logger = new Logger(LoyaltyService.name);

  constructor(
    @InjectRepository(LoyaltyTier)
    private tierRepo: Repository<LoyaltyTier>,
    @InjectRepository(PlayerLoyalty)
    private playerLoyaltyRepo: Repository<PlayerLoyalty>,
    private eventEmitter: EventEmitter2,
    @Optional() private kafkaService?: KafkaService,
  ) {}

  async initializePlayerLoyalty(playerId: string, tenantId?: string): Promise<PlayerLoyalty | null> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;
    const existingLoyalty = await this.playerLoyaltyRepo.findOne({ where });
    if (existingLoyalty) return existingLoyalty;

    // Find basic tier, preferring the tenant's tier if tenantId is provided
    const tierWhere: any = { level: 1 };
    if (tenantId) tierWhere.tenantId = tenantId;
    const basicTier = await this.tierRepo.findOne({ where: tierWhere });
    if (!basicTier) {
      this.logger.warn(`No basic loyalty tier (level 1) found${tenantId ? ` for tenant ${tenantId}` : ''}. Skipping loyalty initialization for player ${playerId}. Create loyalty tiers via POST /api/v1/loyalty/tiers first.`);
      return null;
    }

    const playerLoyalty = this.playerLoyaltyRepo.create({
      playerId,
      tenantId: tenantId || basicTier.tenantId,
      tierId: basicTier.id,
      loyaltyPoints: 0,
      lifetimePoints: 0,
    });

    return this.playerLoyaltyRepo.save(playerLoyalty);
  }

  async awardLoyaltyPoints(playerId: string, points: number, source: string, tenantId?: string): Promise<PlayerLoyalty | null> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;
    let playerLoyalty = await this.playerLoyaltyRepo.findOne({
      where,
      relations: ['tier'],
    });

    if (!playerLoyalty) {
      const initialized = await this.initializePlayerLoyalty(playerId, tenantId);
      if (!initialized) {
        this.logger.debug(`Skipping loyalty points award for player ${playerId}: no loyalty tiers configured`);
        return null;
      }
      playerLoyalty = await this.playerLoyaltyRepo.findOne({
        where,
        relations: ['tier'],
      });
      if (!playerLoyalty) {
        this.logger.error(`Failed to load player loyalty after initialization for ${playerId}`);
        return null;
      }
    }

    const multipliedPoints = points * playerLoyalty.tier.pointsMultiplier;
    playerLoyalty.loyaltyPoints += multipliedPoints;
    playerLoyalty.lifetimePoints += multipliedPoints;

    const upgraded = await this.checkTierUpgrade(playerLoyalty);

    await this.playerLoyaltyRepo.save(playerLoyalty);

    this.eventEmitter.emit('loyalty.pointsAwarded', {
      playerId,
      points: multipliedPoints,
      source,
      tierUpgraded: upgraded,
    });

    return playerLoyalty;
  }

  async calculateCashback(playerId: string, wageringAmount: number): Promise<number> {
    const playerLoyalty = await this.playerLoyaltyRepo.findOne({
      where: { playerId },
      relations: ['tier'],
    });

    if (!playerLoyalty) return 0;

    const cashback = (wageringAmount * playerLoyalty.tier.cashbackRate) / 100;
    playerLoyalty.cashbackEarned += cashback;
    await this.playerLoyaltyRepo.save(playerLoyalty);

    return cashback;
  }

  async redeemCashback(playerId: string): Promise<number> {
    const playerLoyalty = await this.playerLoyaltyRepo.findOne({ where: { playerId } });
    if (!playerLoyalty) throw new NotFoundException('Player loyalty not found');

    const available = playerLoyalty.cashbackEarned - playerLoyalty.cashbackRedeemed;
    if (available <= 0) return 0;

    playerLoyalty.cashbackRedeemed += available;
    await this.playerLoyaltyRepo.save(playerLoyalty);

    this.eventEmitter.emit('loyalty.cashbackRedeemed', {
      playerId,
      amount: available,
    });

    return available;
  }

  async getPlayerLoyalty(playerId: string, tenantId?: string): Promise<any> {
    const where: any = { playerId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    const playerLoyalty = await this.playerLoyaltyRepo.findOne({
      where,
      relations: ['tier'],
    });

    // If no loyalty record exists, return default Bronze level
    if (!playerLoyalty) {
      this.logger.log(`No loyalty record found for player ${playerId}, returning defaults`);
      return {
        vipLevel: 'Bronze',
        loyaltyPoints: 0,
        nextLevelPoints: 1000,
        benefits: [],
      };
    }

    // Calculate next level points
    const nextTier = await this.tierRepo.findOne({
      where: { level: playerLoyalty.tier.level + 1 },
    });
    const nextLevelPoints = nextTier ? nextTier.pointsRequired : playerLoyalty.tier.pointsRequired;

    // Transform entity to API response format
    const benefits = [];
    if (playerLoyalty.tier.benefits) {
      if (playerLoyalty.tier.benefits.monthlyBonus) benefits.push(`Monthly Bonus: ${playerLoyalty.tier.benefits.monthlyBonus}`);
      if (playerLoyalty.tier.benefits.birthdayBonus) benefits.push(`Birthday Bonus: ${playerLoyalty.tier.benefits.birthdayBonus}`);
      if (playerLoyalty.tier.benefits.dedicatedManager) benefits.push('Dedicated Account Manager');
      if (playerLoyalty.tier.benefits.fasterWithdrawals) benefits.push('Faster Withdrawals');
      if (playerLoyalty.tier.benefits.exclusiveEvents) benefits.push('Exclusive Events Access');
      if (playerLoyalty.tier.benefits.customLimits) benefits.push('Custom Betting Limits');
    }

    return {
      vipLevel: playerLoyalty.tier.name,
      loyaltyPoints: Number(playerLoyalty.loyaltyPoints),
      nextLevelPoints: Number(nextLevelPoints),
      benefits,
    };
  }

  /**
   * Get or create player loyalty (alias for Kafka listener)
   */
  async getOrCreatePlayerLoyalty(playerId: string, tenantId?: string): Promise<PlayerLoyalty | null> {
    const where: any = { playerId };
    if (tenantId) where.tenantId = tenantId;
    const playerLoyalty = await this.playerLoyaltyRepo.findOne({
      where,
      relations: ['tier'],
    });

    if (!playerLoyalty) {
      return this.initializePlayerLoyalty(playerId, tenantId);
    }

    return playerLoyalty;
  }

  /**
   * Award points (alias for Kafka listener)
   */
  async awardPoints(playerId: string, points: number, reason: string, tenantId?: string): Promise<PlayerLoyalty | null> {
    const result = await this.awardLoyaltyPoints(playerId, points, reason, tenantId);

    if (!result) {
      return null;
    }

    // Publish to Kafka
    this.kafkaService?.publishLoyaltyPointsAwarded({
      playerId,
      points,
      reason,
    });

    return result;
  }

  async getAllTiers(tenantId?: string): Promise<LoyaltyTier[]> {
    const where: any = {};
    if (tenantId) {
      where.tenantId = tenantId;
    }
    return this.tierRepo.find({ where, order: { level: 'ASC' } });
  }

  async createTier(tenantId: string, data: Partial<LoyaltyTier>): Promise<LoyaltyTier> {
    // Check for duplicate level within tenant
    const existingTier = await this.tierRepo.findOne({
      where: { tenantId, level: data.level },
    });

    if (existingTier) {
      throw new NotFoundException(`Tier with level ${data.level} already exists for this tenant`);
    }

    const tier = this.tierRepo.create({ ...data, tenantId });
    const savedTier = await this.tierRepo.save(tier);

    this.eventEmitter.emit('loyalty.tierCreated', {
      tenantId,
      tierId: savedTier.id,
      level: savedTier.level,
    });

    return savedTier;
  }

  async updateTier(tenantId: string, id: string, updates: Partial<LoyaltyTier>): Promise<LoyaltyTier> {
    const tier = await this.tierRepo.findOne({ where: { id, tenantId } });
    if (!tier) {
      throw new NotFoundException('Loyalty tier not found');
    }

    // Prevent tenantId from being updated
    delete updates.tenantId;

    // If updating level, check for conflicts
    if (updates.level && updates.level !== tier.level) {
      const existingTier = await this.tierRepo.findOne({
        where: { tenantId, level: updates.level },
      });
      if (existingTier && existingTier.id !== id) {
        throw new NotFoundException(`Tier with level ${updates.level} already exists for this tenant`);
      }
    }

    Object.assign(tier, updates);
    const updatedTier = await this.tierRepo.save(tier);

    this.eventEmitter.emit('loyalty.tierUpdated', {
      tenantId,
      tierId: updatedTier.id,
      level: updatedTier.level,
    });

    return updatedTier;
  }

  async deleteTier(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    const tier = await this.tierRepo.findOne({ where: { id, tenantId } });
    if (!tier) {
      throw new NotFoundException('Loyalty tier not found');
    }

    // Check if any players are using this tier
    const playersUsingTier = await this.playerLoyaltyRepo.count({ where: { tierId: id } });
    if (playersUsingTier > 0) {
      throw new NotFoundException(`Cannot delete tier: ${playersUsingTier} players are currently using this tier`);
    }

    await this.tierRepo.remove(tier);

    this.eventEmitter.emit('loyalty.tierDeleted', {
      tenantId,
      tierId: id,
      level: tier.level,
    });

    return { deleted: true };
  }

  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async processDailyBenefits() {
    const allPlayers = await this.playerLoyaltyRepo.find({ relations: ['tier'] });

    for (const player of allPlayers) {
      if (player.tier.benefits.monthlyBonus) {
        this.eventEmitter.emit('loyalty.dailyBenefit', {
          playerId: player.playerId,
          benefit: 'monthly_bonus',
          tierId: player.tierId,
        });
      }
    }
  }

  async processBirthdayBonus(playerId: string): Promise<number> {
    const playerLoyalty = await this.playerLoyaltyRepo.findOne({
      where: { playerId },
      relations: ['tier'],
    });

    if (!playerLoyalty) return 0;

    const birthdayBonus = playerLoyalty.tier.benefits.birthdayBonus || 0;

    if (birthdayBonus > 0) {
      this.eventEmitter.emit('loyalty.birthdayBonus', {
        playerId,
        amount: birthdayBonus,
        tierId: playerLoyalty.tierId,
      });
    }

    return birthdayBonus;
  }

  private async checkTierUpgrade(playerLoyalty: PlayerLoyalty): Promise<boolean> {
    const nextTier = await this.tierRepo.findOne({
      where: { level: playerLoyalty.tier.level + 1 },
    });

    if (!nextTier) return false;

    if (playerLoyalty.lifetimePoints >= nextTier.pointsRequired) {
      playerLoyalty.tierId = nextTier.id;
      playerLoyalty.lastTierUpgrade = new Date();

      this.eventEmitter.emit('loyalty.tierUpgraded', {
        playerId: playerLoyalty.playerId,
        oldTier: playerLoyalty.tier.name,
        newTier: nextTier.name,
        newLevel: nextTier.level,
      });

      return true;
    }

    return false;
  }

  /**
   * Search players by loyalty criteria with pagination
   */
  async searchPlayers(
    tenantId: string,
    options: {
      tierId?: string;
      minPoints?: number;
      maxPoints?: number;
      page?: number;
      limit?: number;
    },
  ): Promise<{
    data: Array<{
      playerId: string;
      tierName: string;
      tierLevel: number;
      loyaltyPoints: number;
      lifetimePoints: number;
      cashbackEarned: number;
      lastTierUpgrade: Date | null;
    }>;
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = options.page ?? 0;
    const limit = Math.min(options.limit ?? 20, 100);

    const queryBuilder = this.playerLoyaltyRepo
      .createQueryBuilder('pl')
      .leftJoinAndSelect('pl.tier', 'tier')
      .where('tier.tenantId = :tenantId', { tenantId });

    if (options.tierId) {
      queryBuilder.andWhere('pl.tierId = :tierId', { tierId: options.tierId });
    }

    if (options.minPoints !== undefined) {
      queryBuilder.andWhere('pl.loyaltyPoints >= :minPoints', { minPoints: options.minPoints });
    }

    if (options.maxPoints !== undefined) {
      queryBuilder.andWhere('pl.loyaltyPoints <= :maxPoints', { maxPoints: options.maxPoints });
    }

    const total = await queryBuilder.getCount();

    const players = await queryBuilder
      .orderBy('pl.lifetimePoints', 'DESC')
      .skip(page * limit)
      .take(limit)
      .getMany();

    return {
      data: players.map(pl => ({
        playerId: pl.playerId,
        tierName: pl.tier?.name || 'Unknown',
        tierLevel: pl.tier?.level || 0,
        loyaltyPoints: Number(pl.loyaltyPoints) || 0,
        lifetimePoints: Number(pl.lifetimePoints) || 0,
        cashbackEarned: Number(pl.cashbackEarned) || 0,
        lastTierUpgrade: pl.lastTierUpgrade,
      })),
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }
}
