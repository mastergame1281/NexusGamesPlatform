import {
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Req,
  Logger,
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
import { ActivityStatementService } from './services/activity-statement.service';
import { PlayerAccessGuard } from '../../common/guards/player-access.guard';
import { TenantScope } from '../../common/decorators/tenant-scope.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import {
  ActivityStatementDto,
  GetActivityStatementQueryDto,
} from './dto/activity-statement.dto';

@ApiTags('responsible-gaming')
@Controller('players/:playerId')
@ApiBearerAuth()
export class ResponsibleGamingController {
  private readonly logger = new Logger(ResponsibleGamingController.name);

  constructor(private activityStatementService: ActivityStatementService) {}

  @Get('activity-statement')
  @UseGuards(PlayerAccessGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get player activity statement',
    description:
      'Generate a detailed activity statement for a player showing deposits, withdrawals, gaming activity, bonuses, and session time for a specified date range. GLI-19 §2.8 compliant.',
  })
  @ApiParam({ name: 'playerId', description: 'Player ID' })
  @ApiQuery({
    name: 'from',
    description: 'Start date (ISO 8601 format, e.g., 2024-01-01)',
    example: '2024-01-01',
  })
  @ApiQuery({
    name: 'to',
    description: 'End date (ISO 8601 format, e.g., 2024-01-31)',
    example: '2024-01-31',
  })
  @ApiResponse({
    status: 200,
    description: 'Activity statement generated successfully',
    type: ActivityStatementDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid date range (exceeds 12 months or invalid format)',
  })
  @ApiResponse({
    status: 403,
    description: 'Cannot access other player data',
  })
  @ApiResponse({
    status: 404,
    description: 'Player not found',
  })
  async getActivityStatement(
    @Param('playerId') playerId: string,
    @Query() query: GetActivityStatementQueryDto,
    @TenantScope() tenantId: string | null,
    @CurrentUser() user: any,
    @Req() req: Request,
  ): Promise<ActivityStatementDto> {
    this.logger.log(
      `Generating activity statement for player ${playerId} from ${query.from} to ${query.to}`,
    );

    // Extract IP address and user agent for audit logging
    const ipAddress = (req.headers['x-forwarded-for'] as string) || req.ip;
    const userAgent = req.headers['user-agent'];

    // Use player's tenantId if tenantId is null (player accessing their own data)
    const effectiveTenantId = tenantId || user.tenantId;

    return this.activityStatementService.generateActivityStatement(
      playerId,
      effectiveTenantId,
      {
        from: query.from,
        to: query.to,
      },
      ipAddress,
      userAgent,
    );
  }
}
