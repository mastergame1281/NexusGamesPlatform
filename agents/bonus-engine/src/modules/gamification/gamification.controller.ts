import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { GamificationService } from './gamification.service';

@ApiTags('gamification')
@Controller('gamification')
@ApiBearerAuth()
export class GamificationController {
  constructor(private gamificationService: GamificationService) {}

  @Get('player/:playerId/achievements')
  @ApiOperation({ summary: 'Get player achievements' })
  @ApiResponse({ status: 200, description: 'Player achievements retrieved' })
  async getPlayerAchievements(@Param('playerId') playerId: string) {
    return this.gamificationService.getPlayerAchievements(playerId);
  }

  @Get('player/:playerId/level')
  @ApiOperation({ summary: 'Get player level and points' })
  @ApiResponse({ status: 200, description: 'Player level retrieved' })
  async getPlayerLevel(@Param('playerId') playerId: string) {
    return this.gamificationService.getOrCreatePlayerLevel(playerId);
  }

  @Get('leaderboards/:id')
  @ApiOperation({ summary: 'Get leaderboard entries' })
  @ApiResponse({ status: 200, description: 'Leaderboard entries retrieved' })
  @ApiQuery({ name: 'limit', type: Number, required: false, example: 100 })
  async getLeaderboard(
    @Param('id') leaderboardId: string,
    @Query('limit') limit: number = 100,
  ) {
    return this.gamificationService.getLeaderboard(leaderboardId, limit);
  }

  @Get('leaderboards/:id/rank/:playerId')
  @ApiOperation({ summary: 'Get player rank in leaderboard' })
  @ApiResponse({ status: 200, description: 'Player rank retrieved' })
  async getPlayerRank(
    @Param('id') leaderboardId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.gamificationService.getPlayerRank(leaderboardId, playerId);
  }
}
