import { Controller, Get, Post, Put, Delete, Query, Param, Body, Headers, Logger } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { PromotionService } from './promotion.service';
import { CreatePromotionDto, UpdatePromotionDto, PromotionQueryDto } from './dto/promotion.dto';

@ApiTags('promotions')
@Controller('promotions')
export class PromotionController {
  private readonly logger = new Logger(PromotionController.name);

  constructor(private readonly promotionService: PromotionService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new promotion' })
  async create(
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreatePromotionDto,
  ) {
    this.logger.log(`POST /promotions - Creating promotion for tenant ${tenantId}`);
    return this.promotionService.create(tenantId, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all promotions (admin)' })
  async findAll(
    @Headers('x-tenant-id') tenantId: string,
    @Query() query: PromotionQueryDto,
  ) {
    this.logger.log(`GET /promotions - Listing promotions for tenant ${tenantId}`);
    return this.promotionService.findAll(tenantId, query);
  }

  @Get('active')
  @ApiOperation({ summary: 'Get active promotions (player-facing)' })
  async findActive(
    @Headers('x-tenant-id') tenantId: string,
    @Query('promoType') promoType?: string,
  ) {
    this.logger.log(`GET /promotions/active - Finding active promotions for tenant ${tenantId}`);
    return this.promotionService.findActive(tenantId, promoType);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get promotion by ID' })
  async findById(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`GET /promotions/${id} - Finding promotion for tenant ${tenantId}`);
    return this.promotionService.findById(tenantId, id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a promotion' })
  async update(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
    @Body() dto: UpdatePromotionDto,
  ) {
    this.logger.log(`PUT /promotions/${id} - Updating promotion for tenant ${tenantId}`);
    return this.promotionService.update(tenantId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a promotion' })
  async remove(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    this.logger.log(`DELETE /promotions/${id} - Removing promotion for tenant ${tenantId}`);
    return this.promotionService.remove(tenantId, id);
  }
}
