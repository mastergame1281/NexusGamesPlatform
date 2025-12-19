import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { PlayerAccessGuard } from '../../../common/guards/player-access.guard';
import { RealityCheckService } from '../services/reality-check.service';
import {
  StartSessionDto,
  EndSessionDto,
  SetIntervalDto,
  AcknowledgeCheckDto,
  RealityCheckDataDto,
  RealityCheckResponseDto,
  PlayerSessionResponseDto,
  ShouldShowCheckResponseDto,
} from '../dto/reality-check.dto';

/**
 * Reality Check Controller
 * Player-facing endpoints for GLI-19 §2.7 Reality Check
 */
@ApiTags('Responsible Gaming - Reality Checks')
@Controller('responsible-gaming/reality-check')
@UseGuards(JwtAuthGuard, PlayerAccessGuard)
@ApiBearerAuth()
export class RealityCheckController {
  constructor(private readonly realityCheckService: RealityCheckService) {}

  @Post('session/start')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Start a new gaming session',
    description: 'Creates a new gaming session for reality check tracking',
  })
  @ApiResponse({
    status: 201,
    description: 'Session started successfully',
    type: PlayerSessionResponseDto,
  })
  async startSession(
    @Req() req: any,
    @Body() dto: StartSessionDto,
  ): Promise<PlayerSessionResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const session = await this.realityCheckService.startSession(
      playerId,
      tenantId,
      dto.ipAddress || req.ip,
      dto.userAgent || req.headers['user-agent'],
      dto.metadata,
    );

    return {
      id: session.id,
      sessionId: session.sessionId,
      playerId: session.playerId,
      startTime: session.startTime,
      endTime: session.endTime,
      isActive: session.isActive,
      totalWagered: Number(session.totalWagered).toFixed(2),
      totalWon: Number(session.totalWon).toFixed(2),
      netResult: Number(session.netResult).toFixed(2),
      wagerCount: session.wagerCount,
      realityChecksShown: session.realityChecksShown,
      lastRealityCheck: session.lastRealityCheck,
    };
  }

  @Post('session/end')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'End current gaming session',
    description: 'Ends the active gaming session',
  })
  @ApiResponse({
    status: 200,
    description: 'Session ended successfully',
    type: PlayerSessionResponseDto,
  })
  async endSession(
    @Req() req: any,
    @Body() dto: EndSessionDto,
  ): Promise<PlayerSessionResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const session = await this.realityCheckService.endSession(
      dto.sessionId,
      playerId,
      tenantId,
    );

    return {
      id: session.id,
      sessionId: session.sessionId,
      playerId: session.playerId,
      startTime: session.startTime,
      endTime: session.endTime,
      isActive: session.isActive,
      totalWagered: Number(session.totalWagered).toFixed(2),
      totalWon: Number(session.totalWon).toFixed(2),
      netResult: Number(session.netResult).toFixed(2),
      wagerCount: session.wagerCount,
      realityChecksShown: session.realityChecksShown,
      lastRealityCheck: session.lastRealityCheck,
    };
  }

  @Get('data')
  @ApiOperation({
    summary: 'Get current session reality check data',
    description:
      'Returns session stats including duration, wagers, wins/losses',
  })
  @ApiResponse({
    status: 200,
    description: 'Reality check data retrieved successfully',
    type: RealityCheckDataDto,
  })
  @ApiResponse({
    status: 404,
    description: 'No active session found',
  })
  async getRealityCheckData(@Req() req: any): Promise<RealityCheckDataDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    return this.realityCheckService.getRealityCheckData(playerId, tenantId);
  }

  @Post('interval')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Set reality check interval',
    description:
      'Player sets their preferred reality check interval (15, 30, or 60 minutes)',
  })
  @ApiResponse({
    status: 200,
    description: 'Interval set successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid interval (minimum 15 minutes)',
  })
  async setInterval(
    @Req() req: any,
    @Body() dto: SetIntervalDto,
  ): Promise<{ success: boolean; intervalMinutes: number }> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    await this.realityCheckService.setInterval(
      playerId,
      tenantId,
      dto.intervalMinutes,
    );

    return {
      success: true,
      intervalMinutes: dto.intervalMinutes,
    };
  }

  @Get('interval')
  @ApiOperation({
    summary: 'Get player reality check interval',
    description: 'Returns the player current reality check interval preference',
  })
  @ApiResponse({
    status: 200,
    description: 'Interval retrieved successfully',
  })
  async getInterval(
    @Req() req: any,
  ): Promise<{ intervalMinutes: number }> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const intervalMinutes = await this.realityCheckService.getPlayerInterval(
      playerId,
      tenantId,
    );

    return { intervalMinutes };
  }

  @Get('should-show')
  @ApiOperation({
    summary: 'Check if reality check should be shown',
    description:
      'Returns whether a reality check notification should be displayed based on interval',
  })
  @ApiResponse({
    status: 200,
    description: 'Check result returned',
    type: ShouldShowCheckResponseDto,
  })
  async shouldShowCheck(@Req() req: any): Promise<ShouldShowCheckResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const shouldShow = await this.realityCheckService.shouldShowCheck(playerId);
    const session = await this.realityCheckService.getActiveSession(
      playerId,
      tenantId,
    );
    const intervalMinutes = await this.realityCheckService.getPlayerInterval(
      playerId,
      tenantId,
    );

    let minutesSinceLastCheck: number | null = null;
    let reason: string | undefined;

    if (session) {
      if (session.lastRealityCheck) {
        minutesSinceLastCheck = Math.floor(
          (Date.now() - session.lastRealityCheck.getTime()) / 60000,
        );
      } else {
        minutesSinceLastCheck = Math.floor(
          (Date.now() - session.startTime.getTime()) / 60000,
        );
      }
    } else {
      reason = 'No active session';
    }

    if (!shouldShow && session && minutesSinceLastCheck !== null) {
      reason = `Only ${minutesSinceLastCheck} minutes elapsed (interval: ${intervalMinutes} minutes)`;
    }

    return {
      shouldShow,
      sessionId: session?.sessionId || null,
      minutesSinceLastCheck,
      intervalMinutes,
      reason,
    };
  }

  @Post('acknowledge')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Acknowledge reality check',
    description: 'Player acknowledges the reality check notification',
  })
  @ApiResponse({
    status: 200,
    description: 'Reality check acknowledged',
    type: RealityCheckResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Reality check not found',
  })
  async acknowledgeCheck(
    @Req() req: any,
    @Body() dto: AcknowledgeCheckDto,
  ): Promise<RealityCheckResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const check = await this.realityCheckService.acknowledgeCheck(
      playerId,
      tenantId,
      dto.checkId,
      dto.continueSession !== false, // default to true
    );

    return {
      id: check.id,
      checkId: check.checkId,
      sessionId: check.sessionId,
      status: check.status,
      intervalMinutes: check.intervalMinutes,
      sessionDurationMinutes: check.sessionDurationMinutes,
      displayedData: check.displayedData,
      acknowledgedAt: check.acknowledgedAt,
      createdAt: check.createdAt,
    };
  }

  @Post('create')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create reality check notification',
    description:
      'Creates a new reality check notification (typically called automatically when shouldShowCheck is true)',
  })
  @ApiResponse({
    status: 201,
    description: 'Reality check created',
    type: RealityCheckResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'No active session found',
  })
  async createRealityCheck(@Req() req: any): Promise<RealityCheckResponseDto> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const check = await this.realityCheckService.createRealityCheck(
      playerId,
      tenantId,
      req.ip,
      req.headers['user-agent'],
    );

    return {
      id: check.id,
      checkId: check.checkId,
      sessionId: check.sessionId,
      status: check.status,
      intervalMinutes: check.intervalMinutes,
      sessionDurationMinutes: check.sessionDurationMinutes,
      displayedData: check.displayedData,
      acknowledgedAt: check.acknowledgedAt,
      createdAt: check.createdAt,
    };
  }

  @Get('history/checks')
  @ApiOperation({
    summary: 'Get reality check history',
    description: 'Returns the player reality check notification history',
  })
  @ApiResponse({
    status: 200,
    description: 'Reality check history retrieved',
    type: [RealityCheckResponseDto],
  })
  async getCheckHistory(@Req() req: any): Promise<RealityCheckResponseDto[]> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const checks = await this.realityCheckService.getPlayerCheckHistory(
      playerId,
      tenantId,
    );

    return checks.map((check) => ({
      id: check.id,
      checkId: check.checkId,
      sessionId: check.sessionId,
      status: check.status,
      intervalMinutes: check.intervalMinutes,
      sessionDurationMinutes: check.sessionDurationMinutes,
      displayedData: check.displayedData,
      acknowledgedAt: check.acknowledgedAt,
      createdAt: check.createdAt,
    }));
  }

  @Get('history/sessions')
  @ApiOperation({
    summary: 'Get session history',
    description: 'Returns the player gaming session history',
  })
  @ApiResponse({
    status: 200,
    description: 'Session history retrieved',
    type: [PlayerSessionResponseDto],
  })
  async getSessionHistory(
    @Req() req: any,
  ): Promise<PlayerSessionResponseDto[]> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const sessions = await this.realityCheckService.getPlayerSessionHistory(
      playerId,
      tenantId,
    );

    return sessions.map((session) => ({
      id: session.id,
      sessionId: session.sessionId,
      playerId: session.playerId,
      startTime: session.startTime,
      endTime: session.endTime,
      isActive: session.isActive,
      totalWagered: Number(session.totalWagered).toFixed(2),
      totalWon: Number(session.totalWon).toFixed(2),
      netResult: Number(session.netResult).toFixed(2),
      wagerCount: session.wagerCount,
      realityChecksShown: session.realityChecksShown,
      lastRealityCheck: session.lastRealityCheck,
    }));
  }

  @Get('session/current')
  @ApiOperation({
    summary: 'Get current active session',
    description: 'Returns the player current active session if any',
  })
  @ApiResponse({
    status: 200,
    description: 'Active session retrieved',
    type: PlayerSessionResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'No active session found',
  })
  async getCurrentSession(@Req() req: any): Promise<PlayerSessionResponseDto | null> {
    const playerId = req.user.playerId;
    const tenantId = req.user.tenantId;

    const session = await this.realityCheckService.getActiveSession(
      playerId,
      tenantId,
    );

    if (!session) {
      return null;
    }

    return {
      id: session.id,
      sessionId: session.sessionId,
      playerId: session.playerId,
      startTime: session.startTime,
      endTime: session.endTime,
      isActive: session.isActive,
      totalWagered: Number(session.totalWagered).toFixed(2),
      totalWon: Number(session.totalWon).toFixed(2),
      netResult: Number(session.netResult).toFixed(2),
      wagerCount: session.wagerCount,
      realityChecksShown: session.realityChecksShown,
      lastRealityCheck: session.lastRealityCheck,
    };
  }
}
