import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';

interface BetEvent {
  playerId: string;
  gameId: string;
  gameName: string;
  gameCategory: string;
  betAmount: number;
  winAmount: number;
  timestamp: Date;
}

@Injectable()
export class WageringService {
  private readonly defaultContributions: Record<string, number> = {
    slots: 100,
    'table-games': 10,
    'live-casino': 10,
    'video-poker': 50,
    roulette: 10,
    blackjack: 10,
    baccarat: 10,
  };

  constructor(
    @InjectRepository(WageringTransaction)
    private transactionRepo: Repository<WageringTransaction>,
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(Bonus)
    private bonusRepo: Repository<Bonus>,
    private eventEmitter: EventEmitter2,
  ) {}

  async processBet(event: BetEvent): Promise<void> {
    const activeBonuses = await this.playerBonusRepo.find({
      where: {
        playerId: event.playerId,
        status: PlayerBonusStatus.ACTIVE,
      },
      relations: ['bonus'],
    });

    if (!activeBonuses.length) return;

    for (const playerBonus of activeBonuses) {
      const contributionRate = this.getContributionRate(
        event.gameCategory,
        playerBonus.bonus.gameContributions,
      );

      const wageringContribution = (event.betAmount * contributionRate) / 100;

      const transaction = this.transactionRepo.create({
        playerBonusId: playerBonus.id,
        playerId: event.playerId,
        gameId: event.gameId,
        gameName: event.gameName,
        gameCategory: event.gameCategory,
        betAmount: event.betAmount,
        winAmount: event.winAmount,
        contributionRate,
        wageringContribution,
      });

      await this.transactionRepo.save(transaction);

      playerBonus.wageringCompleted += wageringContribution;

      if (playerBonus.wageringCompleted >= playerBonus.wageringRequired) {
        await this.completeWagering(playerBonus);
      } else {
        playerBonus.status = PlayerBonusStatus.WAGERING;
        await this.playerBonusRepo.save(playerBonus);
      }

      this.eventEmitter.emit('wagering.updated', {
        playerBonusId: playerBonus.id,
        playerId: event.playerId,
        wageringCompleted: playerBonus.wageringCompleted,
        wageringRequired: playerBonus.wageringRequired,
        progress: (playerBonus.wageringCompleted / playerBonus.wageringRequired) * 100,
      });
    }
  }

  async getWageringProgress(playerBonusId: string): Promise<{
    completed: number;
    required: number;
    remaining: number;
    percentage: number;
  }> {
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { id: playerBonusId },
    });

    if (!playerBonus) throw new NotFoundException('Player bonus not found');

    const remaining = Math.max(0, playerBonus.wageringRequired - playerBonus.wageringCompleted);
    const percentage = (playerBonus.wageringCompleted / playerBonus.wageringRequired) * 100;

    return {
      completed: playerBonus.wageringCompleted,
      required: playerBonus.wageringRequired,
      remaining,
      percentage: Math.min(100, percentage),
    };
  }

  async getWageringHistory(playerBonusId: string): Promise<WageringTransaction[]> {
    return this.transactionRepo.find({
      where: { playerBonusId },
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  async detectAbusePatterns(playerId: string): Promise<{
    suspicious: boolean;
    patterns: string[];
  }> {
    const patterns: string[] = [];

    const recentTransactions = await this.transactionRepo
      .createQueryBuilder('t')
      .where('t.playerId = :playerId', { playerId })
      .andWhere("t.createdAt > NOW() - INTERVAL '24 hours'")
      .getMany();

    const totalBets = recentTransactions.length;
    if (totalBets > 1000) {
      patterns.push('Excessive betting frequency');
    }

    const lowRiskBets = recentTransactions.filter((t) => t.betAmount < 1).length;
    if (lowRiskBets / totalBets > 0.9) {
      patterns.push('Predominantly low-risk betting');
    }

    const gameCategories = new Set(recentTransactions.map((t) => t.gameCategory));
    if (gameCategories.size === 1) {
      patterns.push('Single game category focus');
    }

    const avgWinRate =
      recentTransactions.reduce((sum, t) => sum + (t.winAmount / t.betAmount), 0) / totalBets;
    if (avgWinRate > 0.95) {
      patterns.push('Unusually high win rate');
    }

    const timeGaps = [];
    for (let i = 1; i < recentTransactions.length; i++) {
      const gap =
        recentTransactions[i - 1].createdAt.getTime() - recentTransactions[i].createdAt.getTime();
      timeGaps.push(gap);
    }

    const avgGap = timeGaps.reduce((sum, gap) => sum + gap, 0) / timeGaps.length;
    const variance =
      timeGaps.reduce((sum, gap) => sum + Math.pow(gap - avgGap, 2), 0) / timeGaps.length;

    if (variance < 1000) {
      patterns.push('Robotic betting pattern');
    }

    return {
      suspicious: patterns.length >= 2,
      patterns,
    };
  }

  private async completeWagering(playerBonus: PlayerBonus): Promise<void> {
    playerBonus.status = PlayerBonusStatus.COMPLETED;
    playerBonus.completedAt = new Date();
    playerBonus.withdrawableAmount = playerBonus.bonusBalance;

    await this.playerBonusRepo.save(playerBonus);

    this.eventEmitter.emit('wagering.completed', {
      playerBonusId: playerBonus.id,
      playerId: playerBonus.playerId,
      withdrawableAmount: playerBonus.withdrawableAmount,
    });
  }

  private getContributionRate(
    gameCategory: string,
    customContributions?: Record<string, number>,
  ): number {
    if (customContributions && customContributions[gameCategory] !== undefined) {
      return customContributions[gameCategory];
    }

    return this.defaultContributions[gameCategory] || 0;
  }
}
