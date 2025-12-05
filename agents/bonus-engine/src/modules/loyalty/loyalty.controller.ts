import { Controller, Get, Post, Put, Param, Body } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { LoyaltyService } from './loyalty.service';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('loyalty')
@Controller('loyalty')
@ApiBearerAuth()
export class LoyaltyController {
  constructor(private loyaltyService: LoyaltyService) {}

  @Get('tiers')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all loyalty tiers' })
  @ApiResponse({ status: 200, description: 'Tiers retrieved' })
  async getAllTiers() {
    return this.loyaltyService.getAllTiers();
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player loyalty status' })
  @ApiResponse({ status: 200, description: 'Loyalty status retrieved' })
  async getPlayerLoyalty(@Param('playerId') playerId: string) {
    return this.loyaltyService.getPlayerLoyalty(playerId);
  }

  @Post('player/:playerId/points')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Award loyalty points to player' })
  @ApiResponse({ status: 200, description: 'Points awarded' })
  async awardPoints(
    @Param('playerId') playerId: string,
    @Body('points') points: number,
    @Body('reason') reason: string,
  ) {
    return this.loyaltyService.awardPoints(playerId, points, reason);
  }
}
