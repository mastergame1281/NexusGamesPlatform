import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { RgService } from './rg.service';
import { LimitsService } from './limits/limits.service';
import { GamstopService } from './gamstop/gamstop.service';
import { Roles } from '../common/decorators/roles.decorator';
import { RolesGuard } from '../common/guards/roles.guard';
import { TenantId } from '../common/decorators/tenant.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/guards/jwt-auth.guard';
import { LimitType } from './entities/player-limit.entity';
import {
  SetLimitDto,
  CheckDepositDto,
  CoolingOffDto,
  SelfExclusionDto,
  AcknowledgeExclusionDto,
  GamstopCheckDto,
  RgAlertFiltersDto,
} from './dto/rg.dto';

@ApiTags('Responsible Gaming')
@ApiBearerAuth()
@Controller('responsible-gaming')
@UseGuards(RolesGuard)
export class RgController {
  constructor(
    private readonly rgService: RgService,
    private readonly limitsService: LimitsService,
    private readonly gamstopService: GamstopService,
  ) {}

  // ==================== Player Status ====================

  @Get('status/:playerId')
  @ApiOperation({ summary: 'Get complete RG status for a player' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Player RG status' })
  @Roles('admin', 'compliance', 'service')
  async getPlayerStatus(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.rgService.getPlayerStatus(tenantId, playerId);
  }

  @Get('can-play/:playerId')
  @ApiOperation({ summary: 'Check if player can play' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Play permission status' })
  @Roles('admin', 'compliance', 'service')
  async canPlay(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.rgService.canPlay(tenantId, playerId);
  }

  // ==================== Limits ====================

  @Get('limits/:playerId')
  @ApiOperation({ summary: 'Get player limits' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Player limits' })
  async getPlayerLimits(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.limitsService.getPlayerLimits(tenantId, playerId);
  }

  @Post('limits')
  @ApiOperation({ summary: 'Set a player limit' })
  @ApiResponse({ status: HttpStatus.CREATED, description: 'Limit set' })
  async setLimit(
    @TenantId() tenantId: string,
    @Body() dto: SetLimitDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.limitsService.setLimit(tenantId, {
      ...dto,
      setBy: user.sub,
    });
  }

  @Put('limits/:playerId/:limitType')
  @ApiOperation({ summary: 'Update a player limit' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Limit updated' })
  async updateLimit(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
    @Param('limitType') limitType: LimitType,
    @Body() body: { value: number; currency?: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.limitsService.setLimit(tenantId, {
      playerId,
      limitType,
      value: body.value,
      currency: body.currency,
      setBy: user.sub,
    });
  }

  @Delete('limits/:playerId/:limitType')
  @ApiOperation({ summary: 'Remove a player limit' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Limit removed' })
  @Roles('admin', 'compliance')
  async removeLimit(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
    @Param('limitType') limitType: LimitType,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.limitsService.removeLimit(tenantId, playerId, limitType, user.sub);
    return { success: true };
  }

  @Post('limits/check-deposit')
  @ApiOperation({ summary: 'Check if deposit is within limits' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Deposit check result' })
  @Roles('admin', 'compliance', 'service')
  async checkDeposit(
    @TenantId() tenantId: string,
    @Body() dto: CheckDepositDto,
  ) {
    return this.limitsService.checkDepositAllowed(
      tenantId,
      dto.playerId,
      dto.amount,
      dto.currency || 'EUR',
    );
  }

  @Post('limits/record-deposit')
  @ApiOperation({ summary: 'Record deposit usage against limits' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Deposit recorded' })
  @Roles('admin', 'compliance', 'service')
  async recordDeposit(
    @TenantId() tenantId: string,
    @Body() dto: CheckDepositDto,
  ) {
    await this.limitsService.recordDepositUsage(tenantId, dto.playerId, dto.amount);
    return { success: true };
  }

  // ==================== Cooling Off ====================

  @Post('cooling-off')
  @ApiOperation({ summary: 'Activate cooling-off period' })
  @ApiResponse({ status: HttpStatus.CREATED, description: 'Cooling-off activated' })
  async activateCoolingOff(
    @TenantId() tenantId: string,
    @Body() dto: CoolingOffDto,
  ) {
    return this.rgService.activateCoolingOff(
      tenantId,
      dto.playerId,
      dto.durationHours,
      dto.reason,
    );
  }

  // ==================== Self-Exclusion ====================

  @Post('self-exclusion')
  @ApiOperation({ summary: 'Activate self-exclusion' })
  @ApiResponse({ status: HttpStatus.CREATED, description: 'Self-exclusion activated' })
  async activateSelfExclusion(
    @TenantId() tenantId: string,
    @Body() dto: SelfExclusionDto,
  ) {
    return this.rgService.activateSelfExclusion(
      tenantId,
      dto.playerId,
      dto.durationDays,
      {
        reason: dto.reason,
        excludedProducts: dto.excludedProducts,
        jurisdiction: dto.jurisdiction,
      },
    );
  }

  @Post('self-exclusion/acknowledge')
  @ApiOperation({ summary: 'Acknowledge self-exclusion' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Exclusion acknowledged' })
  async acknowledgeExclusion(@Body() dto: AcknowledgeExclusionDto) {
    return this.rgService.acknowledgeExclusion(
      dto.exclusionId,
      dto.playerId,
      dto.ipAddress,
      dto.userAgent,
    );
  }

  @Get('exclusions/:playerId')
  @ApiOperation({ summary: 'Get exclusion history for player' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Exclusion history' })
  @Roles('admin', 'compliance')
  async getExclusionHistory(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.rgService.getExclusionHistory(tenantId, playerId);
  }

  @Get('exclusions/:playerId/active')
  @ApiOperation({ summary: 'Get active exclusions for player' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Active exclusions' })
  @Roles('admin', 'compliance', 'service')
  async getActiveExclusions(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    return this.rgService.getActiveExclusions(tenantId, playerId);
  }

  // ==================== Gamstop ====================

  @Post('gamstop/check')
  @ApiOperation({ summary: 'Check player against Gamstop' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Gamstop check result' })
  @Roles('admin', 'compliance', 'service')
  async checkGamstop(
    @TenantId() tenantId: string,
    @Body() dto: GamstopCheckDto,
  ) {
    return this.gamstopService.checkExclusion(tenantId, dto.playerId, {
      firstName: dto.firstName,
      lastName: dto.lastName,
      dateOfBirth: new Date(dto.dateOfBirth),
      postcode: dto.postcode,
      email: dto.email,
      buildingNumber: dto.buildingNumber,
      mobileNumber: dto.mobileNumber,
    });
  }

  @Get('gamstop/blocked/:playerId')
  @ApiOperation({ summary: 'Check if player is blocked by Gamstop' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Gamstop block status' })
  @Roles('admin', 'compliance', 'service')
  async isGamstopBlocked(
    @TenantId() tenantId: string,
    @Param('playerId') playerId: string,
  ) {
    const isBlocked = await this.gamstopService.isBlocked(tenantId, playerId);
    const exclusion = await this.gamstopService.getActiveExclusion(tenantId, playerId);

    return {
      playerId,
      isBlocked,
      exclusion,
    };
  }

  @Get('gamstop/required/:jurisdiction')
  @ApiOperation({ summary: 'Check if Gamstop is required for jurisdiction' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Gamstop requirement' })
  async isGamstopRequired(@Param('jurisdiction') jurisdiction: string) {
    return {
      jurisdiction,
      required: this.gamstopService.isRequired(jurisdiction),
    };
  }
}
