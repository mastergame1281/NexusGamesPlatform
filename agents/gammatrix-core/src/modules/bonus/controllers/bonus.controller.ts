import { Controller, Get, Post, Put, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { BonusService } from '../services/bonus.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@ApiTags('Bonus')
@Controller('bonus')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class BonusController {
  constructor(
    private readonly bonusService: BonusService,
  ) {}

  // ============================================
  // Bonus Template Endpoints (proxied to bonus-engine)
  // ============================================

  @Post('templates')
  @ApiOperation({ summary: 'Create bonus template (via bonus-engine)' })
  @ApiResponse({ status: 201, description: 'Bonus created in bonus-engine' })
  async createTemplate(@Body() dto: any) {
    return this.bonusService.createBonusTemplate(dto);
  }

  @Put('templates/:id')
  @ApiOperation({ summary: 'Update bonus template (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'Bonus updated in bonus-engine' })
  async updateTemplate(@Param('id') id: string, @Body() dto: any) {
    return this.bonusService.updateBonusTemplate(id, dto);
  }

  @Get('templates/:id')
  @ApiOperation({ summary: 'Get bonus template (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'Bonus from bonus-engine' })
  async getTemplate(@Param('id') id: string) {
    return this.bonusService.getBonusTemplate(id);
  }

  @Get('templates')
  @ApiOperation({ summary: 'Get all bonuses (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'All bonuses from bonus-engine' })
  async getAllBonuses(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: string,
    @Query('type') type?: string,
  ) {
    if (status || type) {
      return this.bonusService.getAllBonuses({ status, type });
    }
    return this.bonusService.getActiveBonuses(tenantId);
  }

  // ============================================
  // Player Bonus Endpoints (proxied to bonus-engine)
  // ============================================

  @Post('award')
  @ApiOperation({ summary: 'Award/claim bonus to player (via bonus-engine)' })
  @ApiResponse({ status: 201, description: 'Bonus claimed via bonus-engine' })
  async awardBonus(@Body() dto: { playerId: string; bonusTemplateId: string; depositAmount?: number; campaignId?: string; metadata?: any }) {
    return this.bonusService.awardBonus(dto.playerId, dto.bonusTemplateId, {
      depositAmount: dto.depositAmount,
      campaignId: dto.campaignId,
      metadata: dto.metadata,
    });
  }

  @Post('claim')
  @ApiOperation({ summary: 'Claim bonus (via bonus-engine)' })
  @ApiResponse({ status: 201, description: 'Bonus claimed' })
  async claimBonus(
    @Body() body: { playerId: string; bonusId: string; bonusCode?: string; depositAmount?: number },
  ) {
    return this.bonusService.claimBonus({
      playerId: body.playerId,
      bonusId: body.bonusId,
      bonusCode: body.bonusCode,
      depositAmount: body.depositAmount,
    });
  }

  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get player bonuses (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'Player bonuses from bonus-engine' })
  async getPlayerBonuses(
    @Param('playerId') playerId: string,
    @Query('status') status?: string,
  ) {
    return this.bonusService.getPlayerBonuses(playerId, status as any);
  }

  @Get('player/:playerId/active')
  @ApiOperation({ summary: 'Get player active bonus (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'Player active bonus' })
  async getActiveBonus(@Param('playerId') playerId: string) {
    return this.bonusService.getPlayerActiveBonus(playerId);
  }

  @Post(':bonusId/forfeit')
  @ApiOperation({ summary: 'Forfeit bonus (via bonus-engine)' })
  @ApiResponse({ status: 200, description: 'Bonus forfeited' })
  async forfeitBonus(
    @Param('bonusId') bonusId: string,
    @Query('playerId') playerId: string,
  ) {
    return this.bonusService.forfeitBonus(playerId, bonusId);
  }

  // ============================================
  // Statistics
  // ============================================

  @Get('stats/:bonusTemplateId')
  @ApiOperation({ summary: 'Get bonus statistics' })
  async getBonusStats(@Param('bonusTemplateId') bonusTemplateId: string) {
    return this.bonusService.getBonusStats(bonusTemplateId);
  }

  // ============================================
  // Health Check
  // ============================================

  @Get('health/bonus-engine')
  @ApiOperation({ summary: 'Check bonus-engine health' })
  async checkBonusEngineHealth() {
    return this.bonusService.checkBonusEngineHealth();
  }
}
