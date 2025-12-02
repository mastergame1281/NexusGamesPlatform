import { Controller, Get, Post, Body, Param, Query, Patch } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CommissionService } from './commission.service';
import { DealService } from './deal.service';

@ApiTags('commissions')
@Controller('commissions')
export class CommissionController {
  constructor(
    private readonly commissionService: CommissionService,
    private readonly dealService: DealService,
  ) {}

  @Post('calculate')
  @ApiOperation({ summary: 'Calculate commission for player' })
  async calculate(@Body() data: any) {
    return this.commissionService.calculateForPlayer(
      data.playerId,
      data.activity,
      data.period,
    );
  }

  @Get()
  @ApiOperation({ summary: 'Get commissions' })
  async getCommissions(
    @Query('affiliateId') affiliateId?: string,
    @Query('playerId') playerId?: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.commissionService.getCommissions({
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
  @ApiOperation({ summary: 'Get commission summary' })
  async getSummary(
    @Param('affiliateId') affiliateId: string,
    @Param('period') period: string,
  ) {
    return this.commissionService.getCommissionSummary(affiliateId, period);
  }

  @Patch(':id/approve')
  @ApiOperation({ summary: 'Approve commission' })
  async approve(@Param('id') id: string) {
    return this.commissionService.approveCommission(id);
  }

  @Post('approve-batch')
  @ApiOperation({ summary: 'Approve multiple commissions' })
  async approveBatch(@Body('commissionIds') commissionIds: string[]) {
    return this.commissionService.approveCommissionsBatch(commissionIds);
  }

  // Deal endpoints
  @Post('deals')
  @ApiOperation({ summary: 'Create commission deal' })
  async createDeal(@Body() data: any) {
    return this.dealService.createDeal(data);
  }

  @Get('deals/:affiliateId')
  @ApiOperation({ summary: 'Get affiliate deals' })
  async getDeals(@Param('affiliateId') affiliateId: string) {
    return this.dealService.getDeals(affiliateId);
  }

  @Get('deals/:affiliateId/active')
  @ApiOperation({ summary: 'Get active deal' })
  async getActiveDeal(@Param('affiliateId') affiliateId: string) {
    return this.dealService.getActiveDeal(affiliateId);
  }

  @Patch('deals/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate deal' })
  async deactivateDeal(@Param('id') id: string) {
    return this.dealService.deactivateDeal(id);
  }
}
