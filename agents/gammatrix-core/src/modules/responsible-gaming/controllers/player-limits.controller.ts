import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { PlayerLimitsService } from '../services/player-limits.service';
import {
  SetLimitDto,
  CheckLimitDto,
  CheckLimitResponseDto,
  PlayerLimitResponseDto,
  LimitChangeRequestResponseDto,
  GetPlayerLimitsResponseDto,
  CancelLimitRequestDto,
  ProcessLimitIncreaseDto,
  AdminSetLimitDto,
} from '../dto/player-limits.dto';
import { JwtAuthCentralizedGuard } from '../../../common/guards/jwt-auth-centralized.guard';
import { RolesCentralizedGuard } from '../../../common/guards/roles-centralized.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { PlayerAccessGuard } from '../../../common/guards/player-access.guard';
import { Public } from '../../../common/decorators/public.decorator';

/**
 * GLI-19 §2.5 Player Limits Controller
 *
 * Endpoints for managing responsible gaming limits:
 * - Player endpoints: Set/view/cancel own limits
 * - Admin endpoints: Override limits, process requests
 * - System endpoints: Check limits (for money-matrix integration)
 */
@ApiTags('Responsible Gaming - Player Limits')
@Controller('responsible-gaming/limits')
@ApiBearerAuth()
export class PlayerLimitsController {
  constructor(private readonly playerLimitsService: PlayerLimitsService) {}

  /**
   * Player: Get all their limits and current usage
   */
  @Get('my-limits')
  @UseGuards(JwtAuthCentralizedGuard, PlayerAccessGuard)
  @ApiOperation({
    summary: 'Get player limits and current usage',
    description: 'Returns all active limits, pending requests, and current usage statistics',
  })
  @ApiResponse({
    status: 200,
    description: 'Player limits retrieved',
    type: GetPlayerLimitsResponseDto,
  })
  async getMyLimits(@Req() req: any): Promise<GetPlayerLimitsResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    return this.playerLimitsService.getLimits(playerId, tenantId);
  }

  /**
   * Player: Set or update a limit
   */
  @Post('my-limits')
  @UseGuards(JwtAuthCentralizedGuard, PlayerAccessGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Set or update a player limit',
    description:
      'Set a new limit or update an existing one. Decreases are immediate, increases require cooling off period.',
  })
  @ApiResponse({
    status: 201,
    description: 'Limit set successfully',
    type: PlayerLimitResponseDto,
  })
  @ApiResponse({
    status: 202,
    description: 'Limit increase request created (cooling off period required)',
    type: LimitChangeRequestResponseDto,
  })
  async setMyLimit(
    @Req() req: any,
    @Body() dto: SetLimitDto,
  ): Promise<PlayerLimitResponseDto | LimitChangeRequestResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;
    const ipAddress = req.ip;
    const userAgent = req.headers['user-agent'];

    return this.playerLimitsService.setLimit(playerId, tenantId, dto, {
      ipAddress,
      userAgent,
    });
  }

  /**
   * Player: Cancel a pending limit increase request
   */
  @Put('my-limits/cancel')
  @UseGuards(JwtAuthCentralizedGuard, PlayerAccessGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Cancel a pending limit increase request',
    description: 'Cancel a limit increase request during cooling off period',
  })
  @ApiResponse({
    status: 204,
    description: 'Request cancelled successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Request not found or not pending',
  })
  async cancelMyLimitRequest(@Req() req: any, @Body() dto: CancelLimitRequestDto): Promise<void> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    return this.playerLimitsService.cancelLimitRequest(
      dto.requestId,
      playerId,
      tenantId,
      dto.reason,
    );
  }

  /**
   * System: Check if a transaction is within limits
   * This endpoint is used by money-matrix before processing deposits/wagers
   */
  @Post('check')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Check if transaction is within limits',
    description:
      'CRITICAL: Must be called by money-matrix before processing any deposit/wager/loss. Returns whether transaction is allowed.',
  })
  @ApiResponse({
    status: 200,
    description: 'Limit check result',
    type: CheckLimitResponseDto,
  })
  async checkLimit(@Body() dto: CheckLimitDto): Promise<CheckLimitResponseDto> {
    return this.playerLimitsService.checkLimit(dto);
  }

  /**
   * Admin: Get player limits
   */
  @Get('admin/player/:playerId')
  @UseGuards(JwtAuthCentralizedGuard, RolesCentralizedGuard)
  @Roles('ADMIN', 'SUPPORT')
  @ApiOperation({
    summary: 'Admin: Get player limits',
    description: 'Get all limits and usage for a specific player',
  })
  @ApiResponse({
    status: 200,
    description: 'Player limits retrieved',
    type: GetPlayerLimitsResponseDto,
  })
  async getPlayerLimits(
    @Param('playerId') playerId: string,
    @Req() req: any,
  ): Promise<GetPlayerLimitsResponseDto> {
    const tenantId = req.user.tenantId;
    return this.playerLimitsService.getLimits(playerId, tenantId);
  }

  /**
   * Admin: Set or override player limit
   */
  @Post('admin/player')
  @UseGuards(JwtAuthCentralizedGuard, RolesCentralizedGuard)
  @Roles('ADMIN')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Admin: Set or override player limit',
    description:
      'Admin can set limits without cooling off period or override existing limits. Use skipCoolingOff to apply immediately.',
  })
  @ApiResponse({
    status: 201,
    description: 'Limit set successfully',
    type: PlayerLimitResponseDto,
  })
  async adminSetPlayerLimit(
    @Req() req: any,
    @Body() dto: AdminSetLimitDto,
  ): Promise<PlayerLimitResponseDto> {
    const adminId = req.user.userId;
    const ipAddress = req.ip;
    const userAgent = req.headers['user-agent'];

    return this.playerLimitsService.adminSetLimit(dto, adminId, {
      ipAddress,
      userAgent,
    });
  }

  /**
   * Admin/System: Process a limit increase after cooling off period
   * This can be called by a scheduled job or manually by an admin
   */
  @Post('admin/process-increase')
  @UseGuards(JwtAuthCentralizedGuard, RolesCentralizedGuard)
  @Roles('ADMIN', 'SYSTEM')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Process a limit increase after cooling off',
    description:
      'Apply a pending limit increase after cooling off period has elapsed. Can be called by admin or scheduled job.',
  })
  @ApiResponse({
    status: 200,
    description: 'Limit increase processed',
    type: PlayerLimitResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Cooling off period not elapsed or request not pending',
  })
  async processLimitIncrease(
    @Body() dto: ProcessLimitIncreaseDto,
  ): Promise<PlayerLimitResponseDto> {
    return this.playerLimitsService.processLimitIncrease(dto.requestId);
  }
}
