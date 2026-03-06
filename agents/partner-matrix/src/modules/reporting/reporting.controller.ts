import { Controller, Get, Param, Query, Req, Res, UseGuards, BadRequestException, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiProduces } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ReportingService } from './reporting.service';
import { DashboardService } from './dashboard.service';
import { ReportService } from './report.service';
import { MemberSearchDto } from './dto/member-search.dto';
import { PerformanceQueryDto, ClicksReportQueryDto, CommissionQueryDto, ActivityQueryDto, PlayerPerformanceQueryDto, DailyStatsQueryDto, ProductBreakdownQueryDto } from './dto/performance-report.dto';
import { DownlinePerformanceQueryDto } from './dto/downline-performance.dto';
import { ExportMembersDto, ExportFormat } from './dto/export-members.dto';
import { TransactionsQueryDto } from './dto/member-transactions.dto';
import { BettingHistoryQueryDto } from './dto/betting-history.dto';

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

  @Get(':affiliateId/members/export')
  @ApiOperation({ summary: 'Export affiliate members to CSV or JSON' })
  @ApiProduces('text/csv', 'application/json')
  async exportMembers(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: ExportMembersDto,
    @Res() res: Response,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);

    const data = await this.reportService.exportMembers(tenantId, affiliateId, query);

    if (query.format === ExportFormat.JSON) {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=members.json');
    } else {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=members.csv');
    }

    return res.send(data);
  }

  @Get(':affiliateId/members/:username')
  @ApiOperation({ summary: 'Get member details by username' })
  getMemberByUsername(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('username') username: string,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getMemberByUsername(tenantId, affiliateId, username);
  }

  @Get(':affiliateId/members/:username/activity')
  @ApiOperation({ summary: 'Get member activity history (logins, bets, deposits, withdrawals)' })
  getMemberActivity(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('username') username: string,
    @Query() query: ActivityQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getMemberActivity(tenantId, affiliateId, username, query);
  }

  @Get(':affiliateId/members/:username/transactions')
  @ApiOperation({ summary: 'Get member transactions (deposits and withdrawals)' })
  getMemberTransactions(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('username') username: string,
    @Query() query: TransactionsQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getMemberTransactions(tenantId, affiliateId, username, query);
  }

  @Get(':affiliateId/members/:username/betting-history')
  @ApiOperation({ summary: 'Get member betting history' })
  getMemberBettingHistory(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('username') username: string,
    @Query() query: BettingHistoryQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getMemberBettingHistory(tenantId, affiliateId, username, query);
  }

  @Get(':affiliateId/player-performance')
  @ApiOperation({ summary: 'Get player performance report' })
  getPlayerPerformance(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: PlayerPerformanceQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getPlayerPerformance(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/player-performance/export')
  @ApiOperation({ summary: 'Export player performance report' })
  @ApiProduces('text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  async exportPlayerPerformance(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: PlayerPerformanceQueryDto,
    @Query('format') format: 'csv' | 'xlsx' = 'csv',
    @Res() res: Response,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);

    const data = await this.reportService.exportPlayerPerformance(tenantId, affiliateId, query, format);

    if (format === 'xlsx') {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=player-performance.xlsx');
    } else {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=player-performance.csv');
    }

    return res.send(data);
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

  @Get(':affiliateId/daily-stats')
  @ApiOperation({ summary: 'Get daily stats breakdown' })
  getDailyStats(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: DailyStatsQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getDailyStats(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/product-breakdown')
  @ApiOperation({ summary: 'Get product type breakdown (casino, sports, etc.)' })
  getProductBreakdown(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: ProductBreakdownQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getProductBreakdown(tenantId, affiliateId, query);
  }

  @Get(':affiliateId/downline-performance')
  @ApiOperation({ summary: 'Get downline (sub-affiliate) performance report' })
  getDownlinePerformance(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query() query: DownlinePerformanceQueryDto,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getDownlinePerformance(tenantId, affiliateId, query);
  }

  @Get('registrations-ftds/:affiliateId')
  @ApiOperation({ summary: 'Get registrations and FTDs report' })
  getRegistrationsFtds(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Query('dateFrom') dateFrom?: string,
    @Query('dateTo') dateTo?: string,
    @Query('keywords') keywords?: string,
    @Query('currency') currency?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    this.verifyAffiliateAccess(req, affiliateId);
    return this.reportService.getRegistrationsFtds(tenantId, affiliateId, {
      dateFrom,
      dateTo,
      keywords,
      currency,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 10,
    });
  }
}
