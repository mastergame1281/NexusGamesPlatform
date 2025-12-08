import { Controller, Get, Post, Put, Delete, Param, Body, Query, HttpCode, HttpStatus, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { BonusService } from './bonus.service';
import { BonusTemplateService } from './bonus-template.service';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { UpdateBonusDto } from './dto/update-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { BonusFiltersDto } from './dto/bonus-filters.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('bonus')
@Controller()
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
export class BonusController {
  constructor(
    private bonusService: BonusService,
    private bonusTemplateService: BonusTemplateService,
  ) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

  // ============ TEMPLATE ROUTES (must be before :id routes) ============

  @Get('templates')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all bonus templates' })
  @ApiResponse({ status: 200, description: 'Templates retrieved' })
  async getAllTemplates(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.findAll(tenantId);
  }

  @Get('templates/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get bonus template by ID' })
  @ApiResponse({ status: 200, description: 'Template found' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async getTemplate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.findOne(tenantId, id);
  }

  // ============ PLAYER ROUTES (must be before :id routes) ============

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all bonuses for player' })
  @ApiResponse({ status: 200, description: 'Player bonuses retrieved' })
  async getPlayerBonuses(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.getPlayerBonuses(tenantId, playerId);
  }

  // ============ BONUS CRUD ROUTES ============

  @Post()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create new bonus' })
  @ApiResponse({ status: 201, description: 'Bonus created' })
  async create(@Req() req: AuthenticatedRequest, @Body() dto: CreateBonusDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.createBonus(tenantId, dto);
  }

  @Get()
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get all bonuses' })
  @ApiResponse({ status: 200, description: 'Bonuses retrieved' })
  async findAll(@Req() req: AuthenticatedRequest, @Query() filters: BonusFiltersDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.findAll(tenantId, filters);
  }

  @Post('claim')
  @ApiOperation({ summary: 'Claim bonus for player' })
  @ApiResponse({ status: 201, description: 'Bonus claimed' })
  @ApiResponse({ status: 400, description: 'Invalid claim request' })
  async claim(@Req() req: AuthenticatedRequest, @Body() dto: ClaimBonusDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.claimBonus(tenantId, dto);
  }

  @Get(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Get bonus by ID' })
  @ApiResponse({ status: 200, description: 'Bonus found' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.findOne(tenantId, id);
  }

  @Put(':id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update bonus' })
  @ApiResponse({ status: 200, description: 'Bonus updated' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async update(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateBonusDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.updateBonus(tenantId, id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete bonus' })
  @ApiResponse({ status: 204, description: 'Bonus deleted' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async delete(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.deleteBonus(tenantId, id);
  }
}
