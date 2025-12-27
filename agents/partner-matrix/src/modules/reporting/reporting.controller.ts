import { Controller, Get, Param, Query, Req, UseGuards, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { ReportService } from './report.service';
import { MemberSearchDto } from './dto/member-search.dto';
import { PerformanceQueryDto, ClicksReportQueryDto, CommissionQueryDto } from './dto/performance-report.dto';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; type?: string; };
}

@ApiTags('reports')
@Controller('reports')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReportingController {
  constructor(
    private readonly reportingService: ReportingService,
    private readonly dashboardService: DashboardService,
    private readonly reportService: ReportService,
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

  // New Member Search and Performance Report endpoints

  @Get(':affiliateId/members')
  @ApiOperation({ summary: 'Search affiliate members' })
  searchMembers(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: MemberSearchDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.searchMembers(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/performance-stats')
  @ApiOperation({ summary: 'Get performance statistics' })
  getPerformanceStats(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: PerformanceQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getPerformanceStats(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/clicks')
  @ApiOperation({ summary: 'Get clicks report' })
  getClicksReport(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: ClicksReportQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getClicksReport(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/commission-report')
  @ApiOperation({ summary: 'Get commission report' })
  getCommissionReportDetails(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: CommissionQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getCommissionReport(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/dashboard-stats')
  @ApiOperation({ summary: 'Get dashboard stats' })
  getDashboardStats(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getDashboardStats(tenantId, affiliateId);
  }
}
