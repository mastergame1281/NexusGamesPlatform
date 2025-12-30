import { Controller, Get, Post, Body, Patch, Param, Query, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AffiliateService } from './affiliate.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import { DashboardService } from '../reporting/dashboard.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    tenantId?: string;
  };
}

/**
 * Partners controller - alias for affiliates
 * Provides /partners endpoint for frontend compatibility
 */
@ApiTags('partners')
@Controller('partners')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PartnersController {
  constructor(
    private readonly affiliateService: AffiliateService,
    private readonly dashboardService: DashboardService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Get()
  @ApiOperation({ summary: 'Get all partners (affiliates)' })
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('parentId') parentId?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.findAll(tenantId, { status, type, parentId });
  }

  @Get('dashboard/:id')
  @ApiOperation({ summary: 'Get partner dashboard' })
  getDashboard(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dashboardService.getAffiliateDashboard(tenantId, id);
  }

  @Get('dashboard/:id/period-metrics')
  @ApiOperation({ summary: 'Get partner period metrics for dashboard' })
  getPeriodMetrics(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dashboardService.getPeriodMetrics(tenantId, id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get partner by ID' })
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.findOne(tenantId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Create new partner' })
  create(@Req() req: AuthenticatedRequest, @Body() createDto: CreateAffiliateDto) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.create(tenantId, createDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update partner' })
  update(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() updateDto: UpdateAffiliateDto) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.update(tenantId, id, updateDto);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate partner' })
  activate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.activate(tenantId, id);
  }

  @Post(':id/suspend')
  @ApiOperation({ summary: 'Suspend partner' })
  suspend(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body('reason') reason?: string) {
    const tenantId = this.getTenantId(req);
    return this.affiliateService.suspend(tenantId, id, reason);
  }
}
