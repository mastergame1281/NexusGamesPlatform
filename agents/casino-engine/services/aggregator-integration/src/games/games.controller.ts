import {
  Controller,
  Get,
  Query,
  Logger,
  HttpException,
  HttpStatus,
  ParseIntPipe,
  DefaultValuePipe
} from '@nestjs/common';
import { GamesService } from './games.service';

@Controller('games')
export class GamesController {
  private readonly logger = new Logger(GamesController.name);

  constructor(private gamesService: GamesService) {}

  /**
   * Get games for a specific aggregator
   * GET /v1/api/games?aggregator=gsc&productCode=1&page=1&limit=50
   */
  @Get()
  async getGames(
    @Query('aggregator') aggregator: string,
    @Query('productCode', new DefaultValuePipe(1), ParseIntPipe) productCode: number,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number
  ) {
    this.logger.log(
      `Fetching games for aggregator: ${aggregator}, productCode: ${productCode}, page: ${page}, limit: ${limit}`
    );

    try {
      const result = await this.gamesService.getGames(aggregator, productCode, page, limit);

      return {
        success: true,
        data: result
      };
    } catch (error) {
      this.logger.error('Failed to get games', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}
