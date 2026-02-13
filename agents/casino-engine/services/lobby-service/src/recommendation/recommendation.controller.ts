import { Controller, Get, Post, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { RecommendationService } from './recommendation.service';

@ApiTags('recommendations')
@Controller('recommendations')
export class RecommendationController {
  private readonly logger = new Logger(RecommendationController.name);

  constructor(private readonly recommendationService: RecommendationService) {}

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get personalized recommendations for a player' })
  async getForPlayer(
    @Headers('x-tenant-id') tenantId: string,
    @Param('playerId') playerId: string,
    @Query('limit') limit?: string,
  ) {
    this.logger.log(`GET /recommendations/player/${playerId} - Getting recommendations for tenant ${tenantId}`);
    const numLimit = limit ? parseInt(limit, 10) : 10;
    return this.recommendationService.getForPlayer(tenantId, playerId, numLimit);
  }

  @Get('reason/:reason')
  @ApiOperation({ summary: 'Get recommendations by reason (popular, trending, new, etc.)' })
  async getByReason(
    @Headers('x-tenant-id') tenantId: string,
    @Param('reason') reason: string,
    @Query('limit') limit?: string,
  ) {
    this.logger.log(`GET /recommendations/reason/${reason} - Getting recommendations for tenant ${tenantId}`);
    const numLimit = limit ? parseInt(limit, 10) : 10;
    return this.recommendationService.getByReason(tenantId, reason, numLimit);
  }

  @Post()
  @ApiOperation({ summary: 'Store a recommendation (internal/batch use)' })
  async upsert(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: { playerId: string; gameId: string; score: number; reason: string },
  ) {
    this.logger.log(`POST /recommendations - Upserting recommendation for tenant ${tenantId}`);
    return this.recommendationService.upsert(tenantId, body.playerId, body.gameId, body.score, body.reason);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Bulk store recommendations (internal/batch use)' })
  async bulkUpsert(
    @Headers('x-tenant-id') tenantId: string,
    @Body() body: { recommendations: Array<{ playerId: string; gameId: string; score: number; reason: string }> },
  ) {
    this.logger.log(`POST /recommendations/bulk - Bulk upserting for tenant ${tenantId}`);
    const count = await this.recommendationService.bulkUpsert(tenantId, body.recommendations);
    return { upserted: count };
  }

  @Delete('player/:playerId')
  @ApiOperation({ summary: 'Clear recommendations for a player' })
  async clearForPlayer(
    @Headers('x-tenant-id') tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    this.logger.log(`DELETE /recommendations/player/${playerId} - Clearing for tenant ${tenantId}`);
    return this.recommendationService.clearForPlayer(tenantId, playerId);
  }
}
