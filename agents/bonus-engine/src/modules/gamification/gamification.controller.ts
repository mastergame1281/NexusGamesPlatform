import { Controller, Get, Post, Patch, Delete, Param, Query, Body, Req, BadRequestException, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiQuery, ApiHeader, ApiParam } from '@nestjs/swagger';
import { GamificationService } from './gamification.service';
import { CreateLeaderboardDto } from './dto/create-leaderboard.dto';
import { CreateAchievementDto } from './dto/create-achievement.dto';
import { UpdateAchievementDto } from './dto/update-achievement.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { JwtAuthGuard, AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('gamification')
@Controller('gamification')
@UseGuards(JwtAuthGuard, RolesGuard)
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
  async getPlayerAchievements(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    return this.gamificationService.getPlayerAchievements(playerId, tenantId);
  }

  @Get('player/:playerId/level')
  @ApiOperation({ summary: 'Get player level and points' })
  @ApiResponse({ status: 200, description: 'Player level retrieved' })
  async getPlayerLevel(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    return this.gamificationService.getOrCreatePlayerLevel(playerId, tenantId);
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

  // ============================================
  // Achievement CRUD Endpoints
  // ============================================

  @Get('achievements')
  @ApiOperation({ summary: 'List all achievements' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Achievements list retrieved' })
  async listAchievements(
    @Req() req: AuthenticatedRequest,
    @Query('isActive') isActive?: string,
  ) {
    const tenantId = this.getTenantId(req);
    const options = isActive !== undefined ? { isActive: isActive === 'true' } : undefined;
    const data = await this.gamificationService.listAchievements(tenantId, options);
    return {
      success: true,
      data,
    };
  }

  @Get('achievements/:id')
  @ApiOperation({ summary: 'Get achievement by ID' })
  @ApiParam({ name: 'id', description: 'Achievement UUID' })
  @ApiResponse({ status: 200, description: 'Achievement retrieved' })
  @ApiResponse({ status: 404, description: 'Achievement not found' })
  async getAchievement(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.gamificationService.getAchievementById(tenantId, id);
    return {
      success: true,
      data,
    };
  }

  @Post('achievements')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create achievement' })
  @ApiResponse({ status: 201, description: 'Achievement created' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async createAchievement(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateAchievementDto,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.gamificationService.createAchievement(tenantId, dto);
    return {
      success: true,
      message: 'Achievement created successfully',
      data,
    };
  }

  @Patch('achievements/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update achievement' })
  @ApiParam({ name: 'id', description: 'Achievement UUID' })
  @ApiResponse({ status: 200, description: 'Achievement updated' })
  @ApiResponse({ status: 404, description: 'Achievement not found' })
  async updateAchievement(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateAchievementDto,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.gamificationService.updateAchievement(tenantId, id, dto);
    return {
      success: true,
      message: 'Achievement updated successfully',
      data,
    };
  }

  @Delete('achievements/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete achievement' })
  @ApiParam({ name: 'id', description: 'Achievement UUID' })
  @ApiResponse({ status: 200, description: 'Achievement deleted' })
  @ApiResponse({ status: 404, description: 'Achievement not found' })
  async deleteAchievement(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    const result = await this.gamificationService.deleteAchievement(tenantId, id);
    return {
      success: true,
      message: 'Achievement deleted successfully',
      ...result,
    };
  }

  // ============================================
  // Leaderboard List Endpoints
  // ============================================

  @Get('leaderboards')
  @ApiOperation({ summary: 'List all leaderboards' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean })
  @ApiResponse({ status: 200, description: 'Leaderboards list retrieved' })
  async listLeaderboards(
    @Req() req: AuthenticatedRequest,
    @Query('isActive') isActive?: string,
  ) {
    const tenantId = this.getTenantId(req);
    const options = isActive !== undefined ? { isActive: isActive === 'true' } : undefined;
    const data = await this.gamificationService.listLeaderboards(tenantId, options);
    return {
      success: true,
      data,
    };
  }

  @Patch('leaderboards/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update leaderboard' })
  @ApiParam({ name: 'id', description: 'Leaderboard UUID' })
  @ApiResponse({ status: 200, description: 'Leaderboard updated' })
  @ApiResponse({ status: 404, description: 'Leaderboard not found' })
  async updateLeaderboard(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: Partial<CreateLeaderboardDto>,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.gamificationService.updateLeaderboardConfig(tenantId, id, dto as any);
    return {
      success: true,
      message: 'Leaderboard updated successfully',
      data,
    };
  }

  @Delete('leaderboards/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete leaderboard' })
  @ApiParam({ name: 'id', description: 'Leaderboard UUID' })
  @ApiResponse({ status: 200, description: 'Leaderboard deleted' })
  @ApiResponse({ status: 404, description: 'Leaderboard not found' })
  async deleteLeaderboard(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    const tenantId = this.getTenantId(req);
    const result = await this.gamificationService.deleteLeaderboard(tenantId, id);
    return {
      success: true,
      message: 'Leaderboard deleted successfully',
      ...result,
    };
  }
}
