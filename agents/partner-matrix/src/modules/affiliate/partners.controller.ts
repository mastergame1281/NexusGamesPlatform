import { Controller, Get, Post, Body, Patch, Param, Query, Req, Delete, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiResponse } from '@nestjs/swagger';
import { AffiliateService } from './affiliate.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import { CreateMFSAccountDto, UpdateMFSAccountDto, MFSAccountResponseDto, MFSAccountListResponseDto } from './dto/mfs-account.dto';
import { DashboardService } from '../reporting/dashboard.service';
import { MFSAccountService } from './mfs-account.service';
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
    private readonly mfsAccountService: MFSAccountService,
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

  // ============================================
  // MFS (Mobile Financial Services) Accounts
  // Supports bKash, Nagad, Rocket, Upay
  // ============================================

  @Get(':affiliateId/mfs-accounts')
  @ApiOperation({ summary: 'Get all MFS accounts for a partner' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiResponse({ status: 200, type: MFSAccountListResponseDto })
  getMFSAccounts(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.findByAffiliate(tenantId, affiliateId);
  }

  @Get(':affiliateId/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Get a specific MFS account' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiParam({ name: 'accountId', description: 'MFS Account ID' })
  @ApiResponse({ status: 200, type: MFSAccountResponseDto })
  getMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.findOne(tenantId, affiliateId, accountId);
  }

  @Post(':affiliateId/mfs-accounts')
  @ApiOperation({ summary: 'Create a new MFS account for a partner' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiResponse({ status: 201, type: MFSAccountResponseDto })
  createMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Body() dto: CreateMFSAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.create(tenantId, affiliateId, dto);
  }

  @Patch(':affiliateId/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Update an MFS account' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiParam({ name: 'accountId', description: 'MFS Account ID' })
  @ApiResponse({ status: 200, type: MFSAccountResponseDto })
  updateMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('accountId') accountId: string,
    @Body() dto: UpdateMFSAccountDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.update(tenantId, affiliateId, accountId, dto);
  }

  @Post(':affiliateId/mfs-accounts/:accountId/set-primary')
  @ApiOperation({ summary: 'Set an MFS account as primary for payouts' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiParam({ name: 'accountId', description: 'MFS Account ID' })
  @ApiResponse({ status: 200, type: MFSAccountResponseDto })
  setPrimaryMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.mfsAccountService.setPrimary(tenantId, affiliateId, accountId);
  }

  @Delete(':affiliateId/mfs-accounts/:accountId')
  @ApiOperation({ summary: 'Delete an MFS account' })
  @ApiParam({ name: 'affiliateId', description: 'Partner/Affiliate ID' })
  @ApiParam({ name: 'accountId', description: 'MFS Account ID' })
  @ApiResponse({ status: 200, schema: { properties: { success: { type: 'boolean' } } } })
  async deleteMFSAccount(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('accountId') accountId: string,
  ) {
    const tenantId = this.getTenantId(req);
    await this.mfsAccountService.delete(tenantId, affiliateId, accountId);
    return { success: true };
  }
}
