import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Achievement, AchievementType } from '../entities/achievement.entity';
import { PlayerAchievement, PlayerAchievementStatus } from '../entities/player-achievement.entity';
import { Mission, MissionType } from '../entities/mission.entity';
import { PlayerMission, PlayerMissionStatus } from '../entities/player-mission.entity';
import { Leaderboard, LeaderboardStatus } from '../entities/leaderboard.entity';
import { BonusService } from './bonus.service';
import { NotificationService } from './notification.service';

@Injectable()
export class GamificationService {
  constructor(
    @InjectRepository(Achievement)
    private achievementRepo: Repository<Achievement>,
    @InjectRepository(PlayerAchievement)
    private playerAchievementRepo: Repository<PlayerAchievement>,
    @InjectRepository(Mission)
    private missionRepo: Repository<Mission>,
    @InjectRepository(PlayerMission)
    private playerMissionRepo: Repository<PlayerMission>,
    @InjectRepository(Leaderboard)
    private leaderboardRepo: Repository<Leaderboard>,
    private bonusService: BonusService,
    private notificationService: NotificationService,
  ) {}

  // Achievement Management
  async createAchievement(data: Partial<Achievement>): Promise<Achievement> {
    return this.achievementRepo.save(this.achievementRepo.create(data));
  }

  async getPlayerAchievements(playerId: string): Promise<PlayerAchievement[]> {
    return this.playerAchievementRepo.find({
      where: { playerId },
      relations: ['achievement'],
      order: { createdAt: 'DESC' },
    });
  }

  async trackAchievementProgress(
    playerId: string,
    achievementType: AchievementType,
    value: number,
    metadata?: any,
  ): Promise<void> {
    const achievements = await this.achievementRepo.find({
      where: { achievementType, isActive: true },
    });

    for (const achievement of achievements) {
      let playerAchievement = await this.playerAchievementRepo.findOne({
        where: { playerId, achievementId: achievement.id },
      });

      if (!playerAchievement) {
        playerAchievement = this.playerAchievementRepo.create({
          playerId,
          achievementId: achievement.id,
          targetValue: achievement.completionCriteria.target,
          progress: 0,
        });
      }

      // Update progress
      const newProgress = Number(playerAchievement.progress) + value;
      const progressPercent = (newProgress / Number(playerAchievement.targetValue)) * 100;

      playerAchievement.progress = newProgress;
      playerAchievement.progressPercent = Math.min(progressPercent, 100);
      playerAchievement.metadata = { ...playerAchievement.metadata, ...metadata };

      // Check if completed
      if (newProgress >= playerAchievement.targetValue &&
          playerAchievement.status === PlayerAchievementStatus.IN_PROGRESS) {
        playerAchievement.status = PlayerAchievementStatus.COMPLETED;
        playerAchievement.completedAt = new Date();
        playerAchievement.completionCount++;

        await this.playerAchievementRepo.save(playerAchievement);
        await this.awardAchievementRewards(playerId, achievement);
        await this.notificationService.sendAchievementUnlockedNotification(
          playerId,
          achievement,
        );

        // If repeatable, reset for next completion
        if (achievement.isRepeatable) {
          await this.resetAchievement(playerAchievement);
        }
      } else {
        await this.playerAchievementRepo.save(playerAchievement);
      }
    }
  }

  async claimAchievementRewards(playerId: string, achievementId: string): Promise<void> {
    const playerAchievement = await this.playerAchievementRepo.findOne({
      where: { playerId, achievementId, status: PlayerAchievementStatus.COMPLETED },
      relations: ['achievement'],
    });

    if (!playerAchievement) {
      throw new NotFoundException('Achievement not found or not completed');
    }

    await this.playerAchievementRepo.update(playerAchievement.id, {
      status: PlayerAchievementStatus.CLAIMED,
      claimedAt: new Date(),
    });
  }

  private async awardAchievementRewards(
    playerId: string,
    achievement: Achievement,
  ): Promise<void> {
    const rewards = achievement.rewards;

    if (rewards.bonusTemplateId) {
      await this.bonusService.awardBonus(playerId, rewards.bonusTemplateId, {
        metadata: { source: 'achievement', achievementId: achievement.id },
      });
    }

    // Award points to loyalty system
    if (rewards.points) {
      // This would integrate with loyalty service
    }
  }

  private async resetAchievement(playerAchievement: PlayerAchievement): Promise<void> {
    playerAchievement.status = PlayerAchievementStatus.IN_PROGRESS;
    playerAchievement.progress = 0;
    playerAchievement.progressPercent = 0;
    await this.playerAchievementRepo.save(playerAchievement);
  }

  // Mission Management
  async createMission(data: Partial<Mission>): Promise<Mission> {
    return this.missionRepo.save(this.missionRepo.create(data));
  }

  async assignMissionsToPlayer(playerId: string, tenantId: string): Promise<void> {
    const now = new Date();
    const availableMissions = await this.missionRepo.find({
      where: {
        tenantId,
        isActive: true,
      },
    });

    for (const mission of availableMissions) {
      // Check if already assigned
      const existing = await this.playerMissionRepo.findOne({
        where: { playerId, missionId: mission.id },
      });

      if (!existing || (mission.isRepeatable && existing.status === PlayerMissionStatus.CLAIMED)) {
        const expiresAt = mission.durationHours
          ? new Date(now.getTime() + mission.durationHours * 60 * 60 * 1000)
          : mission.availableUntil;

        const playerMission = this.playerMissionRepo.create({
          playerId,
          missionId: mission.id,
          status: PlayerMissionStatus.ASSIGNED,
          objectivesProgress: mission.objectives.map(obj => ({
            objectiveId: obj.id,
            current: 0,
            target: obj.target,
            completed: false,
          })),
          expiresAt,
        });

        await this.playerMissionRepo.save(playerMission);
        await this.notificationService.sendMissionAvailableNotification(playerId, mission);
      }
    }
  }

  async trackMissionProgress(
    playerId: string,
    objectiveType: string,
    value: number,
    metadata?: any,
  ): Promise<void> {
    const activeMissions = await this.playerMissionRepo.find({
      where: {
        playerId,
        status: PlayerMissionStatus.IN_PROGRESS,
      },
      relations: ['mission'],
    });

    for (const playerMission of activeMissions) {
      const mission = playerMission.mission;
      let updated = false;

      const newProgress = playerMission.objectivesProgress.map(objProgress => {
        const objective = mission.objectives.find(o => o.id === objProgress.objectiveId);

        if (objective?.type === objectiveType && !objProgress.completed) {
          const newValue = objProgress.current + value;
          updated = true;

          return {
            ...objProgress,
            current: Math.min(newValue, objProgress.target),
            completed: newValue >= objProgress.target,
          };
        }

        return objProgress;
      });

      if (updated) {
        playerMission.objectivesProgress = newProgress;

        // Calculate overall progress
        const totalObjectives = newProgress.length;
        const completedObjectives = newProgress.filter(o => o.completed).length;
        playerMission.overallProgress = (completedObjectives / totalObjectives) * 100;

        // Check if all objectives completed
        if (completedObjectives === totalObjectives) {
          playerMission.status = PlayerMissionStatus.COMPLETED;
          playerMission.completedAt = new Date();

          await this.playerMissionRepo.save(playerMission);
          await this.awardMissionRewards(playerId, mission);
          await this.notificationService.sendMissionCompletedNotification(playerId, mission);
        } else {
          await this.playerMissionRepo.save(playerMission);
        }
      }
    }
  }

  async claimMissionRewards(playerId: string, missionId: string): Promise<void> {
    const playerMission = await this.playerMissionRepo.findOne({
      where: { playerId, missionId, status: PlayerMissionStatus.COMPLETED },
      relations: ['mission'],
    });

    if (!playerMission) {
      throw new NotFoundException('Mission not found or not completed');
    }

    await this.playerMissionRepo.update(playerMission.id, {
      status: PlayerMissionStatus.CLAIMED,
      claimedAt: new Date(),
    });
  }

  private async awardMissionRewards(playerId: string, mission: Mission): Promise<void> {
    const rewards = mission.rewards;

    if (rewards.bonusTemplateId) {
      await this.bonusService.awardBonus(playerId, rewards.bonusTemplateId, {
        metadata: { source: 'mission', missionId: mission.id },
      });
    }
  }

  // Leaderboard Management
  async createLeaderboard(data: Partial<Leaderboard>): Promise<Leaderboard> {
    return this.leaderboardRepo.save(this.leaderboardRepo.create(data));
  }

  async updateLeaderboardStanding(
    leaderboardId: string,
    playerId: string,
    username: string,
    score: number,
  ): Promise<void> {
    const leaderboard = await this.leaderboardRepo.findOne({ where: { id: leaderboardId } });
    if (!leaderboard) throw new NotFoundException('Leaderboard not found');

    let standings = leaderboard.currentStandings || [];

    // Update or add player score
    const existingIndex = standings.findIndex(s => s.playerId === playerId);
    if (existingIndex >= 0) {
      standings[existingIndex].score += score;
      standings[existingIndex].updatedAt = new Date();
    } else {
      standings.push({ rank: 0, playerId, username, score, updatedAt: new Date() });
    }

    // Sort and assign ranks
    standings.sort((a, b) => b.score - a.score);
    standings = standings.map((s, index) => ({ ...s, rank: index + 1 }));

    await this.leaderboardRepo.update(leaderboardId, {
      currentStandings: standings,
    });
  }

  async getLeaderboard(leaderboardId: string, limit = 100) {
    const leaderboard = await this.leaderboardRepo.findOne({ where: { id: leaderboardId } });
    if (!leaderboard) throw new NotFoundException('Leaderboard not found');

    return {
      ...leaderboard,
      standings: (leaderboard.currentStandings || []).slice(0, limit),
    };
  }

  async finalizeLeaderboard(leaderboardId: string): Promise<void> {
    const leaderboard = await this.leaderboardRepo.findOne({ where: { id: leaderboardId } });
    if (!leaderboard) throw new NotFoundException('Leaderboard not found');

    // Award prizes based on prize pool
    for (const prize of leaderboard.prizePool) {
      const winners = leaderboard.currentStandings.filter(s => {
        if (prize.rankTo) {
          return s.rank >= prize.rank && s.rank <= prize.rankTo;
        }
        return s.rank === prize.rank;
      });

      for (const winner of winners) {
        if (prize.prize.type === 'bonus' && prize.prize.bonusTemplateId) {
          await this.bonusService.awardBonus(winner.playerId, prize.prize.bonusTemplateId, {
            metadata: { source: 'leaderboard', leaderboardId, rank: winner.rank },
          });
        }
      }
    }

    await this.leaderboardRepo.update(leaderboardId, {
      status: LeaderboardStatus.COMPLETED,
    });
  }
}
