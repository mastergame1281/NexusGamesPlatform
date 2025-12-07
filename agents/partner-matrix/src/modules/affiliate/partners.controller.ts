import { Controller, Get, Post, Body, Patch, Param, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AffiliateService } from './affiliate.service';
import { CreateAffiliateDto } from './dto/create-affiliate.dto';
import { UpdateAffiliateDto } from './dto/update-affiliate.dto';
import { DashboardService } from '../reporting/dashboard.service';

/**
 * Partners controller - alias for affiliates
 * Provides /partners endpoint for frontend compatibility
 */
@ApiTags('partners')
@Controller('partners')
export class PartnersController {
  constructor(
    private readonly affiliateService: AffiliateService,
    private readonly dashboardService: DashboardService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get all partners (affiliates)' })
  findAll(
    @Query('status') status?: string,
    @Query('type') type?: string,
    @Query('parentId') parentId?: string,
  ) {
    return this.affiliateService.findAll({ status, type, parentId });
  }

  @Get('dashboard/:id')
  @ApiOperation({ summary: 'Get partner dashboard' })
  getDashboard(@Param('id') id: string) {
    return this.dashboardService.getAffiliateDashboard(id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get partner by ID' })
  findOne(@Param('id') id: string) {
    return this.affiliateService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create new partner' })
  create(@Body() createDto: CreateAffiliateDto) {
    return this.affiliateService.create(createDto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update partner' })
  update(@Param('id') id: string, @Body() updateDto: UpdateAffiliateDto) {
    return this.affiliateService.update(id, updateDto);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Activate partner' })
  activate(@Param('id') id: string) {
    return this.affiliateService.activate(id);
  }

  @Post(':id/suspend')
  @ApiOperation({ summary: 'Suspend partner' })
  suspend(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.affiliateService.suspend(id, reason);
  }
}
