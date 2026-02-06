import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam } from '@nestjs/swagger';
import { CampaignService } from './campaign.service';
import { CreateCampaignDto, UpdateCampaignDto, CampaignQueryDto } from './dto/campaign.dto';

@ApiTags('campaigns')
@Controller('campaigns')
export class CampaignController {
  private readonly logger = new Logger(CampaignController.name);

  constructor(private readonly campaignService: CampaignService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new free rounds campaign' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateCampaignDto,
  ) {
    this.logger.log(`POST /campaigns - Creating campaign for tenant ${tenantId}`);
    return this.campaignService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all campaigns (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: CampaignQueryDto,
  ) {
    this.logger.log(`GET /campaigns - Listing campaigns for tenant ${tenantId}`);
    return this.campaignService.findAll(tenantId, query);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get currently active campaigns available for allocation' })
  async findActive(@Headers('x-tenant-id') tenantId: string) {
    this.logger.log(`GET /campaigns/active - Finding active campaigns for tenant ${tenantId}`);
    return this.campaignService.findActive(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get campaign by ID with allocations' })
  @ApiParam({ name: 'id', description: 'Campaign UUID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /campaigns/${id} for tenant ${tenantId}`);
    return this.campaignService.findById(tenantId, id);
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get campaign statistics' })
  @ApiParam({ name: 'id', description: 'Campaign UUID' })
  async getStats(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /campaigns/${id}/stats for tenant ${tenantId}`);
    return this.campaignService.getStats(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a campaign' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    this.logger.log(`PUT /campaigns/${id} - Updating campaign for tenant ${tenantId}`);
    return this.campaignService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a campaign (only if no allocations)' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /campaigns/${id} for tenant ${tenantId}`);
    return this.campaignService.remove(tenantId, id);
  }
}
