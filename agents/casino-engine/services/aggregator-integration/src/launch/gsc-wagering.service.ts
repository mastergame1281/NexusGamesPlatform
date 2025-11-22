import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GameSyncService } from '../sync/game-sync.service';
import { GSC_DEFAULT_CONTRIBUTION_RATES, GSC_GAME_TYPE_MAP } from '../aggregator/gsc/gsc.config';

// Interface for external player bonus service
export interface WageringPlayerBonusClient {
  getActiveBonus(playerId: string): Promise<ActiveBonus | null>;
  updateWageringProgress(bonusId: string, contribution: number): Promise<void>;
}

export interface ActiveBonus {
  id: string;
  playerId: string;
  bonusId: string;
  wageringRequirement: number;
  wageringProgress: number;
  gameContributions?: Record<string, number>;
}

export interface WageringTransaction {
  playerBonusId: string;
  playerId: string;
  gameId: string;
  gameName: string;
  gameCategory: string;
  betAmount: number;
  winAmount: number;
  contributionRate: number;
  wageringContribution: number;
  metadata: Record<string, any>;
}

// Interface for wagering transaction repository
export interface WageringTransactionRepository {
  save(data: WageringTransaction): Promise<void>;
}

@Injectable()
export class GscWageringService {
  private readonly logger = new Logger(GscWageringService.name);

  private playerBonusClient: WageringPlayerBonusClient | null = null;
  private wageringTransactionRepo: WageringTransactionRepository | null = null;

  constructor(
    @InjectRepository(GscTransaction)
    private gscTransactionRepository: Repository<GscTransaction>,
    private gameSyncService: GameSyncService
  ) {}

  /**
   * Set player bonus client
   */
  setPlayerBonusClient(client: WageringPlayerBonusClient): void {
    this.playerBonusClient = client;
  }

  /**
   * Set wagering transaction repository
   */
  setWageringTransactionRepository(repo: WageringTransactionRepository): void {
    this.wageringTransactionRepo = repo;
  }

  /**
   * Process GSC bet for wagering contribution
   */
  async processGscBet(
    playerId: string,
    wagerCode: string,
    gameCode: string,
    gameType: string,
    betAmount: number,
    validBetAmount: number,
    prizeAmount: number,
    productCode: number
  ): Promise<void> {
    if (!this.playerBonusClient) {
      this.logger.debug('Player bonus client not configured, skipping wagering');
      return;
    }

    // Check if player has active bonus
    const activeBonus = await this.playerBonusClient.getActiveBonus(playerId);
    if (!activeBonus) {
      return;
    }

    // Determine game category
    const gameCategory = this.getGameCategory(gameCode, gameType);

    // Get contribution rate
    const contributionRate = this.getContributionRate(activeBonus, gameCategory);

    // Calculate wagering contribution
    const contribution = validBetAmount * (contributionRate / 100);

    if (contribution <= 0) {
      return;
    }

    // Get game name from mapping
    const gameMapping = await this.gameSyncService.getGameMapping(gameCode);
    const gameName = gameMapping?.metadata?.gameName || gameCode;

    // Create wagering transaction
    if (this.wageringTransactionRepo) {
      await this.wageringTransactionRepo.save({
        playerBonusId: activeBonus.id,
        playerId,
        gameId: gameCode,
        gameName,
        gameCategory,
        betAmount,
        winAmount: prizeAmount,
        contributionRate,
        wageringContribution: contribution,
        metadata: {
          gsc: {
            wagerCode,
            roundId: null,
            productCode
          }
        }
      });
    }

    // Update total wagering progress
    await this.playerBonusClient.updateWageringProgress(activeBonus.id, contribution);

    this.logger.debug(
      `Processed wagering for ${playerId}: ${contribution} (${contributionRate}% of ${validBetAmount})`
    );
  }

  /**
   * Process wagering from GSC transaction
   */
  async processTransactionWagering(transaction: GscTransaction): Promise<void> {
    // Only process bet actions
    if (transaction.action !== 'bet') {
      return;
    }

    await this.processGscBet(
      transaction.playerId,
      transaction.wagerCode,
      transaction.gameCode,
      transaction.gameType,
      transaction.betAmount,
      transaction.validBetAmount,
      transaction.prizeAmount,
      transaction.productCode
    );
  }

  /**
   * Batch process wagering for multiple transactions
   */
  async batchProcessWagering(transactions: GscTransaction[]): Promise<void> {
    for (const transaction of transactions) {
      try {
        await this.processTransactionWagering(transaction);
      } catch (error) {
        this.logger.error(`Failed to process wagering for ${transaction.wagerCode}`, error);
      }
    }
  }

  /**
   * Get game category from game code and type
   */
  private getGameCategory(gameCode: string, gameType: string): string {
    // Convert GSC game type to internal category
    return GSC_GAME_TYPE_MAP[gameType] || 'other';
  }

  /**
   * Get contribution rate for game category
   */
  private getContributionRate(bonus: ActiveBonus, category: string): number {
    // Check bonus-specific rates first
    if (bonus.gameContributions?.[category] !== undefined) {
      return bonus.gameContributions[category];
    }

    // Use default rates
    return GSC_DEFAULT_CONTRIBUTION_RATES[category] || 100;
  }

  /**
   * Get wagering summary for a player
   */
  async getWageringSummary(playerId: string, startDate?: Date, endDate?: Date) {
    const query = this.gscTransactionRepository
      .createQueryBuilder('tx')
      .select('tx.gameType', 'gameType')
      .addSelect('SUM(tx.betAmount)', 'totalBetAmount')
      .addSelect('SUM(tx.validBetAmount)', 'totalValidBetAmount')
      .addSelect('SUM(tx.prizeAmount)', 'totalPrizeAmount')
      .addSelect('COUNT(*)', 'transactionCount')
      .where('tx.playerId = :playerId', { playerId })
      .andWhere('tx.action = :action', { action: 'bet' });

    if (startDate) {
      query.andWhere('tx.createdAt >= :startDate', { startDate });
    }

    if (endDate) {
      query.andWhere('tx.createdAt <= :endDate', { endDate });
    }

    return query.groupBy('tx.gameType').getRawMany();
  }
}
