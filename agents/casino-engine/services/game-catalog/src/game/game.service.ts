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

    const queryBuilder = this.gameRepository
      .createQueryBuilder('game')
      .leftJoinAndSelect('game.provider', 'provider')
      .leftJoinAndSelect('game.categories', 'categories')
      .where('game.status = :status', { status: 'active' });

    // Text search
    if (query) {
      queryBuilder.andWhere(
        '(game.name ILIKE :query OR game.description ILIKE :query)',
        { query: `%${query}%` }
      );
    }

    // Filters
    if (filters.type) {
      queryBuilder.andWhere('game.type = :type', { type: filters.type });
    }

    if (filters.providerId) {
      queryBuilder.andWhere('game.provider_id = :providerId', { providerId: filters.providerId });
    }

    if (filters.categoryId) {
      queryBuilder.andWhere('categories.id = :categoryId', { categoryId: filters.categoryId });
    }

    if (filters.volatility) {
      queryBuilder.andWhere('game.volatility = :volatility', { volatility: filters.volatility });
    }

    if (filters.minRtp !== undefined) {
      queryBuilder.andWhere('game.rtp >= :minRtp', { minRtp: filters.minRtp });
    }

    if (filters.maxRtp !== undefined) {
      queryBuilder.andWhere('game.rtp <= :maxRtp', { maxRtp: filters.maxRtp });
    }

    if (filters.isMobile !== undefined) {
      queryBuilder.andWhere('game.is_mobile = :isMobile', { isMobile: filters.isMobile });
    }

    if (filters.isNew !== undefined) {
      queryBuilder.andWhere('game.is_new = :isNew', { isNew: filters.isNew });
    }

    if (filters.isFeatured !== undefined) {
      queryBuilder.andWhere('game.is_featured = :isFeatured', { isFeatured: filters.isFeatured });
    }

    // Sorting
    queryBuilder.orderBy(`game.${sort}`, order.toUpperCase() as 'ASC' | 'DESC');

    // Pagination
    const [games, total] = await queryBuilder
      .skip(skip)
      .take(limit)
      .getManyAndCount();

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
