import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { DashboardService } from './dashboard.service';

@ApiTags('dashboard')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  /**
   * Get dashboard overview with all widgets
   * GET /api/v1/dashboard/overview
   */
  @Get('overview')
  @ApiOperation({ summary: 'Get dashboard overview with all widgets' })
  @ApiResponse({ status: 200, description: 'Dashboard overview data' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getOverview(@Query('tenantId') tenantId?: string) {
    return this.dashboardService.getDashboardOverview(tenantId);
  }

  /**
   * Get specific widget data
   * GET /api/v1/dashboard/widgets/:widgetId
   */
  @Get('widgets/:widgetId')
  @ApiOperation({ summary: 'Get specific widget data' })
  @ApiResponse({ status: 200, description: 'Widget data' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getWidget(
    @Param('widgetId') widgetId: string,
    @Query('tenantId') tenantId?: string,
  ) {
    return this.dashboardService.getWidget(widgetId, tenantId);
  }

  /**
   * Get KPI summary for quick stats
   * GET /api/v1/dashboard/kpi
   */
  @Get('kpi')
  @ApiOperation({ summary: 'Get KPI summary' })
  @ApiResponse({ status: 200, description: 'KPI summary data' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getKpiSummary(@Query('tenantId') tenantId?: string) {
    return this.dashboardService.getKpiSummary(tenantId);
  }

  /**
   * Get real-time stats
   * GET /api/v1/dashboard/realtime
   */
  @Get('realtime')
  @ApiOperation({ summary: 'Get real-time stats' })
  @ApiResponse({ status: 200, description: 'Real-time statistics' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getRealTimeStats(@Query('tenantId') tenantId?: string) {
    return this.dashboardService.getRealTimeStats(tenantId);
  }
}
