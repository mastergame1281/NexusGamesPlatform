import { Controller, Get, Post, Param, Query, UseGuards, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { ReferralService } from './referral.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';

@ApiTags('referral')
@Controller('referral')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReferralController {
  private readonly logger = new Logger(ReferralController.name);

  constructor(private readonly referralService: ReferralService) {}

  @Get('player/:playerId/stats')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Get referral statistics for a player' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  async getStats(@Param('playerId') playerId: string) {
    this.logger.log(`GET /api/v1/referral/player/${playerId}/stats`);
    return this.referralService.getReferralStats(playerId);
  }

  @Get('player/:playerId/records')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Get referral records for a player' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  @ApiQuery({ name: 'bonusType', required: false, description: 'Filter by bonus type' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status (pending, completed, cancelled)' })
  @ApiQuery({ name: 'page', required: false, description: 'Page number', type: Number })
  @ApiQuery({ name: 'limit', required: false, description: 'Items per page', type: Number })
  async getRecords(
    @Param('playerId') playerId: string,
    @Query('bonusType') bonusType?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    this.logger.log(`GET /api/v1/referral/player/${playerId}/records`);
    return this.referralService.getReferralRecords(playerId, {
      bonusType,
      status,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
  }

  @Post('player/:playerId/claim')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Claim available referral rewards' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  async claimRewards(@Param('playerId') playerId: string) {
    this.logger.log(`POST /api/v1/referral/player/${playerId}/claim`);
    return this.referralService.claimRewards(playerId);
  }

  @Post('player/:playerId/generate-code')
  @UseGuards(PlayerAccessGuard)
  @ApiOperation({ summary: 'Generate or get existing referral code' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  async generateCode(@Param('playerId') playerId: string) {
    this.logger.log(`POST /api/v1/referral/player/${playerId}/generate-code`);
    return this.referralService.generateReferralCode(playerId);
  }
}
