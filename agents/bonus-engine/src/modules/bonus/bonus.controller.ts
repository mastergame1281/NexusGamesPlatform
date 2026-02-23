import { Controller, Get, Post, Put, Delete, Param, Body, Query, HttpCode, HttpStatus, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { BonusService } from './bonus.service';
import { BonusTemplateService } from './bonus-template.service';
import { CreateBonusDto } from './dto/create-bonus.dto';
import { UpdateBonusDto } from './dto/update-bonus.dto';
import { ClaimBonusDto } from './dto/claim-bonus.dto';
import { BonusFiltersDto } from './dto/bonus-filters.dto';
import { CreateDepositWageringDto, DepositWageringResponseDto } from './dto/deposit-wagering.dto';
import { ConsumeBonusDto, ConsumeBonusResponseDto, ReverseConsumptionDto, ReverseConsumptionResponseDto } from './dto/consume-bonus.dto';
import { WithdrawalEligibilityResponseDto } from './dto/withdrawal-eligibility.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CreateBonusTemplateDto, UpdateBonusTemplateDto } from './dto/create-bonus-template.dto';
import { AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';

@ApiTags('bonus')
@Controller('bonus')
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

  @Post('templates')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Create bonus template' })
  @ApiResponse({ status: 201, description: 'Template created' })
  async createTemplate(@Req() req: AuthenticatedRequest, @Body() dto: CreateBonusTemplateDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.createTemplate(tenantId, dto);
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

  @Put('templates/:id')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Update bonus template' })
  @ApiResponse({ status: 200, description: 'Template updated' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async updateTemplate(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: UpdateBonusTemplateDto) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.updateTemplate(tenantId, id, dto);
  }

  @Delete('templates/:id')
  @Roles('admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete bonus template' })
  @ApiResponse({ status: 204, description: 'Template deleted' })
  @ApiResponse({ status: 404, description: 'Template not found' })
  async deleteTemplate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    await this.bonusTemplateService.deleteTemplate(tenantId, id);
  }

  @Post('templates/:id/activate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Activate bonus template' })
  @ApiResponse({ status: 200, description: 'Template activated' })
  async activateTemplate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.updateTemplate(tenantId, id, { isActive: true });
  }

  @Post('templates/:id/deactivate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Deactivate bonus template' })
  @ApiResponse({ status: 200, description: 'Template deactivated' })
  async deactivateTemplate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusTemplateService.updateTemplate(tenantId, id, { isActive: false });
  }

  // ============ PLAYER ROUTES (must be before :id routes) ============

  @Get('available')
  @ApiOperation({ summary: 'Get available bonuses for authenticated player' })
  @ApiResponse({ status: 200, description: 'Available bonuses retrieved' })
  async getAvailableBonuses(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    const playerId = req.user?.sub;

    if (!playerId) {
      throw new BadRequestException('Player ID not found in token');
    }

    const bonuses = await this.bonusService.getAvailableBonuses(tenantId, playerId);

    return {
      success: true,
      data: {
        bonuses: bonuses.map(bonus => ({
          id: bonus.id,
          name: bonus.name,
          type: bonus.type,
          amount: bonus.amount,
          percentage: bonus.percentage,
          maxBonus: bonus.maxBonus,
          currency: 'BDT', // Default currency from tenant context
          wagering: bonus.wageringMultiplier,
          validityDays: bonus.validityDays,
          minDeposit: bonus.minDeposit,
          freeSpinsCount: bonus.freeSpinsCount,
          expiresAt: bonus.endDate,
          status: 'available',
          description: bonus.description,
          termsAndConditions: bonus.termsAndConditions,
          bonusCode: bonus.requiresCode ? null : bonus.bonusCode, // Hide code if it's required
          requiresCode: bonus.requiresCode,
        })),
      },
    };
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get all bonuses for player' })
  @ApiResponse({ status: 200, description: 'Player bonuses retrieved' })
  async getPlayerBonuses(@Req() req: AuthenticatedRequest, @Param('playerId') playerId: string) {
    const tenantId = this.getTenantId(req);
    const bonuses = await this.bonusService.getPlayerBonuses(tenantId, playerId);

    return {
      success: true,
      data: {
        bonuses: bonuses.map(pb => ({
          id: pb.id,
          bonusId: pb.bonusId,
          name: pb.bonus?.name,
          type: pb.bonus?.type,
          bonusAmount: pb.bonusAmount,
          bonusBalance: pb.bonusBalance,
          wageringRequired: pb.wageringRequired,
          wageringCompleted: pb.wageringCompleted,
          freeSpinsRemaining: pb.freeSpinsRemaining,
          currency: 'BDT', // Default currency from tenant context
          status: pb.status,
          activatedAt: pb.activatedAt,
          expiresAt: pb.expiresAt,
          completedAt: pb.completedAt,
        })),
      },
    };
  }

  @Get('active-balance/:playerId')
  @ApiOperation({ summary: 'Get active bonus balance for player' })
  @ApiResponse({ status: 200, description: 'Returns active bonus balance or null if none' })
  async getActiveBonusBalance(
    @Req() req: AuthenticatedRequest,
    @Param('playerId') playerId: string,
  ): Promise<{ bonusBalance: number; playerBonusId?: string } | null> {
    const tenantId = this.getTenantId(req);
    return this.bonusService.getActiveBonusBalance(tenantId, playerId);
  }

  @Get('withdrawal-eligibility/:playerId')
  @ApiOperation({ summary: 'Check if player can withdraw funds' })
  @ApiResponse({ status: 200, type: WithdrawalEligibilityResponseDto })
  async checkWithdrawalEligibility(
    @Req() req: AuthenticatedRequest,
    @Param('playerId') playerId: string,
  ): Promise<WithdrawalEligibilityResponseDto> {
    const tenantId = this.getTenantId(req);
    return this.bonusService.checkWithdrawalEligibility(tenantId, playerId);
  }

  // ============ DEPOSIT WAGERING ROUTES ============

  @Post('deposit-wagering')
  @Roles('INTERNAL', 'admin')
  @ApiOperation({ summary: 'Track deposit for 1x wagering requirement (AML)' })
  @ApiResponse({ status: 201, type: DepositWageringResponseDto })
  async createDepositWagering(@Body() dto: CreateDepositWageringDto): Promise<DepositWageringResponseDto> {
    return this.bonusService.createDepositWagering(dto);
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

    // Extract playerId from JWT if not provided in request body
    const playerId = dto.playerId || req.user?.sub;
    if (!playerId) {
      throw new BadRequestException('Player ID is required');
    }

    // playerTenantId is the player's tenant - required for proper tenant isolation
    // Default to JWT tenant if not provided (player claiming their own bonus)
    const playerTenantId = dto.playerTenantId || tenantId;

    return this.bonusService.claimBonus(tenantId, { ...dto, playerId, playerTenantId });
  }

  @Post('consume')
  @Roles('INTERNAL', 'admin')
  @ApiOperation({ summary: 'Consume bonus balance for a bet' })
  @ApiResponse({ status: 200, type: ConsumeBonusResponseDto })
  async consumeBonus(@Body() dto: ConsumeBonusDto): Promise<ConsumeBonusResponseDto> {
    return this.bonusService.consumeBonus(dto);
  }

  @Post('reverse-consumption')
  @Roles('INTERNAL', 'admin')
  @ApiOperation({ summary: 'Reverse a bonus consumption when bet placement fails' })
  @ApiResponse({ status: 200, type: ReverseConsumptionResponseDto })
  async reverseConsumption(@Body() dto: ReverseConsumptionDto): Promise<ReverseConsumptionResponseDto> {
    return this.bonusService.reverseConsumption(dto);
  }

  @Post(':id/activate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Activate bonus' })
  @ApiResponse({ status: 200, description: 'Bonus activated' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async activateBonus(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.activateBonus(tenantId, id);
  }

  @Post(':id/deactivate')
  @Roles('admin', 'operator')
  @ApiOperation({ summary: 'Deactivate bonus' })
  @ApiResponse({ status: 200, description: 'Bonus deactivated' })
  @ApiResponse({ status: 404, description: 'Bonus not found' })
  async deactivateBonus(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.bonusService.deactivateBonus(tenantId, id);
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
