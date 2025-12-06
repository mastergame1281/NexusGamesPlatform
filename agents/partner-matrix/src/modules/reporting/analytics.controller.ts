import { Controller, Get, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AnalyticsService } from './analytics.service';
import {
  GetKPIsDto,
  GetCohortAnalysisDto,
  GetTopPerformersDto,
  GetCampaignROIDto,
  AffiliateKPIsResponse,
  CohortDataResponse,
  TopPerformerResponse,
  CampaignROIResponse,
} from './dto/analytics.dto';

@ApiTags('Analytics')
@Controller('analytics')
// @UseGuards(JwtAuthGuard, RolesGuard) // Uncomment when auth is implemented
@ApiBearerAuth()
export class AnalyticsController {
  constructor(private analyticsService: AnalyticsService) {}

  @Get('kpis')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get affiliate KPIs for a date range' })
  @ApiResponse({
    status: 200,
    description: 'KPIs retrieved successfully',
    type: AffiliateKPIsResponse,
  })
  async getAffiliateKPIs(@Query() query: GetKPIsDto): Promise<AffiliateKPIsResponse> {
    const dateRange = {
      startDate: new Date(query.startDate),
      endDate: new Date(query.endDate),
    };

    return this.analyticsService.getAffiliateKPIs(query.affiliateId, dateRange);
  }

  @Get('cohorts')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get player cohort analysis for an affiliate' })
  @ApiResponse({
    status: 200,
    description: 'Cohort analysis retrieved successfully',
    type: [CohortDataResponse],
  })
  async getPlayerCohortAnalysis(@Query() query: GetCohortAnalysisDto): Promise<CohortDataResponse[]> {
    return this.analyticsService.getPlayerCohortAnalysis(query.affiliateId);
  }

  @Get('top-performers')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get top performing affiliates' })
  @ApiResponse({
    status: 200,
    description: 'Top performers retrieved successfully',
    type: [TopPerformerResponse],
  })
  async getTopPerformers(@Query() query: GetTopPerformersDto): Promise<TopPerformerResponse[]> {
    return this.analyticsService.getTopPerformers(query.limit, query.metric);
  }

  @Get('campaign-roi')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get campaign ROI analysis' })
  @ApiResponse({
    status: 200,
    description: 'Campaign ROI retrieved successfully',
    type: CampaignROIResponse,
  })
  async getCampaignROI(@Query() query: GetCampaignROIDto): Promise<CampaignROIResponse> {
    return this.analyticsService.getCampaignROI(query.campaignId);
  }

  @Get('affiliate-summary')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get comprehensive affiliate performance summary' })
  @ApiResponse({
    status: 200,
    description: 'Affiliate summary retrieved successfully',
  })
  async getAffiliateSummary(@Query('affiliateId') affiliateId: string) {
    // Get last 30 days data
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [kpis, cohorts] = await Promise.all([
      this.analyticsService.getAffiliateKPIs(affiliateId, { startDate, endDate }),
      this.analyticsService.getPlayerCohortAnalysis(affiliateId),
    ]);

    return {
      affiliateId,
      period: {
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      },
      kpis,
      cohorts: cohorts.slice(0, 6), // Last 6 months
    };
  }

  @Get('leaderboard')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get performance leaderboard across all metrics' })
  @ApiResponse({
    status: 200,
    description: 'Leaderboard retrieved successfully',
  })
  async getLeaderboard() {
    const [byRevenue, byConversions, byPlayers] = await Promise.all([
      this.analyticsService.getTopPerformers(10, 'revenue'),
      this.analyticsService.getTopPerformers(10, 'conversions'),
      this.analyticsService.getTopPerformers(10, 'players'),
    ]);

    return {
      byRevenue,
      byConversions,
      byPlayers,
    };
  }
}
