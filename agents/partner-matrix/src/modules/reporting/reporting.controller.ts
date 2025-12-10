import { Controller, Get, Param, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportingController {
  constructor(
    private readonly reportingService: ReportingService,
    private readonly dashboardService: DashboardService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Get('dashboard/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate dashboard' })
  getDashboard(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.dashboardService.getAffiliateDashboard(tenantId, affiliateId);
  }

  @Get('players/:affiliateId')
  @ApiOperation({ summary: 'Get player report' })
  getPlayerReport(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.reportingService.getPlayerReport(
      tenantId,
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
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.reportingService.getCommissionReport(tenantId, affiliateId, period);
  }

  @Get('performance/:affiliateId/:period')
  @ApiOperation({ summary: 'Get performance metrics' })
  getPerformanceMetrics(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.reportingService.getPerformanceMetrics(tenantId, affiliateId, period);
  }
}
