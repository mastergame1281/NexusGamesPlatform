import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Logger,
  Put,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { SelfExclusionService } from '../services/self-exclusion.service';
import { TenantScope } from '../../../common/decorators/tenant-scope.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentPlayer } from '../../../common/decorators/current-player.decorator';
import {
  CreateSelfExclusionDto,
  SelfExclusionResponseDto,
  CheckExclusionStatusDto,
  RequestExclusionReversalDto,
  ExclusionReversalResponseDto,
  ProcessReversalDto,
  SelfExclusionHistoryDto,
} from '../dto/self-exclusion.dto';

/**
 * Self-Exclusion Controller
 * Player and admin endpoints for self-exclusion management
 *
 * GLI-19 §2.6 Self-Exclusion Service
 */
@ApiTags('self-exclusion')
@Controller('self-exclusion')
@ApiBearerAuth()
export class SelfExclusionController {
  private readonly logger = new Logger(SelfExclusionController.name);

  constructor(private readonly selfExclusionService: SelfExclusionService) {}

  /**
   * PLAYER ENDPOINTS
   */

  @Post('exclude')
  @HttpCode(HttpStatus.CREATED)
  @Roles('PLAYER')
  @ApiOperation({
    summary: 'Self-exclude player',
    description:
      'Player initiates self-exclusion. GLI-19 §2.6 compliant - immediate blocking of all gambling activities.',
  })
  @ApiResponse({
    status: 201,
    description: 'Self-exclusion created successfully',
    type: SelfExclusionResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request or validation error',
  })
  @ApiResponse({
    status: 409,
    description: 'Player already has an active self-exclusion',
  })
  async excludePlayer(
    @Body() dto: CreateSelfExclusionDto,
    @CurrentPlayer() playerId: string,
    @TenantScope() tenantId: string,
    @Req() req: Request,
  ): Promise<SelfExclusionResponseDto> {
    this.logger.log(
      `Player ${playerId} requesting self-exclusion (duration: ${dto.duration})`,
    );

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const userAgent = req.headers['user-agent'];

    const exclusion = await this.selfExclusionService.excludePlayer(
      playerId,
      tenantId,
      dto.duration,
      dto.reason,
      dto.notes,
      dto.scope,
      ipAddress,
      userAgent,
    );

    return this.mapExclusionToDto(exclusion);
  }

  @Get('status')
  @HttpCode(HttpStatus.OK)
  @Roles('PLAYER')
  @ApiOperation({
    summary: 'Check exclusion status',
    description: 'Check if player is currently self-excluded or GAMSTOP excluded.',
  })
  @ApiResponse({
    status: 200,
    description: 'Exclusion status retrieved',
    type: CheckExclusionStatusDto,
  })
  async checkStatus(
    @CurrentPlayer() playerId: string,
    @TenantScope() tenantId: string,
  ): Promise<CheckExclusionStatusDto> {
    this.logger.log(`Checking exclusion status for player ${playerId}`);

    const { isExcluded, exclusion } =
      await this.selfExclusionService.isExcluded(playerId, tenantId);

    const response: CheckExclusionStatusDto = {
      isExcluded,
    };

    if (exclusion) {
      response.activeExclusion = this.mapExclusionToDto(exclusion);

      // Calculate days remaining
      if (exclusion.expiresAt) {
        const now = new Date();
        const diffTime = exclusion.expiresAt.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        response.daysRemaining = diffDays > 0 ? diffDays : 0;
      }
    }

    return response;
  }

  @Get('history')
  @HttpCode(HttpStatus.OK)
  @Roles('PLAYER')
  @ApiOperation({
    summary: 'Get self-exclusion history',
    description: 'Retrieve all self-exclusions for the current player.',
  })
  @ApiResponse({
    status: 200,
    description: 'Exclusion history retrieved',
    type: SelfExclusionHistoryDto,
  })
  async getHistory(
    @CurrentPlayer() playerId: string,
    @TenantScope() tenantId: string,
  ): Promise<SelfExclusionHistoryDto> {
    this.logger.log(`Fetching exclusion history for player ${playerId}`);

    const exclusions = await this.selfExclusionService.getExclusionHistory(
      playerId,
      tenantId,
    );

    const activeExclusion = await this.selfExclusionService.getActiveExclusion(
      playerId,
      tenantId,
    );

    return {
      exclusions: exclusions.map((e) => this.mapExclusionToDto(e)),
      total: exclusions.length,
      activeExclusion: activeExclusion
        ? this.mapExclusionToDto(activeExclusion)
        : undefined,
    };
  }

  @Post('reversal/request')
  @HttpCode(HttpStatus.CREATED)
  @Roles('PLAYER')
  @ApiOperation({
    summary: 'Request exclusion reversal',
    description:
      'Player requests to end self-exclusion. Requires cooling-off period and KYC re-verification. GLI-19 §2.6 compliant.',
  })
  @ApiResponse({
    status: 201,
    description: 'Reversal request created successfully',
    type: ExclusionReversalResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request or permanent exclusion cannot be reversed',
  })
  @ApiResponse({
    status: 404,
    description: 'Exclusion not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Reversal request already exists',
  })
  async requestReversal(
    @Body() dto: RequestExclusionReversalDto,
    @CurrentPlayer() playerId: string,
    @TenantScope() tenantId: string,
    @Req() req: Request,
  ): Promise<ExclusionReversalResponseDto> {
    this.logger.log(
      `Player ${playerId} requesting reversal for exclusion ${dto.exclusionId}`,
    );

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const userAgent = req.headers['user-agent'];

    const reversalRequest = await this.selfExclusionService.requestReversal(
      playerId,
      tenantId,
      dto.exclusionId,
      dto.reason,
      ipAddress,
      userAgent,
    );

    return this.mapReversalToDto(reversalRequest);
  }

  /**
   * ADMIN ENDPOINTS
   */

  @Get('admin/players/:playerId/exclusions')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'COMPLIANCE_OFFICER')
  @ApiOperation({
    summary: 'Get player exclusion history (Admin)',
    description: 'Admin endpoint to retrieve all exclusions for a specific player.',
  })
  @ApiParam({
    name: 'playerId',
    description: 'Player ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Exclusion history retrieved',
    type: SelfExclusionHistoryDto,
  })
  async getPlayerHistory(
    @Param('playerId') playerId: string,
    @TenantScope() tenantId: string,
  ): Promise<SelfExclusionHistoryDto> {
    this.logger.log(`Admin fetching exclusion history for player ${playerId}`);

    const exclusions = await this.selfExclusionService.getExclusionHistory(
      playerId,
      tenantId,
    );

    const activeExclusion = await this.selfExclusionService.getActiveExclusion(
      playerId,
      tenantId,
    );

    return {
      exclusions: exclusions.map((e) => this.mapExclusionToDto(e)),
      total: exclusions.length,
      activeExclusion: activeExclusion
        ? this.mapExclusionToDto(activeExclusion)
        : undefined,
    };
  }

  @Get('admin/players/:playerId/status')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'COMPLIANCE_OFFICER', 'SERVICE')
  @ApiOperation({
    summary: 'Check player exclusion status (Admin)',
    description: 'Admin endpoint to check if a player is excluded.',
  })
  @ApiParam({
    name: 'playerId',
    description: 'Player ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Exclusion status retrieved',
    type: CheckExclusionStatusDto,
  })
  async checkPlayerStatus(
    @Param('playerId') playerId: string,
    @TenantScope() tenantId: string,
  ): Promise<CheckExclusionStatusDto> {
    this.logger.log(`Admin checking exclusion status for player ${playerId}`);

    const { isExcluded, exclusion } =
      await this.selfExclusionService.isExcluded(playerId, tenantId);

    const response: CheckExclusionStatusDto = {
      isExcluded,
    };

    if (exclusion) {
      response.activeExclusion = this.mapExclusionToDto(exclusion);

      if (exclusion.expiresAt) {
        const now = new Date();
        const diffTime = exclusion.expiresAt.getTime() - now.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        response.daysRemaining = diffDays > 0 ? diffDays : 0;
      }
    }

    return response;
  }

  @Put('admin/reversal/:requestId/process')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'COMPLIANCE_OFFICER')
  @ApiOperation({
    summary: 'Process reversal request (Admin)',
    description:
      'Admin approves or rejects a reversal request. Must verify cooling-off period and KYC re-verification.',
  })
  @ApiParam({
    name: 'requestId',
    description: 'Reversal request ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Reversal request processed',
    type: ExclusionReversalResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request or cooling-off period not completed',
  })
  @ApiResponse({
    status: 404,
    description: 'Reversal request not found',
  })
  async processReversal(
    @Param('requestId') requestId: string,
    @Body() dto: ProcessReversalDto,
    @TenantScope() tenantId: string,
    @Req() req: Request,
  ): Promise<ExclusionReversalResponseDto> {
    this.logger.log(
      `Admin processing reversal request ${requestId} (approve: ${dto.approve})`,
    );

    const adminId = (req as any).user?.id || 'ADMIN';
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const userAgent = req.headers['user-agent'];

    const reversalRequest = await this.selfExclusionService.processReversal(
      requestId,
      tenantId,
      dto.approve,
      adminId,
      dto.notes,
      ipAddress,
      userAgent,
    );

    return this.mapReversalToDto(reversalRequest);
  }

  @Get('admin/reversal/:requestId')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'COMPLIANCE_OFFICER')
  @ApiOperation({
    summary: 'Get reversal request details (Admin)',
    description: 'Admin endpoint to retrieve reversal request details.',
  })
  @ApiParam({
    name: 'requestId',
    description: 'Reversal request ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Reversal request retrieved',
    type: ExclusionReversalResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Reversal request not found',
  })
  async getReversalRequest(
    @Param('requestId') requestId: string,
    @TenantScope() tenantId: string,
  ): Promise<ExclusionReversalResponseDto> {
    this.logger.log(`Fetching reversal request ${requestId}`);

    const reversalRequest =
      await this.selfExclusionService.getReversalRequest(requestId, tenantId);

    return this.mapReversalToDto(reversalRequest);
  }

  /**
   * Map entity to DTO
   */
  private mapExclusionToDto(exclusion: any): SelfExclusionResponseDto {
    return {
      id: exclusion.id,
      playerId: exclusion.playerId,
      tenantId: exclusion.tenantId,
      duration: exclusion.duration,
      status: exclusion.status,
      scope: exclusion.scope,
      startedAt: exclusion.startedAt,
      expiresAt: exclusion.expiresAt,
      reason: exclusion.reason,
      createdAt: exclusion.createdAt,
      updatedAt: exclusion.updatedAt,
    };
  }

  /**
   * Map reversal request entity to DTO
   */
  private mapReversalToDto(request: any): ExclusionReversalResponseDto {
    return {
      id: request.id,
      exclusionId: request.exclusionId,
      playerId: request.playerId,
      status: request.status,
      reason: request.reason,
      coolingOffEndsAt: request.coolingOffEndsAt,
      kycReverified: request.kycReverified,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    };
  }
}
