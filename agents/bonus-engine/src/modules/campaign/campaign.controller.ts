import { Controller, Get, Post, Put, Delete, Param, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { CampaignService } from './campaign.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { CampaignFiltersDto } from './dto/campaign-filters.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('campaigns')
@Controller('campaigns')
@ApiBearerAuth()
export class CampaignController {
  constructor(private campaignService: CampaignService) {}

  @Post()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create new campaign' })
  @ApiResponse({ status: 201, description: 'Campaign created' })
  async create(@Body() dto: CreateCampaignDto) {
    return this.campaignService.createCampaign(dto);
  }

  @Get()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all campaigns' })
  @ApiResponse({ status: 200, description: 'Campaigns retrieved' })
  async findAll(@Query() filters: CampaignFiltersDto) {
    return this.campaignService.findAll(filters);
  }

  @Get(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get campaign by ID' })
  @ApiResponse({ status: 200, description: 'Campaign found' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async findOne(@Param('id') id: string) {
    return this.campaignService.findOne(id);
  }

  @Put(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update campaign' })
  @ApiResponse({ status: 200, description: 'Campaign updated' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async update(@Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    return this.campaignService.updateCampaign(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete campaign' })
  @ApiResponse({ status: 204, description: 'Campaign deleted' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async delete(@Param('id') id: string) {
    return this.campaignService.deleteCampaign(id);
  }

  @Get(':id/stats')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get campaign statistics' })
  @ApiResponse({ status: 200, description: 'Stats retrieved' })
  async getStats(@Param('id') id: string) {
    const campaign = await this.campaignService.findOne(id);
    return {
      impressions: campaign.totalImpressions,
      clicks: campaign.totalClicks,
      conversions: campaign.totalConversions,
      conversionRate: campaign.conversionRate,
      roi: campaign.roi,
      spent: campaign.spent,
      budget: campaign.budget,
    };
  }
}
