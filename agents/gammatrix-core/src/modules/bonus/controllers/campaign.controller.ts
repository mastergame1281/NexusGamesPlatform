import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { CampaignService } from '../services/campaign.service';
import { CreateCampaignDto } from '../dto/create-campaign.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Campaign')
@Controller('campaign')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class CampaignController {
  constructor(private readonly campaignService: CampaignService) {}

  @Post()
  @ApiOperation({ summary: 'Create campaign' })
  async createCampaign(@Body() dto: CreateCampaignDto) {
    const data: any = { ...dto };
    data.startDate = new Date(dto.startDate);
    data.endDate = new Date(dto.endDate);
    return this.campaignService.createCampaign(data);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update campaign' })
  async updateCampaign(@Param('id') id: string, @Body() dto: Partial<CreateCampaignDto>) {
    const data: any = { ...dto };
    if (dto.startDate) data.startDate = new Date(dto.startDate);
    if (dto.endDate) data.endDate = new Date(dto.endDate);
    return this.campaignService.updateCampaign(id, data);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign' })
  async getCampaign(@Param('id') id: string) {
    return this.campaignService.getCampaign(id);
  }

  @Get()
  @ApiOperation({ summary: 'Get active campaigns' })
  async getActiveCampaigns(@Query('tenantId') tenantId: string) {
    return this.campaignService.getActiveCampaigns(tenantId);
  }

  @Post(':id/assign')
  @ApiOperation({ summary: 'Assign player to campaign' })
  async assignPlayer(
    @Param('id') campaignId: string,
    @Body() data: { playerId: string; playerData: any },
  ) {
    return this.campaignService.assignPlayerToCampaign(
      data.playerId,
      campaignId,
      data.playerData,
    );
  }

  @Post(':id/track-click')
  @ApiOperation({ summary: 'Track campaign click' })
  async trackClick(
    @Param('id') campaignId: string,
    @Body() data: { variantId?: string },
  ) {
    return this.campaignService.trackCampaignClick(campaignId, data.variantId);
  }

  @Post(':id/track-conversion')
  @ApiOperation({ summary: 'Track campaign conversion' })
  async trackConversion(
    @Param('id') campaignId: string,
    @Body() data: { variantId?: string; revenue?: number },
  ) {
    return this.campaignService.trackCampaignConversion(
      campaignId,
      data.variantId,
      data.revenue,
    );
  }

  @Get(':id/analytics')
  @ApiOperation({ summary: 'Get campaign analytics' })
  async getAnalytics(@Param('id') campaignId: string) {
    return this.campaignService.getCampaignAnalytics(campaignId);
  }

  @Post(':id/optimize')
  @ApiOperation({ summary: 'Optimize campaign' })
  async optimizeCampaign(@Param('id') campaignId: string) {
    return this.campaignService.optimizeCampaign(campaignId);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate campaign' })
  async activateCampaign(@Param('id') campaignId: string) {
    return this.campaignService.activateCampaign(campaignId);
  }

  @Post(':id/pause')
  @ApiOperation({ summary: 'Pause campaign' })
  async pauseCampaign(@Param('id') campaignId: string) {
    return this.campaignService.pauseCampaign(campaignId);
  }
}
