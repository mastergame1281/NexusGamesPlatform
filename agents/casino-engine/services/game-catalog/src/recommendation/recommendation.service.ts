import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Game } from '../game/game.entity';

@Injectable()
export class RecommendationService {
  constructor(
    @InjectRepository(Game)
    private gameRepository: Repository<Game>
  ) {}

  async getRecommendations(playerId: string, limit: number = 10): Promise<Game[]> {
    // AI-powered recommendations would integrate with player history
    // For now, return popular games with similar features
    return this.gameRepository.find({
      where: { status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
  }

  async getSimilarGames(gameId: string, limit: number = 5): Promise<Game[]> {
    const game = await this.gameRepository.findOne({
      where: { id: gameId, status: 'active' },
      relations: ['provider', 'categories']
    });

    if (!game) return [];

    // Find similar games by type, provider, or features
    return this.gameRepository
      .createQueryBuilder('game')
      .leftJoinAndSelect('game.provider', 'provider')
      .leftJoinAndSelect('game.categories', 'categories')
      .where('game.id != :gameId', { gameId })
      .andWhere('game.status = :status', { status: 'active' })
      .andWhere(
        '(game.type = :type OR game.provider_id = :providerId OR game.theme && :theme)',
        {
          type: game.type,
          providerId: game.providerId,
          theme: game.theme
        }
      )
      .orderBy('game.popularity_score', 'DESC')
      .limit(limit)
      .getMany();
  }

  async getTrendingGames(limit: number = 10): Promise<Game[]> {
    // Would integrate with analytics service for real trending data
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    return this.gameRepository.find({
      where: { status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
  }
}
