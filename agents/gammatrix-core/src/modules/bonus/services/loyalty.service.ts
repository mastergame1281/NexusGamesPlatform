import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LoyaltyTier } from '../entities/loyalty-tier.entity';
import { PlayerLoyalty } from '../entities/player-loyalty.entity';
import { BonusService } from './bonus.service';
import { NotificationService } from './notification.service';

@Injectable()
export class LoyaltyService {
  constructor(
    @InjectRepository(LoyaltyTier)
    private loyaltyTierRepo: Repository<LoyaltyTier>,
    @InjectRepository(PlayerLoyalty)
    private playerLoyaltyRepo: Repository<PlayerLoyalty>,
    private bonusService: BonusService,
    private notificationService: NotificationService,
  ) {}

  // Tier Management
  async createTier(data: Partial<LoyaltyTier>): Promise<LoyaltyTier> {
    return this.loyaltyTierRepo.save(this.loyaltyTierRepo.create(data));
  }

  async updateTier(id: string, data: Partial<LoyaltyTier>): Promise<LoyaltyTier> {
    await this.loyaltyTierRepo.update(id, data);
    const tier = await this.loyaltyTierRepo.findOne({ where: { id } });
    if (!tier) throw new NotFoundException('Loyalty tier not found');
    return tier;
  }

  async getTiers(tenantId: string): Promise<LoyaltyTier[]> {
    return this.loyaltyTierRepo.find({
      where: { tenantId, isActive: true },
      order: { level: 'ASC' },
    });
  }

  async getTier(id: string): Promise<LoyaltyTier> {
    const tier = await this.loyaltyTierRepo.findOne({ where: { id } });
    if (!tier) throw new NotFoundException('Loyalty tier not found');
    return tier;
  }

  // Player Loyalty Management
  async initializePlayerLoyalty(playerId: string, tenantId: string): Promise<PlayerLoyalty> {
    // Get the first tier (Bronze/Entry level)
    const firstTier = await this.loyaltyTierRepo.findOne({
      where: { tenantId, level: 1 },
      order: { level: 'ASC' },
    });

    if (!firstTier) {
      throw new Error('No loyalty tiers configured');
    }

    const playerLoyalty = this.playerLoyaltyRepo.create({
      playerId,
      currentTierId: firstTier.id,
      currentLevel: 1,
      totalPoints: 0,
      availablePoints: 0,
      redeemedPoints: 0,
      lifetimePoints: 0,
      totalWagered: 0,
      totalDeposited: 0,
      tierHistory: [
        {
          tierId: firstTier.id,
          tierName: firstTier.name,
          achievedAt: new Date(),
        },
      ],
    });

    return this.playerLoyaltyRepo.save(playerLoyalty);
  }

  async getPlayerLoyalty(playerId: string): Promise<PlayerLoyalty> {
    const loyalty = await this.playerLoyaltyRepo.findOne({
      where: { playerId },
      relations: ['currentTier'],
    });

    if (!loyalty) {
      throw new NotFoundException('Player loyalty not found');
    }

    return loyalty;
  }

  async awardPoints(
    playerId: string,
    points: number,
    source: string,
    metadata?: any,
  ): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);

    const newTotalPoints = Number(playerLoyalty.totalPoints) + points;
    const newAvailablePoints = Number(playerLoyalty.availablePoints) + points;
    const newLifetimePoints = Number(playerLoyalty.lifetimePoints) + points;

    await this.playerLoyaltyRepo.update(playerLoyalty.id, {
      totalPoints: newTotalPoints,
      availablePoints: newAvailablePoints,
      lifetimePoints: newLifetimePoints,
    });

    // Check for tier upgrade
    await this.checkTierUpgrade(playerId);
  }

  async redeemPoints(playerId: string, points: number, reason: string): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);

    if (Number(playerLoyalty.availablePoints) < points) {
      throw new Error('Insufficient points');
    }

    await this.playerLoyaltyRepo.update(playerLoyalty.id, {
      availablePoints: Number(playerLoyalty.availablePoints) - points,
      redeemedPoints: Number(playerLoyalty.redeemedPoints) + points,
    });
  }

  async trackWagering(playerId: string, amount: number): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    // Calculate points based on tier multiplier
    const pointsMultiplier = tier.benefits.pointsMultiplier || 1;
    const pointsEarned = Math.floor((amount / 10) * pointsMultiplier); // 1 point per $10 wagered

    await this.playerLoyaltyRepo.update(playerLoyalty.id, {
      totalWagered: Number(playerLoyalty.totalWagered) + amount,
    });

    if (pointsEarned > 0) {
      await this.awardPoints(playerId, pointsEarned, 'wagering', { amount });
    }
  }

  async trackDeposit(playerId: string, amount: number): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);

    await this.playerLoyaltyRepo.update(playerLoyalty.id, {
      totalDeposited: Number(playerLoyalty.totalDeposited) + amount,
    });

    // Award deposit points (e.g., 1 point per $1 deposited)
    const pointsEarned = Math.floor(amount);
    if (pointsEarned > 0) {
      await this.awardPoints(playerId, pointsEarned, 'deposit', { amount });
    }
  }

  private async checkTierUpgrade(playerId: string): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const currentTier = await this.getTier(playerLoyalty.currentTierId);

    // Get next tier
    const nextTier = await this.loyaltyTierRepo.findOne({
      where: {
        tenantId: currentTier.tenantId,
        level: currentTier.level + 1,
        isActive: true,
      },
    });

    if (!nextTier) return; // Already at highest tier

    // Check if player qualifies for upgrade
    if (Number(playerLoyalty.totalPoints) >= nextTier.pointsRequired) {
      await this.upgradeTier(playerId, nextTier);
    } else {
      // Update points to next tier
      const pointsToNext = nextTier.pointsRequired - Number(playerLoyalty.totalPoints);
      await this.playerLoyaltyRepo.update(playerLoyalty.id, {
        pointsToNextTier: pointsToNext,
      });
    }
  }

  private async upgradeTier(playerId: string, newTier: LoyaltyTier): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);

    // Update tier history
    const tierHistory = playerLoyalty.tierHistory || [];
    tierHistory.push({
      tierId: newTier.id,
      tierName: newTier.name,
      achievedAt: new Date(),
    });

    await this.playerLoyaltyRepo.update(playerLoyalty.id, {
      currentTierId: newTier.id,
      currentLevel: newTier.level,
      tierUpgradedAt: new Date(),
      tierHistory,
      pointsToNextTier: 0,
    });

    // Award tier upgrade bonus
    await this.awardTierUpgradeBonus(playerId, newTier);

    // Send notification
    await this.notificationService.sendLevelUpNotification(playerId, newTier);
  }

  private async awardTierUpgradeBonus(playerId: string, tier: LoyaltyTier): Promise<void> {
    const benefits = tier.benefits;

    // Award welcome bonus for new tier if configured
    if (benefits.exclusiveBonuses?.length) {
      for (const bonusTemplateId of benefits.exclusiveBonuses) {
        await this.bonusService.awardBonus(playerId, bonusTemplateId, {
          metadata: { source: 'tier_upgrade', tierId: tier.id },
        });
      }
    }
  }

  async calculateCashback(playerId: string, wagerAmount: number): Promise<number> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    const cashbackPercent = tier.benefits.cashbackPercent || 0;
    return (wagerAmount * cashbackPercent) / 100;
  }

  async awardWeeklyBonus(playerId: string): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    if (tier.benefits.weeklyBonus) {
      // Award weekly bonus points or bonus template
      await this.awardPoints(playerId, tier.benefits.weeklyBonus, 'weekly_bonus');
    }
  }

  async awardMonthlyBonus(playerId: string): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    if (tier.benefits.monthlyBonus) {
      await this.awardPoints(playerId, tier.benefits.monthlyBonus, 'monthly_bonus');
    }
  }

  async awardBirthdayBonus(playerId: string): Promise<void> {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    if (tier.benefits.birthdayBonus) {
      await this.awardPoints(playerId, tier.benefits.birthdayBonus, 'birthday_bonus');
    }
  }

  async getLoyaltyStats(playerId: string) {
    const playerLoyalty = await this.getPlayerLoyalty(playerId);
    const tier = await this.getTier(playerLoyalty.currentTierId);

    const tiers = await this.getTiers(tier.tenantId);
    const nextTier = tiers.find(t => t.level === tier.level + 1);

    return {
      currentTier: tier,
      nextTier,
      totalPoints: playerLoyalty.totalPoints,
      availablePoints: playerLoyalty.availablePoints,
      redeemedPoints: playerLoyalty.redeemedPoints,
      lifetimePoints: playerLoyalty.lifetimePoints,
      pointsToNextTier: nextTier
        ? nextTier.pointsRequired - Number(playerLoyalty.totalPoints)
        : 0,
      progressToNextTier: nextTier
        ? (Number(playerLoyalty.totalPoints) / nextTier.pointsRequired) * 100
        : 100,
      totalWagered: playerLoyalty.totalWagered,
      totalDeposited: playerLoyalty.totalDeposited,
      benefits: tier.benefits,
      tierHistory: playerLoyalty.tierHistory,
    };
  }
}
