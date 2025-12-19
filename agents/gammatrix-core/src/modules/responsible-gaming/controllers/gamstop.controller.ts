import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Logger,
  ParseIntPipe,
  DefaultValuePipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { Request } from 'express';
import { GamstopService } from '../services/gamstop.service';
import { TenantScope } from '../../../common/decorators/tenant-scope.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import {
  GamstopCheckRequestDto,
  GamstopCheckResponseDto,
  GamstopCheckHistoryResponseDto,
  GamstopHealthCheckResponseDto,
} from '../dto/gamstop.dto';

/**
 * GAMSTOP Controller
 * Admin endpoints for GAMSTOP registry checks
 *
 * GLI-19 §2.6 National Self-Exclusion Registry Integration
 */
@ApiTags('gamstop')
@Controller('gamstop')
@ApiBearerAuth()
export class GamstopController {
  private readonly logger = new Logger(GamstopController.name);

  constructor(private readonly gamstopService: GamstopService) {}

  @Post('check')
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'COMPLIANCE_OFFICER', 'SERVICE')
  @ApiOperation({
    summary: 'Perform GAMSTOP check on a player',
    description:
      'Check if a player is excluded from GAMSTOP registry. Admin-only endpoint for manual compliance checks.',
  })
  @ApiResponse({
    status: 200,
    description: 'GAMSTOP check completed',
    type: GamstopCheckResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request data',
  })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions',
  })
  @ApiResponse({
    status: 404,
    description: 'Player not found',
  })
  async checkPlayer(
    @Body() dto: GamstopCheckRequestDto,
    @TenantScope() tenantId: string,
    @Req() req: Request,
  ): Promise<GamstopCheckResponseDto> {
    this.logger.log(
      `Admin requested GAMSTOP check for player ${dto.playerId} (reason: ${dto.reason})`,
    );

    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const userAgent = req.headers['user-agent'];

    const result = await this.gamstopService.checkPlayer(
      dto.playerId,
      tenantId,
      dto.reason,
      ipAddress,
      userAgent,
    );

    return result;
  }

  @Get('players/:playerId/history')
  @Roles('ADMIN', 'COMPLIANCE_OFFICER')
  @ApiOperation({
    summary: 'Get GAMSTOP check history for a player',
    description:
      'Retrieve all GAMSTOP checks performed for a specific player.',
  })
  @ApiParam({
    name: 'playerId',
    description: 'Player ID',
  })
  @ApiQuery({
    name: 'limit',
    description: 'Number of records to return',
    required: false,
    type: Number,
    example: 10,
  })
  @ApiResponse({
    status: 200,
    description: 'GAMSTOP check history retrieved',
    type: [GamstopCheckHistoryResponseDto],
  })
  @ApiResponse({
    status: 403,
    description: 'Insufficient permissions',
  })
  async getPlayerHistory(
    @Param('playerId') playerId: string,
    @Query('limit', new DefaultValuePipe(10), ParseIntPipe) limit: number,
    @TenantScope() tenantId: string,
  ): Promise<GamstopCheckHistoryResponseDto[]> {
    this.logger.log(
      `Fetching GAMSTOP check history for player ${playerId} (limit: ${limit})`,
    );

    const checks = await this.gamstopService.getPlayerCheckHistory(
      playerId,
      tenantId,
      limit,
    );

    return checks.map((check) => ({
      id: check.id,
      checkId: check.checkId,
      playerId: check.playerId,
      reason: check.reason,
      status: check.status,
      isExcluded: check.isExcluded,
      exclusionEndDate: check.exclusionEndDate,
      createdAt: check.createdAt,
    }));
  }

  @Get('players/:playerId/latest')
  @Roles('ADMIN', 'COMPLIANCE_OFFICER', 'SERVICE')
  @ApiOperation({
    summary: 'Get latest GAMSTOP check for a player',
    description: 'Retrieve the most recent GAMSTOP check for a player.',
  })
  @ApiParam({
    name: 'playerId',
    description: 'Player ID',
  })
  @ApiResponse({
    status: 200,
    description: 'Latest GAMSTOP check retrieved',
    type: GamstopCheckHistoryResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'No checks found for player',
  })
  async getLatestCheck(
    @Param('playerId') playerId: string,
    @TenantScope() tenantId: string,
  ): Promise<GamstopCheckHistoryResponseDto | null> {
    this.logger.log(`Fetching latest GAMSTOP check for player ${playerId}`);

    const check = await this.gamstopService.getLatestCheck(playerId, tenantId);

    if (!check) {
      return null;
    }

    return {
      id: check.id,
      checkId: check.checkId,
      playerId: check.playerId,
      reason: check.reason,
      status: check.status,
      isExcluded: check.isExcluded,
      exclusionEndDate: check.exclusionEndDate,
      createdAt: check.createdAt,
    };
  }

  @Get('health')
  @Roles('ADMIN', 'SERVICE')
  @ApiOperation({
    summary: 'Check GAMSTOP API health',
    description: 'Verify that GAMSTOP API is accessible and functioning.',
  })
  @ApiResponse({
    status: 200,
    description: 'Health check completed',
    type: GamstopHealthCheckResponseDto,
  })
  async healthCheck(): Promise<GamstopHealthCheckResponseDto> {
    this.logger.log('Performing GAMSTOP health check');

    const healthy = await this.gamstopService.healthCheck();

    return {
      healthy,
      provider: 'GAMSTOP',
      checkedAt: new Date(),
    };
  }
}
