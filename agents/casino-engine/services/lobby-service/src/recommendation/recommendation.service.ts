import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { GameRecommendation } from './game-recommendation.entity';

@Injectable()
export class RecommendationService {
  private readonly logger = new Logger(RecommendationService.name);

  constructor(
    @InjectRepository(GameRecommendation)
    private readonly recommendationRepository: Repository<GameRecommendation>,
  ) {}

  /**
   * Get personalized recommendations for a player.
   * Returns cached recommendations from the game_recommendations table.
   * In a production system, a background job would compute and update scores.
   */
  async getForPlayer(tenantId: string, playerId: string, limit: number = 10): Promise<GameRecommendation[]> {
    this.logger.log(`Getting recommendations for player ${playerId}, tenant ${tenantId}`);
    return this.recommendationRepository.find({
      where: { tenantId, playerId },
      order: { score: 'DESC' },
      take: limit,
    });
  }

  /**
   * Get recommendations by reason type (popular, trending, new, etc.)
   */
  async getByReason(tenantId: string, reason: string, limit: number = 10): Promise<GameRecommendation[]> {
    this.logger.log(`Getting recommendations by reason: ${reason}, tenant ${tenantId}`);
    return this.recommendationRepository.find({
      where: { tenantId, reason },
      order: { score: 'DESC' },
      take: limit,
    });
  }

  /**
   * Store a recommendation (used by background computation jobs)
   */
  async upsert(tenantId: string, playerId: string, gameId: string, score: number, reason: string): Promise<GameRecommendation> {
    this.logger.log(`Upserting recommendation for player ${playerId}, game ${gameId}`);

    let rec = await this.recommendationRepository.findOne({
      where: { tenantId, playerId, gameId },
    });

    if (rec) {
      rec.score = score;
      rec.reason = reason;
    } else {
      rec = this.recommendationRepository.create({
        tenantId,
        playerId,
        gameId,
        score,
        reason,
      });
    }

    return this.recommendationRepository.save(rec);
  }

  /**
   * Bulk store recommendations (used by background computation jobs)
   */
  async bulkUpsert(tenantId: string, recommendations: Array<{ playerId: string; gameId: string; score: number; reason: string }>): Promise<number> {
    this.logger.log(`Bulk upserting ${recommendations.length} recommendations for tenant ${tenantId}`);
    let count = 0;
    for (const rec of recommendations) {
      await this.upsert(tenantId, rec.playerId, rec.gameId, rec.score, rec.reason);
      count++;
    }
    return count;
  }

  /**
   * Clear stale recommendations for a player
   */
  async clearForPlayer(tenantId: string, playerId: string): Promise<{ deleted: number }> {
    this.logger.log(`Clearing recommendations for player ${playerId}, tenant ${tenantId}`);
    const result = await this.recommendationRepository.delete({ tenantId, playerId });
    return { deleted: result.affected || 0 };
  }
}
