import { Injectable, NotFoundException, BadRequestException, Logger, Optional, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WageringTransaction } from './entities/wagering-transaction.entity';
import { PlayerBonus, PlayerBonusStatus } from '../bonus/entities/player-bonus.entity';
import { Bonus } from '../bonus/entities/bonus.entity';
import { DepositWagering, DepositWageringStatus } from '../bonus/entities/deposit-wagering.entity';
import { KafkaService } from '../../shared/kafka/kafka.service';
import { AbusePreventionService } from '../abuse-prevention/abuse-prevention.service';
import { normalizePlayerId } from '../../common/utils/player-id.util';

interface BetEvent {
  playerId: string;
  tenantId?: string;
  gameId: string;
  gameName: string;
  gameCategory: string;
  betAmount: number;
  winAmount: number;
  timestamp: Date;
}

interface TrackWageringInput {
  playerId: string;
  tenantId?: string;
  betAmount: number;
  gameId?: string;
  gameCategory?: string;
  contributionPercent?: number;
  betId?: string;
}

@Injectable()
export class WageringService {
  private readonly logger = new Logger(WageringService.name);
  private readonly defaultContributions: Record<string, number> = {
    slots: 100,
    slot: 100,
    'table-games': 10,
    'table_games': 10,
    'live-casino': 10,
    'live_casino': 10,
    'video-poker': 50,
    'video_poker': 50,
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
    @InjectRepository(DepositWagering)
    private depositWageringRepo: Repository<DepositWagering>,
    private eventEmitter: EventEmitter2,
    @Optional() private kafkaService?: KafkaService,
    @Optional() @Inject(forwardRef(() => AbusePreventionService))
    private abusePreventionService?: AbusePreventionService,
  ) {}

  async processBet(event: BetEvent): Promise<void> {
    const playerId = normalizePlayerId(event.playerId);
    const whereCondition: any = {
      playerId,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    };
    if (event.tenantId) {
      whereCondition.tenantId = event.tenantId;
    }
    const activeBonuses = await this.playerBonusRepo.find({
      where: whereCondition,
      relations: ['bonus'],
    });

    if (!activeBonuses.length) {
      this.logger.warn(
        `Wagering skipped: no ACTIVE/WAGERING bonus found for player ${playerId} ` +
        `(game=${event.gameId}, category=${event.gameCategory}, bet=${event.betAmount})`,
      );
      return;
    }

    for (const playerBonus of activeBonuses) {
      // ABUSE PREVENTION: Validate bet against bonus rules
      if (this.abusePreventionService) {
        const validation = await this.abusePreventionService.validateWageringBet(
          playerBonus.bonusId,
          playerId,
          playerBonus.tenantId,
          event.betAmount,
          event.gameId,
        );

        if (!validation.isValid) {
          this.logger.warn(
            `Wagering skipped: abuse prevention blocked bet for player ${playerId} ` +
            `(reason=${validation.reason}, game=${event.gameId}, bet=${event.betAmount}, bonus=${playerBonus.id})`,
          );
          continue;
        }
      }

      const contributionRate = this.getContributionRate(
        event.gameCategory,
        playerBonus.bonus.gameContributions,
      );

      if (contributionRate === 0) {
        this.logger.warn(
          `Wagering skipped: zero contribution rate for player ${playerId} ` +
          `(category=${event.gameCategory}, game=${event.gameId}, bet=${event.betAmount}, bonus=${playerBonus.id})`,
        );
      }

      const wageringContribution = (event.betAmount * contributionRate) / 100;

      const transaction = this.transactionRepo.create({
        tenantId: playerBonus.tenantId,
        playerBonusId: playerBonus.id,
        playerId: playerId,
        gameId: event.gameId,
        gameName: event.gameName,
        gameCategory: event.gameCategory,
        betAmount: event.betAmount,
        winAmount: event.winAmount,
        contributionRate,
        wageringContribution,
      });

      await this.transactionRepo.save(transaction);

      // ATOMIC INCREMENT: Prevent race condition with concurrent bet events (parameterized)
      await this.playerBonusRepo
        .createQueryBuilder()
        .update(PlayerBonus)
        .set({
          wageringCompleted: () => `"wageringCompleted" + :wageringContribution`,
          status: PlayerBonusStatus.WAGERING,
        })
        .setParameter('wageringContribution', wageringContribution)
        .where('id = :id', { id: playerBonus.id })
        .execute();

      // Re-fetch to get updated values and check completion
      const updatedBonus = await this.playerBonusRepo.findOne({
        where: { id: playerBonus.id },
      });

      // CRITICAL: Use explicit Number() conversion to prevent string comparison bugs
      const wageringCompleted = Number(updatedBonus?.wageringCompleted) || 0;
      const wageringRequired = Number(updatedBonus?.wageringRequired) || 0;

      if (updatedBonus && wageringRequired > 0 && wageringCompleted >= wageringRequired) {
        this.logger.log(
          `Wagering complete for bonus ${updatedBonus.id}: ${wageringCompleted}/${wageringRequired}`,
        );
        await this.completeWagering(updatedBonus);
      }

      this.eventEmitter.emit('wagering.updated', {
        playerBonusId: playerBonus.id,
        playerId: playerId,
        wageringCompleted: updatedBonus?.wageringCompleted || playerBonus.wageringCompleted,
        wageringRequired: playerBonus.wageringRequired,
        progress: ((updatedBonus?.wageringCompleted || 0) / playerBonus.wageringRequired) * 100,
      });
    }

    // Also track deposit wagering (1x AML requirement)
    await this.trackDepositWagering(playerId, event.betAmount, event.tenantId);
  }

  async getWageringProgress(playerBonusId: string, tenantId?: string): Promise<{
    completed: number;
    required: number;
    remaining: number;
    percentage: number;
  }> {
    const where: any = { id: playerBonusId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    const playerBonus = await this.playerBonusRepo.findOne({
      where,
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

  async getWageringHistory(playerBonusId: string, tenantId?: string): Promise<WageringTransaction[]> {
    const where: any = { playerBonusId };
    if (tenantId) {
      where.tenantId = tenantId;
    }
    return this.transactionRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }

  /**
   * Get wagering progress for all active bonuses of a player
   */
  /**
   * Get player's tenantId from their bonus records
   */
  async getPlayerTenantId(playerId: string): Promise<string | null> {
    const normalized = normalizePlayerId(playerId);
    const playerBonus = await this.playerBonusRepo.findOne({
      where: { playerId: normalized },
      select: ['tenantId'],
      order: { createdAt: 'DESC' },
    });
    return playerBonus?.tenantId || null;
  }

  async getPlayerWageringProgress(playerId: string, tenantId?: string): Promise<Array<{
    playerBonusId: string;
    bonusId: string;
    bonusName: string;
    wageringRequired: number;
    wageringCompleted: number;
    remaining: number;
    percentage: number;
    status: string;
  }>> {
    const normalized = normalizePlayerId(playerId);
    const whereCondition: any = {
      playerId: normalized,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    };

    if (tenantId) {
      whereCondition.tenantId = tenantId;
    }

    const activeBonuses = await this.playerBonusRepo.find({
      where: whereCondition,
      relations: ['bonus'],
    });

    return activeBonuses.map(pb => ({
      playerBonusId: pb.id,
      bonusId: pb.bonusId,
      bonusName: pb.bonus?.name || 'Unknown Bonus',
      wageringRequired: Number(pb.wageringRequired) || 0,
      wageringCompleted: Number(pb.wageringCompleted) || 0,
      remaining: Math.max(0, (Number(pb.wageringRequired) || 0) - (Number(pb.wageringCompleted) || 0)),
      percentage: pb.wageringRequired > 0
        ? Math.min(100, ((Number(pb.wageringCompleted) || 0) / Number(pb.wageringRequired)) * 100)
        : 0,
      status: pb.status,
    }));
  }

  /**
   * Get wagering transaction history for a player with pagination
   */
  async getPlayerWageringHistory(
    playerId: string,
    tenantId?: string,
    options?: { page?: number; limit?: number; playerBonusId?: string },
  ): Promise<{
    data: WageringTransaction[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const page = options?.page ?? 0;
    const limit = Math.min(options?.limit ?? 20, 100);

    const normalized = normalizePlayerId(playerId);
    const whereCondition: any = { playerId: normalized };
    if (tenantId) {
      whereCondition.tenantId = tenantId;
    }
    if (options?.playerBonusId) {
      whereCondition.playerBonusId = options.playerBonusId;
    }

    const [data, total] = await this.transactionRepo.findAndCount({
      where: whereCondition,
      order: { createdAt: 'DESC' },
      skip: page * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async detectAbusePatterns(playerId: string): Promise<{
    suspicious: boolean;
    patterns: string[];
  }> {
    const patterns: string[] = [];

    const normalized = normalizePlayerId(playerId);
    const recentTransactions = await this.transactionRepo
      .createQueryBuilder('t')
      .where('t.playerId = :playerId', { playerId: normalized })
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
    // SAFEGUARD: Double-check wagering requirements are actually met
    const wageringCompleted = Number(playerBonus.wageringCompleted) || 0;
    const wageringRequired = Number(playerBonus.wageringRequired) || 0;
    const bonusAmount = Number(playerBonus.bonusAmount) || 0;

    if (wageringRequired > 0 && wageringCompleted < wageringRequired) {
      this.logger.error(
        `BLOCKED: Attempted to complete bonus ${playerBonus.id} without meeting wagering requirements! ` +
        `Completed: ${wageringCompleted}, Required: ${wageringRequired}`,
      );
      return;
    }

    // SAFEGUARD: Block completion if bonus has monetary value but zero wagering requirement
    if (wageringRequired === 0 && bonusAmount > 0) {
      this.logger.error(
        `BLOCKED: Bonus ${playerBonus.id} has bonusAmount=${bonusAmount} but wageringRequired=0. ` +
        `This is a configuration error — bonuses with monetary value must have wagering requirements.`,
      );
      return;
    }

    // Load parent Bonus entity to check sticky flag
    const bonus = await this.bonusRepo.findOne({ where: { id: playerBonus.bonusId } });

    playerBonus.status = PlayerBonusStatus.COMPLETED;
    playerBonus.completedAt = new Date();

    // Sticky bonus: only winnings above the original bonus amount are withdrawable
    if (bonus?.isSticky) {
      const originalBonusAmount = Number(playerBonus.bonusAmount) || 0;
      const currentBalance = Number(playerBonus.bonusBalance) || 0;
      playerBonus.withdrawableAmount = Math.max(0, currentBalance - originalBonusAmount);
    } else {
      playerBonus.withdrawableAmount = playerBonus.bonusBalance;
    }

    await this.playerBonusRepo.save(playerBonus);

    this.eventEmitter.emit('wagering.completed', {
      playerBonusId: playerBonus.id,
      playerId: playerBonus.playerId,
      withdrawableAmount: playerBonus.withdrawableAmount,
    });

    // Publish to Kafka
    try {
      await this.kafkaService?.publishWageringCompleted({
        playerId: playerBonus.playerId,
        playerBonusId: playerBonus.id,
        totalWagered: playerBonus.wageringCompleted,
        convertedAmount: playerBonus.withdrawableAmount,
      });
    } catch (err) {
      this.logger.error(`Failed to publish wagering completed event: ${err.message}`, err.stack);
    }
  }

  /**
   * Track wagering from Kafka bet events
   */
  async trackWagering(input: TrackWageringInput): Promise<boolean> {
    const playerId = normalizePlayerId(input.playerId);

    // Deduplication: skip if this betId was already processed (uses indexed betId column)
    if (input.betId && input.betId !== 'unknown') {
      const existing = await this.transactionRepo.findOne({
        where: { betId: input.betId },
        select: ['id'],
      });
      if (existing) {
        this.logger.debug(`Duplicate bet detected (betId=${input.betId}), skipping wagering`);
        return false;
      }
    }

    const trackWhereCondition: any = {
      playerId,
      status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING]),
    };
    if (input.tenantId) {
      trackWhereCondition.tenantId = input.tenantId;
    }
    const activeBonuses = await this.playerBonusRepo.find({
      where: trackWhereCondition,
      relations: ['bonus'],
    });

    if (!activeBonuses.length) {
      this.logger.warn(
        `Wagering skipped: no ACTIVE/WAGERING bonus found for player ${playerId} ` +
        `(game=${input.gameId}, category=${input.gameCategory}, bet=${input.betAmount})`,
      );
      return true;
    }

    for (const playerBonus of activeBonuses) {
      const contributionRate = input.contributionPercent ??
        this.getContributionRate(input.gameCategory || 'slots', playerBonus.bonus?.gameContributions);

      const wageringContribution = (input.betAmount * contributionRate) / 100;

      if (wageringContribution === 0) {
        this.logger.warn(
          `Wagering skipped: zero contribution for player ${playerId} ` +
          `(category=${input.gameCategory}, game=${input.gameId}, bet=${input.betAmount}, rate=${contributionRate}, bonus=${playerBonus.id})`,
        );
        continue;
      }

      const transaction = this.transactionRepo.create({
        tenantId: playerBonus.tenantId,
        playerBonusId: playerBonus.id,
        playerId,
        gameId: input.gameId || 'unknown',
        gameName: input.gameId || 'Unknown Game',
        gameCategory: input.gameCategory || 'slots',
        betAmount: input.betAmount,
        winAmount: 0,
        contributionRate,
        wageringContribution,
        betId: input.betId || undefined,
        metadata: input.betId ? { betId: input.betId } : undefined,
      });

      await this.transactionRepo.save(transaction);

      // ATOMIC INCREMENT: Prevent race condition with concurrent bet events (parameterized)
      await this.playerBonusRepo
        .createQueryBuilder()
        .update(PlayerBonus)
        .set({
          wageringCompleted: () => `"wageringCompleted" + :wageringContribution`,
          status: PlayerBonusStatus.WAGERING,
        })
        .setParameter('wageringContribution', wageringContribution)
        .where('id = :id', { id: playerBonus.id })
        .execute();

      // Re-fetch to get updated values and check completion
      const updatedBonus = await this.playerBonusRepo.findOne({
        where: { id: playerBonus.id },
      });

      // CRITICAL: Use explicit Number() conversion to prevent string comparison bugs
      const completed = Number(updatedBonus?.wageringCompleted) || 0;
      const required = Number(updatedBonus?.wageringRequired) || 0;

      if (updatedBonus && required > 0 && completed >= required) {
        this.logger.log(
          `Wagering complete for bonus ${updatedBonus.id}: ${completed}/${required}`,
        );
        await this.completeWagering(updatedBonus);
      }

      this.logger.debug(
        `Wagering updated for player ${playerId}: ${completed}/${required}`,
      );
    }

    // Also track deposit wagering (1x AML requirement)
    await this.trackDepositWagering(playerId, input.betAmount, input.tenantId);

    return true;
  }

  private getContributionRate(
    gameCategory: string,
    customContributions?: Record<string, number>,
  ): number {
    const normalized = gameCategory.toLowerCase().replace(/_/g, '-');

    if (customContributions) {
      if (customContributions[gameCategory] !== undefined) {
        return customContributions[gameCategory];
      }
      if (customContributions[normalized] !== undefined) {
        return customContributions[normalized];
      }
    }

    return this.defaultContributions[normalized] || this.defaultContributions[gameCategory] || 0;
  }

  /**
   * Track wagering progress for deposit-based 1x AML requirement.
   * Processes pending deposits in FIFO order.
   *
   * NOTE: This intentionally does NOT apply game contribution rates.
   * Deposit wagering is a flat 1x turnover requirement for AML compliance,
   * where every bet counts at 100% regardless of game category.
   */
  private async trackDepositWagering(playerId: string, betAmount: number, tenantId?: string): Promise<void> {
    const depositWhereCondition: any = {
      playerId,
      status: DepositWageringStatus.PENDING,
    };
    if (tenantId) {
      depositWhereCondition.tenantId = tenantId;
    }
    const pendingDeposits = await this.depositWageringRepo.find({
      where: depositWhereCondition,
      order: { createdAt: 'ASC' }, // FIFO - process oldest deposits first
    });

    if (!pendingDeposits.length) return;

    let remainingBet = betAmount;

    for (const deposit of pendingDeposits) {
      if (remainingBet <= 0) break;

      const wageringNeeded = Number(deposit.wageringRequired) - Number(deposit.wageringCompleted);
      const contribution = Math.min(remainingBet, wageringNeeded);

      if (contribution <= 0) continue;

      // Atomic increment (parameterized)
      await this.depositWageringRepo
        .createQueryBuilder()
        .update(DepositWagering)
        .set({
          wageringCompleted: () => `"wageringCompleted" + :contribution`,
        })
        .setParameter('contribution', contribution)
        .where('id = :id', { id: deposit.id })
        .execute();

      // Check if completed
      const updated = await this.depositWageringRepo.findOne({ where: { id: deposit.id } });
      if (updated && Number(updated.wageringCompleted) >= Number(updated.wageringRequired)) {
        await this.depositWageringRepo.update(deposit.id, {
          status: DepositWageringStatus.COMPLETED,
          completedAt: new Date(),
        });

        this.logger.log(`Deposit wagering completed for deposit ${deposit.depositId}`);
      }

      remainingBet -= contribution;
    }
  }
}
