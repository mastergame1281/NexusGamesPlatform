import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike, Between, In } from 'typeorm';
import { Game } from './game.entity';
import { GameSearchDto } from './dto/game-search.dto';

// Providers that have crash games (Aviator, JetX, Spaceman, etc.)
const CRASH_GAME_PROVIDERS = ['AVIATRIX', 'SPRIBE', 'JILI', 'SMARTSOFT', 'TURBO', 'PRAGMATIC'];

export interface GameResponse {
  id: string;
  name: string;
  slug: string;
  thumbnail: string;
  provider: {
    id: string;
    name: string;
    code: string;
  } | null;
  type: string;
  rtp?: number;
  volatility?: string;
  features: string[];
  isMobile: boolean;
  isDemo: boolean;
  isFeatured: boolean;
  isNew: boolean;
  popularityScore: number;
  categories: Array<{ id: string; name: string; slug: string }>;
}

@Injectable()
export class GameService {
  constructor(
    @InjectRepository(Game)
    private gameRepository: Repository<Game>
  ) {}

  /**
   * Transform game entity to response format with thumbnail
   */
  private transformGame(game: Game): GameResponse {
    // Debug: Log metadata structure
    if (game.metadata) {
      console.log(`[DEBUG] Game ${game.name}: metadata keys=${Object.keys(game.metadata).join(',')}, imageUrl=${game.metadata?.imageUrl}, gsc.imageUrl=${game.metadata?.gsc?.imageUrl}`);
    }

    // Extract thumbnail - check imageUrl first (direct), then gsc.imageUrl
    const thumbnail = game.metadata?.imageUrl ||
                     game.metadata?.gsc?.imageUrl ||
                     game.metadata?.thumbnail ||
                     `https://via.placeholder.com/300x400?text=${encodeURIComponent(game.name)}`;

    return {
      id: game.id,
      name: game.name,
      slug: game.slug,
      thumbnail,
      provider: game.provider ? {
        id: game.provider.id,
        name: game.provider.name,
        code: game.provider.code
      } : null,
      type: game.type,
      rtp: game.rtp,
      volatility: game.volatility,
      features: game.features || [],
      isMobile: game.isMobile,
      isDemo: game.isDemo,
      isFeatured: game.isFeatured,
      isNew: game.isNew,
      popularityScore: game.popularityScore,
      categories: game.categories?.map(c => ({
        id: c.id,
        name: c.name,
        slug: c.slug
      })) || []
    };
  }

  /**
   * Transform array of games
   */
  private transformGames(games: Game[]): GameResponse[] {
    return games.map(game => this.transformGame(game));
  }

  async search(dto: GameSearchDto) {
    const { page = 1, limit = 20, sort = 'popularity_score', order = 'desc', query, ...filters } = dto;
    const skip = (page - 1) * limit;

    // Build where conditions
    const where: any = { status: 'active' };

    // Handle type filter with crash -> multiple crash game providers
    if (filters.type) {
      if (filters.type === 'crash') {
        // Crash games come from multiple providers
        where.provider = { code: In(CRASH_GAME_PROVIDERS) };
      } else if (filters.type === 'others' || filters.type === 'other') {
        // Handle both 'other' and 'others' (backwards compatibility)
        where.type = In(['other', 'others']);
      } else {
        where.type = filters.type;
      }
    }
    if (filters.providerId) where.providerId = filters.providerId;
    if (filters.providerCode) where.provider = { code: filters.providerCode };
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
      games: this.transformGames(games),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total
    };
  }

  async findById(id: string): Promise<GameResponse> {
    const game = await this.gameRepository.findOne({
      where: { id, status: 'active' },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with id ${id} not found`);
    }
    return this.transformGame(game);
  }

  async findBySlug(slug: string): Promise<GameResponse> {
    const game = await this.gameRepository.findOne({
      where: { slug, status: 'active' },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with slug ${slug} not found`);
    }
    return this.transformGame(game);
  }

  async findFeatured(limit: number = 10): Promise<GameResponse[]> {
    const games = await this.gameRepository.find({
      where: { isFeatured: true, status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
    return this.transformGames(games);
  }

  async findNew(limit: number = 10): Promise<GameResponse[]> {
    const games = await this.gameRepository.find({
      where: { isNew: true, status: 'active' },
      relations: ['provider', 'categories'],
      order: { launchDate: 'DESC' },
      take: limit
    });
    return this.transformGames(games);
  }

  async findPopular(limit: number = 10): Promise<GameResponse[]> {
    const games = await this.gameRepository.find({
      where: { status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
    return this.transformGames(games);
  }

  async findByProvider(providerId: string, limit: number = 20): Promise<GameResponse[]> {
    const games = await this.gameRepository.find({
      where: { providerId, status: 'active' },
      relations: ['provider', 'categories'],
      order: { popularityScore: 'DESC' },
      take: limit
    });
    return this.transformGames(games);
  }

  async findByCategory(categoryId: string, limit: number = 20): Promise<GameResponse[]> {
    const games = await this.gameRepository
      .createQueryBuilder('game')
      .leftJoinAndSelect('game.provider', 'provider')
      .leftJoinAndSelect('game.categories', 'categories')
      .where('categories.id = :categoryId', { categoryId })
      .andWhere('game.status = :status', { status: 'active' })
      .orderBy('game.popularity_score', 'DESC')
      .limit(limit)
      .getMany();
    return this.transformGames(games);
  }

  async incrementPopularity(gameId: string): Promise<void> {
    await this.gameRepository.increment({ id: gameId }, 'popularityScore', 1);
  }

  async updateStatus(gameId: string, status: 'ACTIVE' | 'INACTIVE'): Promise<GameResponse> {
    const game = await this.gameRepository.findOne({
      where: { id: gameId },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with id ${gameId} not found`);
    }

    game.status = status === 'ACTIVE' ? 'active' : 'inactive';
    game.updatedAt = new Date();

    const saved = await this.gameRepository.save(game);
    return this.transformGame(saved);
  }

  async updateFeatured(gameId: string, featured: boolean): Promise<GameResponse> {
    const game = await this.gameRepository.findOne({
      where: { id: gameId },
      relations: ['provider', 'categories']
    });
    if (!game) {
      throw new Error(`Game with id ${gameId} not found`);
    }

    game.isFeatured = featured;
    game.updatedAt = new Date();

    const saved = await this.gameRepository.save(game);
    return this.transformGame(saved);
  }
}
