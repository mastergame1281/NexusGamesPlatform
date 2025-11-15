import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { LoyaltyService } from '../services/loyalty.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Loyalty')
@Controller('loyalty')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class LoyaltyController {
  constructor(private readonly loyaltyService: LoyaltyService) {}

  @Post('tiers')
  @ApiOperation({ summary: 'Create loyalty tier' })
  async createTier(@Body() data: any) {
    return this.loyaltyService.createTier(data);
  }

  @Put('tiers/:id')
  @ApiOperation({ summary: 'Update loyalty tier' })
  async updateTier(@Param('id') id: string, @Body() data: any) {
    return this.loyaltyService.updateTier(id, data);
  }

  @Get('tiers')
  @ApiOperation({ summary: 'Get loyalty tiers' })
  async getTiers(@Query('tenantId') tenantId: string) {
    return this.loyaltyService.getTiers(tenantId);
  }

  @Post('player/:playerId/initialize')
  @ApiOperation({ summary: 'Initialize player loyalty' })
  async initializePlayer(
    @Param('playerId') playerId: string,
    @Query('tenantId') tenantId: string,
  ) {
    return this.loyaltyService.initializePlayerLoyalty(playerId, tenantId);
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player loyalty' })
  async getPlayerLoyalty(@Param('playerId') playerId: string) {
    return this.loyaltyService.getPlayerLoyalty(playerId);
  }

  @Get('player/:playerId/stats')
  @ApiOperation({ summary: 'Get player loyalty stats' })
  async getLoyaltyStats(@Param('playerId') playerId: string) {
    return this.loyaltyService.getLoyaltyStats(playerId);
  }

  @Post('player/:playerId/points')
  @ApiOperation({ summary: 'Award points to player' })
  async awardPoints(
    @Param('playerId') playerId: string,
    @Body() data: { points: number; source: string; metadata?: any },
  ) {
    return this.loyaltyService.awardPoints(
      playerId,
      data.points,
      data.source,
      data.metadata,
    );
  }

  @Post('player/:playerId/redeem')
  @ApiOperation({ summary: 'Redeem points' })
  async redeemPoints(
    @Param('playerId') playerId: string,
    @Body() data: { points: number; reason: string },
  ) {
    return this.loyaltyService.redeemPoints(playerId, data.points, data.reason);
  }

  @Post('player/:playerId/weekly-bonus')
  @ApiOperation({ summary: 'Award weekly bonus' })
  async awardWeeklyBonus(@Param('playerId') playerId: string) {
    return this.loyaltyService.awardWeeklyBonus(playerId);
  }

  @Post('player/:playerId/birthday-bonus')
  @ApiOperation({ summary: 'Award birthday bonus' })
  async awardBirthdayBonus(@Param('playerId') playerId: string) {
    return this.loyaltyService.awardBirthdayBonus(playerId);
  }
}
