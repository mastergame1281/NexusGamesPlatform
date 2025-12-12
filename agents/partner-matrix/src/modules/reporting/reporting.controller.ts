import { Controller, Get, Param, Query, Req, UseGuards, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; type?: string; };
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

  private verifyAffiliateAccess(req: AuthenticatedRequest, affiliateId: string): void {
    // Admins can access any affiliate in their tenant
    if (req.user?.type === 'admin') return;
    // Affiliates can only access their own data
    if (req.user?.sub !== affiliateId) {
      throw new ForbiddenException('Access denied: You can only access your own data');
    }
  }

  @Get('dashboard/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate dashboard' })
  getDashboard(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.dashboardService.getAffiliateDashboard(tenantId, affiliateId);
  }

  @Get('players/:affiliateId')
  @ApiOperation({ summary: 'Get player report' })
  getPlayerReport(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);

    // Default to last 30 days if dates not provided
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const defaultEnd = now;

    const parsedStartDate = startDate ? new Date(startDate) : defaultStart;
    const parsedEndDate = endDate ? new Date(endDate) : defaultEnd;

    // Validate dates
    if (isNaN(parsedStartDate.getTime()) || isNaN(parsedEndDate.getTime())) {
      throw new BadRequestException('Invalid date format. Use ISO 8601 format (YYYY-MM-DD)');
    }

    return this.reportingService.getPlayerReport(
      tenantId,
      affiliateId,
      parsedStartDate,
      parsedEndDate,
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
    this.verifyAffiliateAccess(req, affiliateId);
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
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportingService.getPerformanceMetrics(tenantId, affiliateId, period);
  }
}
