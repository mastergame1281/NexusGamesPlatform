import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { BonusService } from '../services/bonus.service';
import { WageringService } from '../services/wagering.service';
import { CreateBonusTemplateDto } from '../dto/create-bonus-template.dto';
import { AwardBonusDto } from '../dto/award-bonus.dto';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Bonus')
@Controller('bonus')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BonusController {
  constructor(
    private readonly bonusService: BonusService,
    private readonly wageringService: WageringService,
  ) {}

  @Post('templates')
  @ApiOperation({ summary: 'Create bonus template' })
  async createTemplate(@Body() dto: CreateBonusTemplateDto) {
    const data: any = { ...dto };
    if (dto.validFrom) data.validFrom = new Date(dto.validFrom);
    if (dto.validUntil) data.validUntil = new Date(dto.validUntil);
    return this.bonusService.createBonusTemplate(data);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update bonus template' })
  async updateTemplate(@Param('id') id: string, @Body() dto: Partial<CreateBonusTemplateDto>) {
    const data: any = { ...dto };
    if (dto.validFrom) data.validFrom = new Date(dto.validFrom);
    if (dto.validUntil) data.validUntil = new Date(dto.validUntil);
    return this.bonusService.updateBonusTemplate(id, data);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get bonus template' })
  async getTemplate(@Param('id') id: string) {
    return this.bonusService.getBonusTemplate(id);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Get active bonuses' })
  async getActiveBonuses(@Query('tenantId') tenantId: string) {
    return this.bonusService.getActiveBonuses(tenantId);
  }

  @Post('award')
  @ApiOperation({ summary: 'Award bonus to player' })
  async awardBonus(@Body() dto: AwardBonusDto) {
    return this.bonusService.awardBonus(dto.playerId, dto.bonusTemplateId, {
      depositAmount: dto.depositAmount,
      campaignId: dto.campaignId,
      metadata: dto.metadata,
    });
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player bonuses' })
  async getPlayerBonuses(
    @Param('playerId') playerId: string,
    @Query('status') status?: string,
  ) {
    return this.bonusService.getPlayerBonuses(playerId, status as any);
  }

  @Get('player/:playerId/active')
  @ApiOperation({ summary: 'Get player active bonus' })
  async getActiveBonus(@Param('playerId') playerId: string) {
    return this.bonusService.getPlayerActiveBonus(playerId);
  }

  @Post(':bonusId/forfeit')
  @ApiOperation({ summary: 'Forfeit bonus' })
  async forfeitBonus(
    @Param('bonusId') bonusId: string,
    @Query('playerId') playerId: string,
  ) {
    return this.bonusService.forfeitBonus(playerId, bonusId);
  }

  @Get('stats/:bonusTemplateId')
  @ApiOperation({ summary: 'Get bonus statistics' })
  async getBonusStats(@Param('bonusTemplateId') bonusTemplateId: string) {
    return this.bonusService.getBonusStats(bonusTemplateId);
  }

  @Get('wagering/:playerBonusId/history')
  @ApiOperation({ summary: 'Get wagering history' })
  async getWageringHistory(
    @Param('playerBonusId') playerBonusId: string,
    @Query('limit') limit?: number,
  ) {
    return this.wageringService.getWageringHistory(playerBonusId, limit);
  }

  @Get('wagering/:playerBonusId/stats')
  @ApiOperation({ summary: 'Get wagering stats' })
  async getWageringStats(@Param('playerBonusId') playerBonusId: string) {
    return this.wageringService.getWageringStats(playerBonusId);
  }
}
