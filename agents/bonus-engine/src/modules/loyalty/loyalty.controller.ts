import { Controller, Get, Post, Put, Patch, Delete, Param, Body, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { LoyaltyService } from './loyalty.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateLoyaltyTierDto } from './dto/create-loyalty-tier.dto';
import { UpdateLoyaltyTierDto } from './dto/update-loyalty-tier.dto';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('loyalty')
@Controller('loyalty')
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class LoyaltyController {
  constructor(private loyaltyService: LoyaltyService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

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
    const loyaltyData = await this.loyaltyService.getPlayerLoyalty(playerId);
    return {
      success: true,
      data: loyaltyData,
    };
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

  @Post('tiers')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create loyalty tier' })
  @ApiResponse({ status: 201, description: 'Tier created' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async createTier(@Req() req: AuthenticatedRequest, @Body() dto: CreateLoyaltyTierDto) {
    const tenantId = this.getTenantId(req);
    return this.loyaltyService.createTier(tenantId, dto);
  }

  @Patch('tiers/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update loyalty tier' })
  @ApiResponse({ status: 200, description: 'Tier updated' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  async updateTier(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateLoyaltyTierDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.loyaltyService.updateTier(tenantId, id, dto);
  }

  @Delete('tiers/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete loyalty tier' })
  @ApiResponse({ status: 200, description: 'Tier deleted' })
  @ApiResponse({ status: 404, description: 'Tier not found' })
  async deleteTier(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.loyaltyService.deleteTier(tenantId, id);
  }
}
