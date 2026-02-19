import { Injectable, Logger, Optional, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Achievement } from './entities/achievement.entity';
import { PlayerAchievement } from './entities/player-achievement.entity';
import { PlayerLevel } from './entities/player-level.entity';
import { Leaderboard, LeaderboardType, LeaderboardMetric } from './entities/leaderboard.entity';
import { LeaderboardEntry } from './entities/leaderboard-entry.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import * as dayjs from 'dayjs';

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);

  constructor(
    @InjectRepository(Achievement)
    private achievementRepo: Repository<Achievement>,
    @InjectRepository(PlayerAchievement)
    private playerAchievementRepo: Repository<PlayerAchievement>,
    @InjectRepository(PlayerLevel)
    private playerLevelRepo: Repository<PlayerLevel>,
    @InjectRepository(Leaderboard)
    private leaderboardRepo: Repository<Leaderboard>,
    @InjectRepository(LeaderboardEntry)
    private leaderboardEntryRepo: Repository<LeaderboardEntry>,
    private eventEmitter: EventEmitter2,
    @Optional() private kafkaService?: KafkaService,
  ) {}

  async awardPoints(
    playerId: string,
    tenantIdOrPoints: string | number,
    pointsOrReason?: number | string,
    reason?: string,
  ): Promise<PlayerLevel | null> {
    // Handle backward compatible signature: awardPoints(playerId, points, reason)
    // and new signature: awardPoints(playerId, tenantId, points, reason)
    let tenantId: string | undefined;
    let points: number;
    let actualReason: string;

    if (typeof tenantIdOrPoints === 'number') {
      // Old signature: (playerId, points, reason)
      points = tenantIdOrPoints;
      actualReason = pointsOrReason as string;
      tenantId = undefined;
    } else {
      // New signature: (playerId, tenantId, points, reason)
      tenantId = tenantIdOrPoints;
      points = pointsOrReason as number;
      actualReason = reason as string;
    }

    // Try to find existing player level
    let playerLevel = await this.playerLevelRepo.findOne({ where: { playerId } });

    if (!playerLevel) {
      if (!tenantId) {
        this.logger.warn(`Cannot create player level for ${playerId}: tenantId required for new records`);
        return null;
      }
      playerLevel = this.playerLevelRepo.create({
        playerId,
        tenantId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: this.calculatePointsForLevel(2),
      });
    }

    playerLevel.totalPoints += points;
    playerLevel.currentLevelPoints += points;

    while (playerLevel.currentLevelPoints >= playerLevel.pointsToNextLevel) {
      playerLevel.currentLevelPoints -= playerLevel.pointsToNextLevel;
      playerLevel.currentLevel++;
      playerLevel.pointsToNextLevel = this.calculatePointsForLevel(playerLevel.currentLevel + 1);

      this.eventEmitter.emit('player.levelUp', {
        playerId,
        newLevel: playerLevel.currentLevel,
      });
    }

    await this.playerLevelRepo.save(playerLevel);

    this.eventEmitter.emit('player.pointsAwarded', {
      playerId,
      points,
      reason: actualReason,
      currentLevel: playerLevel.currentLevel,
    });

    return playerLevel;
  }

  async checkAchievements(playerId: string, metric: string, value: number): Promise<void> {
    const achievements = await this.achievementRepo.find({
      where: { isActive: true },
    });

    for (const achievement of achievements) {
      if (achievement.criteria.metric !== metric) continue;

      let playerAchievement = await this.playerAchievementRepo.findOne({
        where: { playerId, achievementId: achievement.id },
      });

      if (!playerAchievement) {
        playerAchievement = this.playerAchievementRepo.create({
          playerId,
          achievementId: achievement.id,
          progress: 0,
        });
      }

      if (playerAchievement.isCompleted) continue;

      playerAchievement.progress = value;

      if (value >= achievement.criteria.threshold) {
        playerAchievement.isCompleted = true;
        playerAchievement.completedAt = new Date();

        await this.playerAchievementRepo.save(playerAchievement);
        await this.awardPoints(playerId, achievement.pointsReward, `Achievement: ${achievement.name}`);

        this.eventEmitter.emit('achievement.unlocked', {
          playerId,
          achievementId: achievement.id,
          achievementName: achievement.name,
          pointsAwarded: achievement.pointsReward,
        });
      } else {
        await this.playerAchievementRepo.save(playerAchievement);
      }
    }
  }

  async getPlayerAchievements(playerId: string, tenantId?: string) {
    const qb = this.playerAchievementRepo
      .createQueryBuilder('pa')
      .leftJoinAndSelect('pa.achievement', 'achievement')
      .where('pa.playerId = :playerId', { playerId });

    if (tenantId) {
      qb.andWhere('pa.tenantId = :tenantId', { tenantId });
    }

    return qb.getMany();
  }

  /**
   * Get or create player level (for Kafka listener)
   */
  async getOrCreatePlayerLevel(playerId: string, tenantId?: string): Promise<PlayerLevel | null> {
    // Try to find by playerId first (for backward compatibility)
    let playerLevel = await this.playerLevelRepo.findOne({ where: { playerId } });

    if (!playerLevel && tenantId) {
      playerLevel = this.playerLevelRepo.create({
        playerId,
        tenantId,
        currentLevel: 1,
        totalPoints: 0,
        currentLevelPoints: 0,
        pointsToNextLevel: this.calculatePointsForLevel(2),
      });
      await this.playerLevelRepo.save(playerLevel);
    }

    return playerLevel;
  }

  /**
   * Check achievements based on type and context (for Kafka listener)
   */
  async checkAchievementsByType(playerId: string, type: string, context: { amount?: number } = {}): Promise<void> {
    // Map type to metric
    const metricMap: Record<string, string> = {
      WIN: 'total_wins',
      BET: 'total_bets',
      DEPOSIT: 'total_deposits',
    };

    const metric = metricMap[type] || type.toLowerCase();

    if (context.amount) {
      await this.checkAchievementsByMetric(playerId, metric, context.amount);
    }
  }

  private async checkAchievementsByMetric(playerId: string, metric: string, value: number): Promise<void> {
    const achievements = await this.achievementRepo.find({
      where: { isActive: true },
    });

    for (const achievement of achievements) {
      if (achievement.criteria?.metric !== metric) continue;

      let playerAchievement = await this.playerAchievementRepo.findOne({
        where: { playerId, achievementId: achievement.id },
      });

      if (!playerAchievement) {
        playerAchievement = this.playerAchievementRepo.create({
          playerId,
          achievementId: achievement.id,
          progress: 0,
        });
      }

      if (playerAchievement.isCompleted) continue;

      playerAchievement.progress = value;

      if (value >= (achievement.criteria?.threshold || 0)) {
        playerAchievement.isCompleted = true;
        playerAchievement.completedAt = new Date();

        await this.playerAchievementRepo.save(playerAchievement);
        await this.awardPoints(playerId, achievement.pointsReward, `Achievement: ${achievement.name}`);

        this.eventEmitter.emit('achievement.unlocked', {
          playerId,
          achievementId: achievement.id,
          achievementName: achievement.name,
          pointsAwarded: achievement.pointsReward,
        });

        // Publish to Kafka
        this.kafkaService?.publishAchievementUnlocked({
          playerId,
          achievementId: achievement.id,
          achievementName: achievement.name,
        });
      } else {
        await this.playerAchievementRepo.save(playerAchievement);
      }
    }
  }

  async updateLeaderboard(
    leaderboardId: string,
    playerId: string,
    playerName: string,
    score: number,
  ): Promise<void> {
    let entry = await this.leaderboardEntryRepo.findOne({
      where: { leaderboardId, playerId },
    });

    if (!entry) {
      entry = this.leaderboardEntryRepo.create({
        leaderboardId,
        playerId,
        playerName,
        score,
      });
    } else {
      entry.score = score;
    }

    await this.leaderboardEntryRepo.save(entry);
    await this.recalculateRanks(leaderboardId);
  }

  async getLeaderboard(leaderboardId: string, limit = 100) {
    return this.leaderboardEntryRepo.find({
      where: { leaderboardId },
      order: { rank: 'ASC' },
      take: limit,
    });
  }

  async getPlayerRank(leaderboardId: string, playerId: string) {
    const entry = await this.leaderboardEntryRepo.findOne({
      where: { leaderboardId, playerId },
    });

    return entry?.rank || null;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async recalculateAllLeaderboards() {
    const activeLeaderboards = await this.leaderboardRepo.find({
      where: { isActive: true },
    });

    for (const leaderboard of activeLeaderboards) {
      await this.recalculateRanks(leaderboard.id);
    }
  }

  private async recalculateRanks(leaderboardId: string): Promise<void> {
    const entries = await this.leaderboardEntryRepo.find({
      where: { leaderboardId },
      order: { score: 'DESC' },
    });

    let rank = 1;
    for (const entry of entries) {
      entry.rank = rank++;
      await this.leaderboardEntryRepo.save(entry);
    }
  }

  async createLeaderboard(tenantId: string, data: Partial<Leaderboard>): Promise<Leaderboard> {
    // Check for duplicate leaderboard (same tenant, type, metric, and period)
    const existingLeaderboard = await this.leaderboardRepo.findOne({
      where: {
        tenantId,
        type: data.type,
        metric: data.metric,
        period: data.period,
      },
    });

    if (existingLeaderboard) {
      throw new BadRequestException(
        `Leaderboard for ${data.type} ${data.metric} in period ${data.period} already exists`
      );
    }

    // Validate dates (they should already be Date objects from controller)
    if (!data.startDate || !data.endDate) {
      throw new BadRequestException('Start date and end date are required');
    }

    const startDate = data.startDate instanceof Date ? data.startDate : new Date(data.startDate);
    const endDate = data.endDate instanceof Date ? data.endDate : new Date(data.endDate);

    if (endDate <= startDate) {
      throw new BadRequestException('End date must be after start date');
    }

    const leaderboard = this.leaderboardRepo.create({
      ...data,
      tenantId,
      isActive: data.isActive !== undefined ? data.isActive : true,
    });

    const savedLeaderboard = await this.leaderboardRepo.save(leaderboard);

    this.eventEmitter.emit('leaderboard.created', {
      tenantId,
      leaderboardId: savedLeaderboard.id,
      type: savedLeaderboard.type,
      metric: savedLeaderboard.metric,
    });

    this.logger.log(
      `Created leaderboard ${savedLeaderboard.id} for tenant ${tenantId}: ${savedLeaderboard.name}`
    );

    return savedLeaderboard;
  }

  private calculatePointsForLevel(level: number): number {
    const basePoints = parseInt(process.env.POINTS_PER_LEVEL || '1000');
    return Math.floor(basePoints * Math.pow(1.1, level - 1));
  }

  // ============================================
  // Achievement CRUD Operations
  // ============================================

  /**
   * List all achievements for a tenant
   */
  async listAchievements(tenantId: string, options?: { isActive?: boolean }): Promise<Achievement[]> {
    const whereCondition: any = { tenantId };
    if (options?.isActive !== undefined) {
      whereCondition.isActive = options.isActive;
    }

    return this.achievementRepo.find({
      where: whereCondition,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get achievement by ID
   */
  async getAchievementById(tenantId: string, id: string): Promise<Achievement> {
    const achievement = await this.achievementRepo.findOne({
      where: { id, tenantId },
    });

    if (!achievement) {
      throw new NotFoundException('Achievement not found');
    }

    return achievement;
  }

  /**
   * Create a new achievement
   */
  async createAchievement(tenantId: string, data: Partial<Achievement>): Promise<Achievement> {
    // Validate criteria
    if (!data.criteria || !data.criteria.metric || !data.criteria.threshold) {
      throw new BadRequestException('Achievement criteria must include metric and threshold');
    }

    const achievement = this.achievementRepo.create({
      ...data,
      tenantId,
      isActive: data.isActive !== undefined ? data.isActive : true,
    });

    const savedAchievement = await this.achievementRepo.save(achievement);

    this.eventEmitter.emit('achievement.created', {
      tenantId,
      achievementId: savedAchievement.id,
      name: savedAchievement.name,
      type: savedAchievement.type,
    });

    this.logger.log(`Created achievement ${savedAchievement.id} for tenant ${tenantId}: ${savedAchievement.name}`);

    return savedAchievement;
  }

  /**
   * Update an achievement
   */
  async updateAchievement(tenantId: string, id: string, updates: Partial<Achievement>): Promise<Achievement> {
    const achievement = await this.achievementRepo.findOne({
      where: { id, tenantId },
    });

    if (!achievement) {
      throw new NotFoundException('Achievement not found');
    }

    // Prevent tenantId from being updated
    delete updates.tenantId;

    Object.assign(achievement, updates);
    const updatedAchievement = await this.achievementRepo.save(achievement);

    this.eventEmitter.emit('achievement.updated', {
      tenantId,
      achievementId: updatedAchievement.id,
      name: updatedAchievement.name,
    });

    this.logger.log(`Updated achievement ${id} for tenant ${tenantId}`);

    return updatedAchievement;
  }

  /**
   * Delete an achievement
   */
  async deleteAchievement(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    const achievement = await this.achievementRepo.findOne({
      where: { id, tenantId },
    });

    if (!achievement) {
      throw new NotFoundException('Achievement not found');
    }

    // Check if any players have this achievement
    const playersWithAchievement = await this.playerAchievementRepo.count({
      where: { achievementId: id },
    });

    if (playersWithAchievement > 0) {
      // Soft delete - just deactivate
      achievement.isActive = false;
      await this.achievementRepo.save(achievement);
      this.logger.log(`Deactivated achievement ${id} (${playersWithAchievement} players have it)`);
    } else {
      await this.achievementRepo.remove(achievement);
      this.logger.log(`Deleted achievement ${id} for tenant ${tenantId}`);
    }

    this.eventEmitter.emit('achievement.deleted', {
      tenantId,
      achievementId: id,
    });

    return { deleted: true };
  }

  // ============================================
  // Leaderboard List Operations
  // ============================================

  /**
   * List all leaderboards for a tenant
   */
  async listLeaderboards(tenantId: string, options?: { isActive?: boolean }): Promise<Leaderboard[]> {
    const whereCondition: any = { tenantId };
    if (options?.isActive !== undefined) {
      whereCondition.isActive = options.isActive;
    }

    return this.leaderboardRepo.find({
      where: whereCondition,
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get leaderboard by ID with entries count
   */
  async getLeaderboardById(tenantId: string, id: string): Promise<Leaderboard & { entriesCount: number }> {
    const leaderboard = await this.leaderboardRepo.findOne({
      where: { id, tenantId },
    });

    if (!leaderboard) {
      throw new NotFoundException('Leaderboard not found');
    }

    const entriesCount = await this.leaderboardEntryRepo.count({
      where: { leaderboardId: id },
    });

    return { ...leaderboard, entriesCount };
  }

  /**
   * Update a leaderboard
   */
  async updateLeaderboardConfig(tenantId: string, id: string, updates: Partial<Leaderboard>): Promise<Leaderboard> {
    const leaderboard = await this.leaderboardRepo.findOne({
      where: { id, tenantId },
    });

    if (!leaderboard) {
      throw new NotFoundException('Leaderboard not found');
    }

    // Prevent tenantId from being updated
    delete updates.tenantId;

    Object.assign(leaderboard, updates);
    const updatedLeaderboard = await this.leaderboardRepo.save(leaderboard);

    this.eventEmitter.emit('leaderboard.updated', {
      tenantId,
      leaderboardId: id,
    });

    return updatedLeaderboard;
  }

  /**
   * Delete a leaderboard
   */
  async deleteLeaderboard(tenantId: string, id: string): Promise<{ deleted: boolean }> {
    const leaderboard = await this.leaderboardRepo.findOne({
      where: { id, tenantId },
    });

    if (!leaderboard) {
      throw new NotFoundException('Leaderboard not found');
    }

    // Delete all entries first
    await this.leaderboardEntryRepo.delete({ leaderboardId: id });

    // Then delete the leaderboard
    await this.leaderboardRepo.remove(leaderboard);

    this.eventEmitter.emit('leaderboard.deleted', {
      tenantId,
      leaderboardId: id,
    });

    this.logger.log(`Deleted leaderboard ${id} for tenant ${tenantId}`);

    return { deleted: true };
  }
}
