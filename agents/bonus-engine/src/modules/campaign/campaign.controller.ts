import { Controller, Get, Post, Put, Patch, Delete, Param, Body, Query, HttpCode, HttpStatus, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { IsArray, IsString, IsUUID } from 'class-validator';
import { CampaignService } from './campaign.service';
import { CreateCampaignDto } from './dto/create-campaign.dto';
import { UpdateCampaignDto } from './dto/update-campaign.dto';
import { CampaignFiltersDto } from './dto/campaign-filters.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

class BulkUpdateCampaignStatusDto {
  @IsArray()
  @IsUUID('4', { each: true })
  campaignIds: string[];

  @IsString()
  status: string;
}

@ApiTags('campaigns')
@Controller('campaigns')
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class CampaignController {
  constructor(private campaignService: CampaignService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

  @Post()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create new campaign' })
  @ApiResponse({ status: 201, description: 'Campaign created' })
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateCampaignDto) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.createCampaign(tenantId, dto);
  }

  @Get()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all campaigns' })
  @ApiResponse({ status: 200, description: 'Campaigns retrieved' })
  async findAll(@Req() req: AuthenticatedRequest, @Query() filters: CampaignFiltersDto) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.findAll(tenantId, filters);
  }

  @Get(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get campaign by ID' })
  @ApiResponse({ status: 200, description: 'Campaign found' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update campaign' })
  @ApiResponse({ status: 200, description: 'Campaign updated' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async update(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateCampaignDto) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.updateCampaign(tenantId, id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete campaign' })
  @ApiResponse({ status: 204, description: 'Campaign deleted' })
  @ApiResponse({ status: 404, description: 'Campaign not found' })
  async delete(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.deleteCampaign(tenantId, id);
  }

  @Get(':id/stats')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get campaign statistics' })
  @ApiResponse({ status: 200, description: 'Stats retrieved' })
  async getStats(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    const campaign = await this.campaignService.findOne(tenantId, id);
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

  @Patch('bulk-status')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Bulk update campaign status' })
  @ApiResponse({ status: 200, description: 'Campaigns status updated' })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async bulkUpdateStatus(
    @Req() req: AuthenticatedRequest,
    @Body() dto: BulkUpdateCampaignStatusDto,
  ) {
    const tenantId = this.getTenantId(req);
    return this.campaignService.bulkUpdateStatus(tenantId, dto.campaignIds, dto.status);
  }
}
