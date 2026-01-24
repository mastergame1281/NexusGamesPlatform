import { Controller, Get, Post, Body, Param, Query, Patch, Delete, Req, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CommissionService } from './commission.service';
import { DealService } from './deal.service';

interface AuthenticatedRequest extends Request {
  user?: { sub: string; tenantId?: string; };
}

@ApiTags('commissions')
@Controller('commissions')
@UseGuards(JwtAuthGuard)
export class CommissionController {
  constructor(
    private readonly commissionService: CommissionService,
    private readonly dealService: DealService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('Tenant context required');
    return tenantId;
  }

  @Post('calculate')
  @ApiOperation({ summary: 'Calculate commission for player' })
  async calculate(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.commissionService.calculateForPlayer(
      tenantId,
      data.playerId,
      data.activity,
      data.period,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Get commissions' })
  async getCommissions(
    @Req() req: AuthenticatedRequest,
    @Query('affiliateId') affiliateId?: string,
    @Query('playerId') playerId?: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.commissionService.getCommissions(tenantId, {
      affiliateId,
      playerId,
      status,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 20,
    });
  }

  @Get('summary/:affiliateId/:period')
  @ApiOperation({ summary: 'Get commission summary with optional currency filter' })
  async getSummary(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
    @Query('currency') currency?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.commissionService.getCommissionSummary(tenantId, affiliateId, period, currency);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve commission' })
  async approve(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.commissionService.approveCommission(tenantId, id);
  }

  @Post('approve-batch')
  @ApiOperation({ summary: 'Approve multiple commissions' })
  async approveBatch(@Req() req: AuthenticatedRequest, @Body('commissionIds') commissionIds: string[]) {
    const tenantId = this.getTenantId(req);
    return this.commissionService.approveCommissionsBatch(tenantId, commissionIds);
  }

  // Deal endpoints

  @Get('deals')
  @ApiOperation({ summary: 'Get all commission deals with filters' })
  async getAllDeals(
    @Req() req: AuthenticatedRequest,
    @Query('affiliateId') affiliateId?: string,
    @Query('dealType') dealType?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getAllDeals(tenantId, {
      affiliateId,
      dealType,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      page: page ? parseInt(page, 10) : 1,
      limit: limit ? parseInt(limit, 10) : 50,
    });
  }

  @Post('deals')
  @ApiOperation({ summary: 'Create commission deal' })
  async createDeal(@Req() req: AuthenticatedRequest, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.dealService.createDeal(tenantId, data);
  }

  @Get('deals/affiliate/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate deals' })
  async getAffiliateDeals(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getDeals(tenantId, affiliateId);
  }

  @Get('deals/affiliate/:affiliateId/active')
  @ApiOperation({ summary: 'Get active deal for affiliate' })
  async getActiveDeal(@Req() req: AuthenticatedRequest, @Param('affiliateId') affiliateId: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getActiveDeal(tenantId, affiliateId);
  }

  @Get('deals/:id/active')
  @ApiOperation({ summary: 'Get active deal for affiliate (alternate route)' })
  async getActiveDealAlt(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getActiveDeal(tenantId, id);
  }

  @Get('deals/:id')
  @ApiOperation({ summary: 'Get deal by ID or affiliate deals' })
  async getDealById(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    // First try to find a deal with this ID
    try {
      return await this.dealService.getDealById(tenantId, id);
    } catch (error) {
      // If deal not found, try to get deals for affiliate with this ID
      const affiliateDeals = await this.dealService.getDeals(tenantId, id);
      if (affiliateDeals && affiliateDeals.length > 0) {
        return affiliateDeals;
      }
      // Re-throw original error if no affiliate deals found either
      throw error;
    }
  }

  @Patch('deals/:id')
  @ApiOperation({ summary: 'Update deal' })
  async updateDeal(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() data: any) {
    const tenantId = this.getTenantId(req);
    return this.dealService.updateDeal(tenantId, id, data);
  }

  @Delete('deals/:id')
  @ApiOperation({ summary: 'Delete deal' })
  async deleteDeal(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.deactivateDeal(tenantId, id);
  }

  @Patch('deals/:id/activate')
  @ApiOperation({ summary: 'Activate deal' })
  async activateDeal(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.updateDeal(tenantId, id, { isActive: true });
  }

  @Patch('deals/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate deal' })
  async deactivateDeal(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.dealService.deactivateDeal(tenantId, id);
  }

  // Effective Deal endpoints (Tier System)

  @Get('deals/affiliate/:affiliateId/effective')
  @ApiOperation({ summary: 'Get effective deal for affiliate (custom override or tier-based)' })
  async getEffectiveDeal(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.dealService.getEffectiveDeal(tenantId, affiliateId);
  }

  @Delete('deals/affiliate/:affiliateId/custom')
  @ApiOperation({ summary: 'Remove custom deal for affiliate (revert to tier-based deal)' })
  async removeCustomDeal(
    @Req() req: AuthenticatedRequest,
    @Param('affiliateId') affiliateId: string,
  ) {
    const tenantId = this.getTenantId(req);
    return this.dealService.removeCustomDeal(tenantId, affiliateId);
  }
}
