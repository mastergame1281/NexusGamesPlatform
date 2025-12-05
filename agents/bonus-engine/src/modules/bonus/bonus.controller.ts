import { Controller, Get, Post, Put, Delete, Param, Body, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { BonusService } from './bonus.service';
import { BonusTemplateService } from './bonus-template.service';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { UpdateBonusDto } from './dto/update-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { BonusFiltersDto } from './dto/bonus-filters.dto';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('bonus')
@Controller()
@ApiBearerAuth()
export class BonusController {
  constructor(
    private bonusService: BonusService,
    private bonusTemplateService: BonusTemplateService,
  ) {}

  // ============ TEMPLATE ROUTES (must be before :id routes) ============

  @Get('templates')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all bonus templates' })
  @ApiResponse({ status: 200, description: 'Templates retrieved' })
  async getAllTemplates() {
    return this.bonusTemplateService.findAll();
  }

  @Get('templates/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get bonus template by ID' })
  @ApiResponse({ status: 200, description: 'Template found' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async getTemplate(@Param('id') id: string) {
    return this.bonusTemplateService.findOne(id);
  }

  // ============ PLAYER ROUTES (must be before :id routes) ============

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all bonuses for player' })
  @ApiResponse({ status: 200, description: 'Player bonuses retrieved' })
  async getPlayerBonuses(@Param('playerId') playerId: string) {
    return this.bonusService.getPlayerBonuses(playerId);
  }

  // ============ BONUS CRUD ROUTES ============

  @Post()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create new bonus' })
  @ApiResponse({ status: 201, description: 'Bonus created' })
  async create(@Body() dto: CreateBonusDto) {
    return this.bonusService.createBonus(dto);
  }

  @Get()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all bonuses' })
  @ApiResponse({ status: 200, description: 'Bonuses retrieved' })
  async findAll(@Query() filters: BonusFiltersDto) {
    return this.bonusService.findAll(filters);
  }

  @Post('claim')
  @ApiOperation({ summary: 'Claim bonus for player' })
  @ApiResponse({ status: 201, description: 'Bonus claimed' })
  @ApiResponse({ status: 400, description: 'Invalid claim request' })
  async claim(@Body() dto: ClaimBonusDto) {
    return this.bonusService.claimBonus(dto);
  }

  @Get(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get bonus by ID' })
  @ApiResponse({ status: 200, description: 'Bonus found' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async findOne(@Param('id') id: string) {
    return this.bonusService.findOne(id);
  }

  @Put(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update bonus' })
  @ApiResponse({ status: 200, description: 'Bonus updated' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async update(@Param('id') id: string, @Body() dto: UpdateBonusDto) {
    return this.bonusService.updateBonus(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete bonus' })
  @ApiResponse({ status: 204, description: 'Bonus deleted' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async delete(@Param('id') id: string) {
    return this.bonusService.deleteBonus(id);
  }
}
