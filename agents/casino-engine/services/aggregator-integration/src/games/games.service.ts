import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { AggregatorService } from '../aggregator/aggregator.service';

@Injectable()
export class GamesService {
  private readonly logger = new Logger(GamesService.name);

  constructor(private aggregatorService: AggregatorService) {}

  /**
   * Get games for a specific aggregator and product
   */
  async getGames(
    aggregator: string,
    productCode: number,
    page: number = 1,
    limit: number = 50
  ) {
    if (!aggregator) {
      throw new BadRequestException('Aggregator parameter is required');
    }

    if (aggregator.toLowerCase() !== 'gsc') {
      throw new BadRequestException(`Unsupported aggregator: ${aggregator}`);
    }

    this.logger.log(`Getting games from GSC for product ${productCode}`);

    try {
      const gscAdapter = this.aggregatorService.getGscAdapter();
      const games = await gscAdapter.getGames(productCode);

      if (!games || games.length === 0) {
        return {
          total: 0,
          page,
          limit,
          games: []
        };
      }

      // Paginate
      const start = (page - 1) * limit;
      const paginatedGames = games.slice(start, start + limit);

      return {
        total: games.length,
        page,
        limit,
        games: paginatedGames
      };
    } catch (error) {
      this.logger.error(`Failed to get games for product ${productCode}`, error);
      throw error;
    }
  }
}
