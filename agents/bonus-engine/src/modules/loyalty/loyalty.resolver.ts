import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { LoyaltyService } from './loyalty.service';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { PlayerLoyalty } from './entities/player-loyalty.entity';
import { CreateLoyaltyTierInput, UpdateLoyaltyTierInput, AwardPointsInput } from './dto/loyalty.input';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Resolver()
export class LoyaltyResolver {
  constructor(
    private readonly loyaltyService: LoyaltyService,
    @InjectRepository(LoyaltyTier)
    private tierRepo: Repository<LoyaltyTier>,
  ) {}

  // ==================== QUERIES ====================

  @Query(() => [LoyaltyTier], { name: 'loyaltyTiers' })
  async getLoyaltyTiers(): Promise<LoyaltyTier[]> {
    return this.loyaltyService.getAllTiers();
  }

  @Query(() => LoyaltyTier, { name: 'loyaltyTier', nullable: true })
  async getLoyaltyTier(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<LoyaltyTier | null> {
    return this.tierRepo.findOne({ where: { id } });
  }

  @Query(() => PlayerLoyalty, { name: 'playerLoyalty' })
  async getPlayerLoyalty(
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<PlayerLoyalty> {
    return this.loyaltyService.getPlayerLoyalty(playerId);
  }

  // ==================== MUTATIONS ====================

  @Mutation(() => LoyaltyTier)
  async createLoyaltyTier(
    @Args('input') input: CreateLoyaltyTierInput,
  ): Promise<LoyaltyTier> {
    const tier = this.tierRepo.create({
      name: input.name,
      level: input.level,
      pointsRequired: input.pointsRequired,
      pointsMultiplier: input.pointsMultiplier,
      cashbackRate: input.cashbackRate,
      benefits: input.benefits || {},
      color: input.color,
      iconUrl: input.iconUrl,
    });
    return this.tierRepo.save(tier);
  }

  @Mutation(() => LoyaltyTier)
  async updateLoyaltyTier(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateLoyaltyTierInput,
  ): Promise<LoyaltyTier> {
    const tier = await this.tierRepo.findOne({ where: { id } });
    if (!tier) {
      throw new Error('Loyalty tier not found');
    }

    Object.assign(tier, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.pointsRequired !== undefined && { pointsRequired: input.pointsRequired }),
      ...(input.pointsMultiplier !== undefined && { pointsMultiplier: input.pointsMultiplier }),
      ...(input.cashbackRate !== undefined && { cashbackRate: input.cashbackRate }),
      ...(input.benefits !== undefined && { benefits: input.benefits }),
      ...(input.color !== undefined && { color: input.color }),
      ...(input.iconUrl !== undefined && { iconUrl: input.iconUrl }),
    });

    return this.tierRepo.save(tier);
  }

  @Mutation(() => Boolean)
  async deleteLoyaltyTier(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    const result = await this.tierRepo.delete(id);
    return (result.affected ?? 0) > 0;
  }

  @Mutation(() => PlayerLoyalty)
  async awardLoyaltyPoints(
    @Args('input') input: AwardPointsInput,
  ): Promise<PlayerLoyalty> {
    return this.loyaltyService.awardPoints(input.playerId, input.points, input.reason);
  }

  @Mutation(() => Number)
  async redeemCashback(
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<number> {
    return this.loyaltyService.redeemCashback(playerId);
  }

  @Mutation(() => PlayerLoyalty)
  async initializePlayerLoyalty(
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<PlayerLoyalty> {
    return this.loyaltyService.initializePlayerLoyalty(playerId);
  }
}
