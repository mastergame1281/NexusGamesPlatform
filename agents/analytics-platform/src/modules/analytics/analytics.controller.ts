import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import {
  RevenueAnalyticsDto,
  PlayerAnalyticsDto,
  GameAnalyticsDto,
  BonusAnalyticsDto,
  AnalyticsPeriod,
} from './dto/analytics.dto';

@ApiTags('analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * Get revenue analytics
   * GET /api/v1/analytics/revenue
   */
  @Get('revenue')
  @ApiOperation({ summary: 'Get revenue analytics' })
  @ApiResponse({ status: 200, description: 'Revenue analytics data' })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  @ApiQuery({ name: 'currency', required: false })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'groupBy', required: false, enum: AnalyticsPeriod })
  async getRevenueAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('currency') currency?: string,
    @Query('tenantId') tenantId?: string,
    @Query('groupBy') groupBy?: AnalyticsPeriod,
  ) {
    return this.analyticsService.getRevenueAnalytics({
      startDate,
      endDate,
      currency,
      tenantId,
      groupBy,
    });
  }

  /**
   * Get player analytics
   * GET /api/v1/analytics/players
   */
  @Get('players')
  @ApiOperation({ summary: 'Get player analytics' })
  @ApiResponse({ status: 200, description: 'Player analytics data' })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'country', required: false })
  @ApiQuery({ name: 'channel', required: false })
  @ApiQuery({ name: 'groupBy', required: false, enum: AnalyticsPeriod })
  async getPlayerAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('tenantId') tenantId?: string,
    @Query('country') country?: string,
    @Query('channel') channel?: string,
    @Query('groupBy') groupBy?: AnalyticsPeriod,
  ) {
    return this.analyticsService.getPlayerAnalytics({
      startDate,
      endDate,
      tenantId,
      country,
      channel,
      groupBy,
    });
  }

  /**
   * Get game analytics
   * GET /api/v1/analytics/games
   */
  @Get('games')
  @ApiOperation({ summary: 'Get game analytics' })
  @ApiResponse({ status: 200, description: 'Game analytics data' })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'providerCode', required: false })
  @ApiQuery({ name: 'gameType', required: false })
  @ApiQuery({ name: 'groupBy', required: false, enum: AnalyticsPeriod })
  async getGameAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('tenantId') tenantId?: string,
    @Query('providerCode') providerCode?: string,
    @Query('gameType') gameType?: string,
    @Query('groupBy') groupBy?: AnalyticsPeriod,
  ) {
    return this.analyticsService.getGameAnalytics({
      startDate,
      endDate,
      tenantId,
      providerCode,
      gameType,
      groupBy,
    });
  }

  /**
   * Get bonus analytics
   * GET /api/v1/analytics/bonuses
   */
  @Get('bonuses')
  @ApiOperation({ summary: 'Get bonus analytics' })
  @ApiResponse({ status: 200, description: 'Bonus analytics data' })
  @ApiQuery({ name: 'startDate', required: true })
  @ApiQuery({ name: 'endDate', required: true })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'bonusType', required: false })
  @ApiQuery({ name: 'campaignId', required: false })
  async getBonusAnalytics(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('tenantId') tenantId?: string,
    @Query('bonusType') bonusType?: string,
    @Query('campaignId') campaignId?: string,
  ) {
    return this.analyticsService.getBonusAnalytics({
      startDate,
      endDate,
      tenantId,
      bonusType,
      campaignId,
    });
  }
}
