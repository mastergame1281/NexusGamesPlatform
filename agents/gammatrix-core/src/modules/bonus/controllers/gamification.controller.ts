import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { GamificationService } from '../services/gamification.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Gamification')
@Controller('gamification')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class GamificationController {
  constructor(private readonly gamificationService: GamificationService) {}

  // Achievements
  @Post('achievements')
  @ApiOperation({ summary: 'Create achievement' })
  async createAchievement(@Body() data: any) {
    return this.gamificationService.createAchievement(data);
  }

  @Get('achievements/player/:playerId')
  @ApiOperation({ summary: 'Get player achievements' })
  async getPlayerAchievements(@Param('playerId') playerId: string) {
    return this.gamificationService.getPlayerAchievements(playerId);
  }

  @Post('achievements/:achievementId/claim')
  @ApiOperation({ summary: 'Claim achievement rewards' })
  async claimAchievement(
    @Param('achievementId') achievementId: string,
    @Body() data: { playerId: string },
  ) {
    return this.gamificationService.claimAchievementRewards(data.playerId, achievementId);
  }

  // Missions
  @Post('missions')
  @ApiOperation({ summary: 'Create mission' })
  async createMission(@Body() data: any) {
    return this.gamificationService.createMission(data);
  }

  @Post('missions/assign/:playerId')
  @ApiOperation({ summary: 'Assign missions to player' })
  async assignMissions(
    @Param('playerId') playerId: string,
    @Query('tenantId') tenantId: string,
  ) {
    return this.gamificationService.assignMissionsToPlayer(playerId, tenantId);
  }

  @Post('missions/:missionId/claim')
  @ApiOperation({ summary: 'Claim mission rewards' })
  async claimMission(
    @Param('missionId') missionId: string,
    @Body() data: { playerId: string },
  ) {
    return this.gamificationService.claimMissionRewards(data.playerId, missionId);
  }

  // Leaderboards
  @Post('leaderboards')
  @ApiOperation({ summary: 'Create leaderboard' })
  async createLeaderboard(@Body() data: any) {
    return this.gamificationService.createLeaderboard(data);
  }

  @Get('leaderboards/:id')
  @ApiOperation({ summary: 'Get leaderboard' })
  async getLeaderboard(
    @Param('id') id: string,
    @Query('limit') limit?: number,
  ) {
    return this.gamificationService.getLeaderboard(id, limit);
  }

  @Post('leaderboards/:id/update')
  @ApiOperation({ summary: 'Update leaderboard standing' })
  async updateStanding(
    @Param('id') leaderboardId: string,
    @Body() data: { playerId: string; username: string; score: number },
  ) {
    return this.gamificationService.updateLeaderboardStanding(
      leaderboardId,
      data.playerId,
      data.username,
      data.score,
    );
  }

  @Post('leaderboards/:id/finalize')
  @ApiOperation({ summary: 'Finalize leaderboard and award prizes' })
  async finalizeLeaderboard(@Param('id') leaderboardId: string) {
    return this.gamificationService.finalizeLeaderboard(leaderboardId);
  }
}
