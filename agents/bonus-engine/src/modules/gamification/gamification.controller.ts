import { Controller, Get, Post, Param, Query, Body, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery, ApiHeader } from '@nestjs/swagger';
import { GamificationService } from './gamification.service';
import { CreateLeaderboardDto } from './dto/create-leaderboard.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('gamification')
@Controller('gamification')
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class GamificationController {
  constructor(private gamificationService: GamificationService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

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

  @Post('leaderboards')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create leaderboard' })
  @ApiResponse({ status: 201, description: 'Leaderboard created' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async createLeaderboard(@Req() req: AuthenticatedRequest, @Body() dto: CreateLeaderboardDto) {
    const tenantId = this.getTenantId(req);
    // Convert string dates to Date objects
    const leaderboardData = {
      ...dto,
      startDate: new Date(dto.startDate),
      endDate: new Date(dto.endDate),
    };
    return this.gamificationService.createLeaderboard(tenantId, leaderboardData);
  }
}
