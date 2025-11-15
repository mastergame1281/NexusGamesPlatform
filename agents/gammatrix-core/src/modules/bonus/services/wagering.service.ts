import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlayerBonus, PlayerBonusStatus } from '../entities/player-bonus.entity';
import { WageringProgress } from '../entities/wagering-progress.entity';
import { NotificationService } from './notification.service';

@Injectable()
export class WageringService {
  constructor(
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(WageringProgress)
    private wageringProgressRepo: Repository<WageringProgress>,
    private notificationService: NotificationService,
  ) {}

  async trackWagering(data: {
    playerId: string;
    transactionId: string;
    gameId: string;
    category: string;
    betAmount: number;
  }): Promise<void> {
    // Get active bonus
    const activeBonus = await this.playerBonusRepo.findOne({
      where: {
        playerId: data.playerId,
        status: PlayerBonusStatus.WAGERING,
      },
      relations: ['bonusTemplate'],
    });

    if (!activeBonus) return;

    // Check game restrictions
    if (!this.isGameEligible(activeBonus, data.gameId, data.category)) {
      return;
    }

    // Calculate contribution
    const contributionPercent = this.getContributionRate(
      activeBonus,
      data.gameId,
      data.category,
    );

    const contributedAmount = data.betAmount * (contributionPercent / 100);

    // Create wagering progress record
    const progress = this.wageringProgressRepo.create({
      playerBonusId: activeBonus.id,
      transactionId: data.transactionId,
      gameId: data.gameId,
      category: data.category,
      betAmount: data.betAmount,
      contributionPercent,
      contributedAmount,
      wageringAfter: Number(activeBonus.wageredAmount) + contributedAmount,
    });

    await this.wageringProgressRepo.save(progress);

    // Update player bonus
    const newWageredAmount = Number(activeBonus.wageredAmount) + contributedAmount;
    const remainingWagering = Math.max(
      0,
      Number(activeBonus.wageringRequirement) - newWageredAmount,
    );
    const progressPercent = Math.min(
      100,
      (newWageredAmount / Number(activeBonus.wageringRequirement)) * 100,
    );

    await this.playerBonusRepo.update(activeBonus.id, {
      wageredAmount: newWageredAmount,
      remainingWagering,
      wageringProgressPercent: progressPercent,
    });

    // Check if wagering is complete
    if (remainingWagering <= 0) {
      await this.completeWagering(activeBonus);
    } else if ([25, 50, 75, 90].includes(Math.floor(progressPercent))) {
      // Send progress notifications at milestones
      await this.notificationService.sendWageringProgressNotification(
        data.playerId,
        activeBonus.id,
        progressPercent,
      );
    }
  }

  async completeWagering(bonus: PlayerBonus): Promise<void> {
    // Convert bonus to real money
    const convertedAmount = Number(bonus.bonusAmount);

    await this.playerBonusRepo.update(bonus.id, {
      status: PlayerBonusStatus.COMPLETED,
      completedAt: new Date(),
      convertedAmount,
    });

    // Send completion notification
    await this.notificationService.sendBonusCompletedNotification(
      bonus.playerId,
      bonus.id,
      convertedAmount,
    );
  }

  async getWageringHistory(
    playerBonusId: string,
    limit = 50,
  ): Promise<WageringProgress[]> {
    return this.wageringProgressRepo.find({
      where: { playerBonusId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async getWageringStats(playerBonusId: string) {
    const progress = await this.wageringProgressRepo.find({
      where: { playerBonusId },
    });

    const gameStats = progress.reduce((acc, p) => {
      if (!acc[p.gameId]) {
        acc[p.gameId] = {
          gameId: p.gameId,
          category: p.category,
          totalBets: 0,
          totalWagered: 0,
          totalContributed: 0,
        };
      }
      acc[p.gameId].totalBets++;
      acc[p.gameId].totalWagered += Number(p.betAmount);
      acc[p.gameId].totalContributed += Number(p.contributedAmount);
      return acc;
    }, {});

    return {
      totalBets: progress.length,
      totalWagered: progress.reduce((sum, p) => sum + Number(p.betAmount), 0),
      totalContributed: progress.reduce((sum, p) => sum + Number(p.contributedAmount), 0),
      gameBreakdown: Object.values(gameStats),
    };
  }

  private isGameEligible(
    bonus: PlayerBonus,
    gameId: string,
    category: string,
  ): boolean {
    const restrictions = bonus.gameRestrictions;
    if (!restrictions) return true;

    if (restrictions.excludedGames?.includes(gameId)) return false;
    if (restrictions.allowedGames?.length && !restrictions.allowedGames.includes(gameId)) {
      return false;
    }

    return true;
  }

  private getContributionRate(
    bonus: PlayerBonus,
    gameId: string,
    category: string,
  ): number {
    const restrictions = bonus.gameRestrictions;

    if (!restrictions?.gameContributions) return 100;

    // Check specific game contribution
    if (restrictions.gameContributions[gameId]) {
      return restrictions.gameContributions[gameId];
    }

    // Check category contribution
    if (restrictions.gameContributions[category]) {
      return restrictions.gameContributions[category];
    }

    // Default contribution
    return restrictions.gameContributions['default'] || 100;
  }

  async checkAbusePatterns(playerId: string): Promise<boolean> {
    // Implement abuse detection logic
    // - Checking for minimal bet patterns
    // - Unusual wagering patterns
    // - Game selection anomalies
    // - Time-based patterns

    return false; // Placeholder
  }
}
