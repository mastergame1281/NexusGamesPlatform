import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, Between, In } from 'typeorm';
import { Game } from './game.entity';
import { GameSearchDto } from './dto/game-search.dto';

@Injectable()
export class GameService {
  constructor(
    @InjectRepository(Game)
    private gameRepository: Repository<Game>
  ) {}

  async search(dto: GameSearchDto) {
    const { page = 1, limit = 20, sort = 'popularity_score', order = 'desc', query, ...filters } = dto;
    const skip = (page - 1) * limit;

    // Build where conditions
    const where: any = { status: 'active' };

    if (filters.type) where.type = filters.type;
    if (filters.providerId) where.provider = { id: filters.providerId };
    if (filters.volatility) where.volatility = filters.volatility;
    if (filters.isMobile !== undefined) where.isMobile = filters.isMobile;
    if (filters.isNew !== undefined) where.isNew = filters.isNew;
    if (filters.isFeatured !== undefined) where.isFeatured = filters.isFeatured;

    // Build order
    const validSortFields: Record<string, any> = {
      'popularity_score': { popularityScore: order.toUpperCase() },
      'name': { name: order.toUpperCase() },
      'created_at': { createdAt: order.toUpperCase() },
      'launch_date': { launchDate: order.toUpperCase() },
      'rtp': { rtp: order.toUpperCase() }
    };
    const orderBy = validSortFields[sort] || validSortFields['popularity_score'];

    // Simple find with relations
    const [games, total] = await this.gameRepository.findAndCount({
      where,
      relations: ['provider', 'categories'],
      order: orderBy,
      skip,
      take: limit
    });

    return {
      games,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total
    };
  }

  async findById(id: string): Promise<Game> {
    const game = await this.gameRepository.findOne({
      where: { id },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with id ${id} not found`);
    }
    return game;
  }

  async findBySlug(slug: string): Promise<Game> {
    const game = await this.gameRepository.findOne({
      where: { slug },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with slug ${slug} not found`);
    }
    return game;
  }

  async findFeatured(limit: number = 10): Promise<Game[]> {
    return this.gameRepository.find({
      where: { isFeatured: true, status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
  }

  async findNew(limit: number = 10): Promise<Game[]> {
    return this.gameRepository.find({
      where: { isNew: true, status: 'active' },
      relations: ['provider', 'categories'],
      order: { launchDate: 'DESC' },
      take: limit
    });
  }

  async findPopular(limit: number = 10): Promise<Game[]> {
    return this.gameRepository.find({
      where: { status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
  }

  async findByProvider(providerId: string, limit: number = 20): Promise<Game[]> {
    return this.gameRepository.find({
      where: { providerId, status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
  }

  async findByCategory(categoryId: string, limit: number = 20): Promise<Game[]> {
    return this.gameRepository
      .createQueryBuilder('game')
      .leftJoinAndSelect('game.provider', 'provider')
      .leftJoinAndSelect('game.categories', 'categories')
      .where('categories.id = :categoryId', { categoryId })
      .andWhere('game.status = :status', { status: 'active' })
      .orderBy('game.popularity_score', 'DESC')
      .limit(limit)
      .getMany();
  }

  async incrementPopularity(gameId: string): Promise<void> {
    await this.gameRepository.increment({ id: gameId }, 'popularityScore', 1);
  }
}
