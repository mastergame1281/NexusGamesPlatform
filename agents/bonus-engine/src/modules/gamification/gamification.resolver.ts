import { Resolver, Query, Mutation, Args, ID, Int } from '@nestjs/graphql';
import { GamificationService } from './gamification.service';
import { Achievement, AchievementType, AchievementRarity } from './entities/achievement.entity';
import { PlayerAchievement } from './entities/player-achievement.entity';
import { PlayerLevel } from './entities/player-level.entity';
import { Leaderboard } from './entities/leaderboard.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';
import { CreateAchievementInput, UpdateAchievementInput } from './dto/gamification.input';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

@Resolver()
export class GamificationResolver {
  constructor(
    private readonly gamificationService: GamificationService,
    @InjectRepository(Achievement)
    private achievementRepo: Repository<Achievement>,
    @InjectRepository(Leaderboard)
    private leaderboardRepo: Repository<Leaderboard>,
    @InjectRepository(LeaderboardEntry)
    private leaderboardEntryRepo: Repository<LeaderboardEntry>,
  ) {}

  // ==================== ACHIEVEMENT QUERIES ====================

  @Query(() => [Achievement], { name: 'achievements' })
  async getAchievements(
    @Args('isActive', { nullable: true }) isActive?: boolean,
    @Args('type', { type: () => AchievementType, nullable: true }) type?: AchievementType,
  ): Promise<Achievement[]> {
    const where: any = {};
    if (isActive !== undefined) where.isActive = isActive;
    if (type) where.type = type;
    return this.achievementRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  @Query(() => Achievement, { name: 'achievement', nullable: true })
  async getAchievement(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<Achievement | null> {
    return this.achievementRepo.findOne({ where: { id } });
  }

  @Query(() => [PlayerAchievement], { name: 'playerAchievements' })
  async getPlayerAchievements(
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<PlayerAchievement[]> {
    return this.gamificationService.getPlayerAchievements(playerId);
  }

  // ==================== PLAYER LEVEL QUERIES ====================

  @Query(() => PlayerLevel, { name: 'playerLevel' })
  async getPlayerLevel(
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<PlayerLevel> {
    return this.gamificationService.getOrCreatePlayerLevel(playerId);
  }

  // ==================== LEADERBOARD QUERIES ====================

  @Query(() => [Leaderboard], { name: 'leaderboards' })
  async getLeaderboards(
    @Args('isActive', { nullable: true }) isActive?: boolean,
  ): Promise<Leaderboard[]> {
    const where: any = {};
    if (isActive !== undefined) where.isActive = isActive;
    return this.leaderboardRepo.find({ where, order: { createdAt: 'DESC' } });
  }

  @Query(() => Leaderboard, { name: 'leaderboard', nullable: true })
  async getLeaderboard(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<Leaderboard | null> {
    return this.leaderboardRepo.findOne({ where: { id } });
  }

  @Query(() => [LeaderboardEntry], { name: 'leaderboardEntries' })
  async getLeaderboardEntries(
    @Args('leaderboardId', { type: () => ID }) leaderboardId: string,
    @Args('limit', { type: () => Int, nullable: true }) limit?: number,
  ): Promise<LeaderboardEntry[]> {
    return this.gamificationService.getLeaderboard(leaderboardId, limit || 100);
  }

  @Query(() => Int, { name: 'playerRank', nullable: true })
  async getPlayerRank(
    @Args('leaderboardId', { type: () => ID }) leaderboardId: string,
    @Args('playerId', { type: () => ID }) playerId: string,
  ): Promise<number | null> {
    return this.gamificationService.getPlayerRank(leaderboardId, playerId);
  }

  // ==================== ACHIEVEMENT MUTATIONS ====================

  @Mutation(() => Achievement)
  async createAchievement(
    @Args('input') input: CreateAchievementInput,
  ): Promise<Achievement> {
    const achievement = this.achievementRepo.create({
      name: input.name,
      description: input.description,
      type: input.type,
      rarity: input.rarity || AchievementRarity.COMMON,
      iconUrl: input.iconUrl,
      pointsReward: input.pointsReward,
      criteria: input.criteria,
      isActive: input.isActive ?? true,
    });
    return this.achievementRepo.save(achievement);
  }

  @Mutation(() => Achievement)
  async updateAchievement(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateAchievementInput,
  ): Promise<Achievement> {
    const achievement = await this.achievementRepo.findOne({ where: { id } });
    if (!achievement) {
      throw new Error('Achievement not found');
    }

    Object.assign(achievement, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.description !== undefined && { description: input.description }),
      ...(input.type !== undefined && { type: input.type }),
      ...(input.rarity !== undefined && { rarity: input.rarity }),
      ...(input.iconUrl !== undefined && { iconUrl: input.iconUrl }),
      ...(input.pointsReward !== undefined && { pointsReward: input.pointsReward }),
      ...(input.criteria !== undefined && { criteria: input.criteria }),
      ...(input.isActive !== undefined && { isActive: input.isActive }),
    });

    return this.achievementRepo.save(achievement);
  }

  @Mutation(() => Boolean)
  async deleteAchievement(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<boolean> {
    const result = await this.achievementRepo.delete(id);
    return (result.affected ?? 0) > 0;
  }

  // ==================== PLAYER POINTS MUTATIONS ====================

  @Mutation(() => PlayerLevel)
  async awardPlayerPoints(
    @Args('playerId', { type: () => ID }) playerId: string,
    @Args('points', { type: () => Int }) points: number,
    @Args('reason') reason: string,
  ): Promise<PlayerLevel> {
    return this.gamificationService.awardPoints(playerId, points, reason);
  }
}
