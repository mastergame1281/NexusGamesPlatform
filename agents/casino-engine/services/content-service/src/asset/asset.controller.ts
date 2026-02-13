import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AssetService } from './asset.service';
import { CreateAssetDto, UpdateAssetDto, AssetQueryDto } from './dto/asset.dto';

@ApiTags('assets')
@Controller('assets')
export class AssetController {
  private readonly logger = new Logger(AssetController.name);

  constructor(private readonly assetService: AssetService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new asset record' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateAssetDto,
  ) {
    this.logger.log(`POST /assets - Creating asset for tenant ${tenantId}`);
    return this.assetService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all assets' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: AssetQueryDto,
  ) {
    this.logger.log(`GET /assets - Listing assets for tenant ${tenantId}`);
    return this.assetService.findAll(tenantId, query);
  }

  @Get('category/:category')
  @ApiOperation({ summary: 'Get assets by category' })
  async findByCategory(
    @Headers('x-tenant-id') tenantId: string,
    @Param('category') category: string,
  ) {
    this.logger.log(`GET /assets/category/${category} - Finding assets for tenant ${tenantId}`);
    return this.assetService.findByCategory(tenantId, category);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get asset by ID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /assets/${id} - Finding asset for tenant ${tenantId}`);
    return this.assetService.findById(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an asset record' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAssetDto,
  ) {
    this.logger.log(`PUT /assets/${id} - Updating asset for tenant ${tenantId}`);
    return this.assetService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an asset record' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /assets/${id} - Removing asset for tenant ${tenantId}`);
    return this.assetService.remove(tenantId, id);
  }
}
