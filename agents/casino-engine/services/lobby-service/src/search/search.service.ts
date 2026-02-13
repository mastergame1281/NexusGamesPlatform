import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SearchIndex } from './search-index.entity';
import { GameSearchDto, IndexGameDto } from './dto/search.dto';

@Injectable()
export class SearchService {
  private readonly logger = new Logger(SearchService.name);

  constructor(
    @InjectRepository(SearchIndex)
    private readonly searchIndexRepository: Repository<SearchIndex>,
  ) {}

  /**
   * Search games using the search index with text matching and tag filters.
   */
  async search(tenantId: string, dto: GameSearchDto) {
    const { page = 1, limit = 20, query, tags, sort = 'relevance', order = 'desc' } = dto;
    const skip = (page - 1) * limit;

    const qb = this.searchIndexRepository
      .createQueryBuilder('si')
      .where('si.tenant_id = :tenantId', { tenantId });

    // Full-text search on searchable_text
    if (query) {
      qb.andWhere('si.searchable_text ILIKE :query', { query: `%${query}%` });
    }

    // Filter by tags (array overlap)
    if (tags && tags.length > 0) {
      qb.andWhere('si.tags && :tags', { tags });
    }

    // Sorting
    if (sort === 'relevance' && query) {
      // Order by position of match in text (closer to start = more relevant)
      qb.orderBy(`POSITION(LOWER(:sortQuery) IN LOWER(si.searchable_text))`, order === 'asc' ? 'ASC' : 'DESC');
      qb.setParameter('sortQuery', query);
    } else {
      qb.orderBy('si.created_at', order === 'asc' ? 'ASC' : 'DESC');
    }

    const [results, total] = await qb
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    return {
      results,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasMore: page * limit < total,
    };
  }

  /**
   * Index a single game into the search index
   */
  async indexGame(tenantId: string, dto: IndexGameDto): Promise<SearchIndex> {
    this.logger.log(`Indexing game ${dto.gameId} for tenant ${tenantId}`);

    let entry = await this.searchIndexRepository.findOne({
      where: { gameId: dto.gameId, tenantId },
    });

    if (entry) {
      entry.searchableText = dto.searchableText;
      entry.tags = dto.tags || [];
    } else {
      entry = this.searchIndexRepository.create({
        gameId: dto.gameId,
        searchableText: dto.searchableText,
        tags: dto.tags || [],
        tenantId,
      });
    }

    return this.searchIndexRepository.save(entry);
  }

  /**
   * Bulk index multiple games
   */
  async bulkIndex(tenantId: string, games: IndexGameDto[]): Promise<{ indexed: number }> {
    this.logger.log(`Bulk indexing ${games.length} games for tenant ${tenantId}`);
    let count = 0;
    for (const game of games) {
      await this.indexGame(tenantId, game);
      count++;
    }
    return { indexed: count };
  }

  /**
   * Remove a game from the search index
   */
  async removeFromIndex(tenantId: string, gameId: string): Promise<{ deleted: boolean }> {
    this.logger.log(`Removing game ${gameId} from search index, tenant ${tenantId}`);
    const result = await this.searchIndexRepository.delete({ gameId, tenantId });
    return { deleted: (result.affected || 0) > 0 };
  }

  /**
   * Get autocomplete suggestions based on partial query
   */
  async suggest(tenantId: string, query: string, limit: number = 5): Promise<string[]> {
    this.logger.log(`Getting search suggestions for "${query}", tenant ${tenantId}`);

    const results = await this.searchIndexRepository
      .createQueryBuilder('si')
      .select('DISTINCT si.searchable_text', 'text')
      .where('si.tenant_id = :tenantId', { tenantId })
      .andWhere('si.searchable_text ILIKE :query', { query: `%${query}%` })
      .limit(limit)
      .getRawMany();

    return results.map(r => r.text);
  }
}
