import { Controller, Get, Post, Put, Patch, Delete, Param, Query, Body, Req, BadRequestException, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { LoyaltyService } from './loyalty.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateLoyaltyTierDto } from './dto/create-loyalty-tier.dto';
import { UpdateLoyaltyTierDto } from './dto/update-loyalty-tier.dto';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('loyalty')
@Controller('loyalty')
@UseGuards(JwtAuthGuard, RolesGuard)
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
  @ApiOperation({ summary: 'Get all loyalty tiers' })
  @ApiResponse({ status: 200, description: 'Tiers retrieved' })
  async getAllTiers(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    return this.loyaltyService.getAllTiers(tenantId);
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player loyalty status' })
  @ApiResponse({ status: 200, description: 'Loyalty status retrieved' })
  async getPlayerLoyalty(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    const loyaltyData = await this.loyaltyService.getPlayerLoyalty(playerId, tenantId);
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
    @Req() req: AuthenticatedRequest,
    @Param('playerId') playerId: string,
    @Body('points') points: number,
    @Body('reason') reason: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.loyaltyService.awardPoints(playerId, points, reason, tenantId);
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

  @Get('players')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Search players by loyalty status' })
  @ApiQuery({ name: 'tierId', required: false, description: 'Filter by loyalty tier ID' })
  @ApiQuery({ name: 'minPoints', required: false, type: Number, description: 'Minimum loyalty points' })
  @ApiQuery({ name: 'maxPoints', required: false, type: Number, description: 'Maximum loyalty points' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 0 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiResponse({ status: 200, description: 'Players list retrieved' })
  async searchPlayers(
    @Req() req: AuthenticatedRequest,
    @Query('tierId') tierId?: string,
    @Query('minPoints') minPoints?: string,
    @Query('maxPoints') maxPoints?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    const result = await this.loyaltyService.searchPlayers(tenantId, {
      tierId,
      minPoints: minPoints ? parseInt(minPoints, 10) : undefined,
      maxPoints: maxPoints ? parseInt(maxPoints, 10) : undefined,
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? parseInt(limit, 10) : 20,
    });
    return {
      success: true,
      ...result,
    };
  }
}
