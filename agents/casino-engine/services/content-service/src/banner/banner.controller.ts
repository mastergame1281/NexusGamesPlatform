import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { BannerService } from './banner.service';
import { CreateBannerDto, UpdateBannerDto, BannerQueryDto } from './dto/banner.dto';

@ApiTags('banners')
@Controller('banners')
export class BannerController {
  private readonly logger = new Logger(BannerController.name);

  constructor(private readonly bannerService: BannerService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new banner' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateBannerDto,
  ) {
    this.logger.log(`POST /banners - Creating banner for tenant ${tenantId}`);
    return this.bannerService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all banners (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: BannerQueryDto,
  ) {
    this.logger.log(`GET /banners - Listing banners for tenant ${tenantId}`);
    return this.bannerService.findAll(tenantId, query);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get active banners (player-facing)' })
  async findActive(
    @Headers('x-tenant-id') tenantId: string,
    @Query('position') position?: string,
  ) {
    this.logger.log(`GET /banners/active - Finding active banners for tenant ${tenantId}`);
    return this.bannerService.findActive(tenantId, position);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get banner by ID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /banners/${id} - Finding banner for tenant ${tenantId}`);
    return this.bannerService.findById(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a banner' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateBannerDto,
  ) {
    this.logger.log(`PUT /banners/${id} - Updating banner for tenant ${tenantId}`);
    return this.bannerService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a banner' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /banners/${id} - Removing banner for tenant ${tenantId}`);
    return this.bannerService.remove(tenantId, id);
  }
}
