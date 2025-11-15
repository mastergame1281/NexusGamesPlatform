import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { RecommendationService } from './recommendation.service';

@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationController {
  constructor(private readonly recommendationService: RecommendationService) {}

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get personalized recommendations' })
  async getForPlayer(@Param('playerId') playerId: string, @Query('limit') limit: number = 10) {
    return this.recommendationService.getRecommendations(playerId, limit);
  }

  @Get('similar/:gameId')
  @ApiOperation({ summary: 'Get similar games' })
  async getSimilar(@Param('gameId') gameId: string, @Query('limit') limit: number = 5) {
    return this.recommendationService.getSimilarGames(gameId, limit);
  }

  @Get('trending')
  @ApiOperation({ summary: 'Get trending games' })
  async getTrending(@Query('limit') limit: number = 10) {
    return this.recommendationService.getTrendingGames(limit);
  }
}
