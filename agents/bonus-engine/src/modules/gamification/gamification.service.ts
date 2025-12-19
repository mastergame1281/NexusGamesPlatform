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

  async awardPoints(playerId: string, points: number, reason: string): Promise<PlayerLevel> {
    let playerLevel = await this.playerLevelRepo.findOne({ where: { playerId } });

    if (!playerLevel) {
      playerLevel = this.playerLevelRepo.create({
        playerId,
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
      reason,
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

  async getPlayerAchievements(playerId: string) {
    const achievements = await this.playerAchievementRepo
      .createQueryBuilder('pa')
      .leftJoinAndSelect('pa.achievement', 'achievement')
      .where('pa.playerId = :playerId', { playerId })
      .getMany();

    return achievements;
  }

  /**
   * Get or create player level (for Kafka listener)
   */
  async getOrCreatePlayerLevel(playerId: string): Promise<PlayerLevel> {
    let playerLevel = await this.playerLevelRepo.findOne({ where: { playerId } });

    if (!playerLevel) {
      playerLevel = this.playerLevelRepo.create({
        playerId,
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
}
