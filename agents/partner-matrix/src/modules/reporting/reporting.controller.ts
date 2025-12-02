import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';

@ApiTags('reports')
@Controller('reports')
export class ReportingController {
  constructor(
    private readonly reportingService: ReportingService,
    private readonly dashboardService: DashboardService,
  ) {}

  @Get('dashboard/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate dashboard' })
  getDashboard(@Param('affiliateId') affiliateId: string) {
    return this.dashboardService.getAffiliateDashboard(affiliateId);
  }

  @Get('players/:affiliateId')
  @ApiOperation({ summary: 'Get player report' })
  getPlayerReport(
    @Param('affiliateId') affiliateId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reportingService.getPlayerReport(
      affiliateId,
      new Date(startDate),
      new Date(endDate),
      {
        status,
        page: page ? parseInt(page, 10) : 1,
        limit: limit ? parseInt(limit, 10) : 20,
      },
    );
  }

  @Get('commissions/:affiliateId/:period')
  @ApiOperation({ summary: 'Get commission report' })
  getCommissionReport(
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
  ) {
    return this.reportingService.getCommissionReport(affiliateId, period);
  }

  @Get('performance/:affiliateId/:period')
  @ApiOperation({ summary: 'Get performance metrics' })
  getPerformanceMetrics(
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
  ) {
    return this.reportingService.getPerformanceMetrics(affiliateId, period);
  }
}
