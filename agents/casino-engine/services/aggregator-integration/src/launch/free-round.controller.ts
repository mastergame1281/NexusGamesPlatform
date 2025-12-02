import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Logger,
  HttpException,
  HttpStatus,
  UseGuards,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { FreeRoundManagementService } from './free-round-management.service';
import {
  ListFreeRoundsDto,
  CreateFreeRoundDto,
  CancelFreeRoundDto,
  BulkCreateFreeRoundDto,
  PaginatedFreeRoundsResponseDto,
  CreateFreeRoundResponseDto,
  CancelFreeRoundResponseDto,
  BulkCreateFreeRoundResponseDto,
  FreeRoundResponseDto,
} from './dto/free-round.dto';

// Simple request interface until auth is fully integrated
interface AuthenticatedRequest {
  admin?: {
    id: string;
    email: string;
    tenantId: string;
  };
  user?: {
    sub: string;
    tenantId: string;
  };
}

/**
 * Free Round Management Controller
 *
 * Provides admin endpoints for managing free round allocations.
 * Routes are prefixed with /v1/api/launch/freeround as expected by the frontend.
 */
@ApiTags('Free Rounds')
@Controller('v1/api/launch/freeround')
// @UseGuards(JwtAuthGuard) // Enable when auth is integrated
// @ApiBearerAuth()
export class FreeRoundController {
  private readonly logger = new Logger(FreeRoundController.name);

  constructor(private readonly freeRoundService: FreeRoundManagementService) {}

  /**
   * List all free rounds with pagination and filters
   */
  @Get()
  @ApiOperation({ summary: 'List all free rounds' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of free rounds',
    type: PaginatedFreeRoundsResponseDto,
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: ['PENDING', 'ACTIVE', 'USED', 'EXPIRED', 'CANCELLED'] })
  @ApiQuery({ name: 'playerId', required: false, type: String })
  @ApiQuery({ name: 'gameId', required: false, type: String })
  @ApiQuery({ name: 'providerCode', required: false, type: String })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['createdAt', 'validUntil', 'rounds'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  async listFreeRounds(
    @Query() query: ListFreeRoundsDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<PaginatedFreeRoundsResponseDto> {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      return await this.freeRoundService.findAll(query, tenantId);
    } catch (error) {
      this.logger.error(`Failed to list free rounds: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'LIST_FREE_ROUNDS_FAILED',
            message: error.message,
          },
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get free rounds for a specific player
   */
  @Get('player/:playerId')
  @ApiOperation({ summary: 'Get free rounds for a player' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of player free rounds',
    type: PaginatedFreeRoundsResponseDto,
  })
  async getPlayerFreeRounds(
    @Param('playerId') playerId: string,
    @Query() query: ListFreeRoundsDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<PaginatedFreeRoundsResponseDto> {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      return await this.freeRoundService.findByPlayerId(playerId, query, tenantId);
    } catch (error) {
      this.logger.error(`Failed to get player free rounds: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'GET_PLAYER_FREE_ROUNDS_FAILED',
            message: error.message,
          },
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get a single free round by ID
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get free round by ID' })
  @ApiParam({ name: 'id', description: 'Free round UUID' })
  @ApiResponse({
    status: 200,
    description: 'Free round details',
    type: FreeRoundResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Free round not found' })
  async getFreeRound(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<{ success: boolean; data: FreeRoundResponseDto }> {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      const freeRound = await this.freeRoundService.findById(id, tenantId);
      return { success: true, data: freeRound };
    } catch (error) {
      this.logger.error(`Failed to get free round: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: error.name === 'NotFoundException' ? 'NOT_FOUND' : 'GET_FREE_ROUND_FAILED',
            message: error.message,
          },
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Create a new free round allocation
   */
  @Post()
  @ApiOperation({ summary: 'Create free round allocation' })
  @ApiResponse({
    status: 201,
    description: 'Free round created successfully',
    type: CreateFreeRoundResponseDto,
  })
  @ApiResponse({ status: 400, description: 'Invalid request' })
  async createFreeRound(
    @Body() dto: CreateFreeRoundDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<CreateFreeRoundResponseDto> {
    try {
      const adminId = req.admin?.id || req.user?.sub || 'system';
      const tenantId = dto.tenantId || req.admin?.tenantId || req.user?.tenantId || 'default';

      this.logger.log(`Creating free round for player ${dto.playerId} by admin ${adminId}`);

      const freeRound = await this.freeRoundService.create(dto, adminId, tenantId);

      return {
        success: true,
        data: freeRound,
        message: 'Free round allocation created successfully',
      };
    } catch (error) {
      this.logger.error(`Failed to create free round: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: error.name === 'BadRequestException' ? 'VALIDATION_ERROR' : 'CREATE_FREE_ROUND_FAILED',
            message: error.message,
          },
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Bulk create free rounds for multiple players
   */
  @Post('bulk')
  @ApiOperation({ summary: 'Bulk create free rounds for multiple players' })
  @ApiResponse({
    status: 201,
    description: 'Bulk creation results',
    type: BulkCreateFreeRoundResponseDto,
  })
  async bulkCreateFreeRounds(
    @Body() dto: BulkCreateFreeRoundDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<BulkCreateFreeRoundResponseDto> {
    try {
      const adminId = req.admin?.id || req.user?.sub || 'system';
      const tenantId = req.admin?.tenantId || req.user?.tenantId || 'default';

      this.logger.log(`Bulk creating free rounds for ${dto.playerIds.length} players`);

      const result = await this.freeRoundService.bulkCreate(dto, adminId, tenantId);

      return {
        success: true,
        data: result,
        message: `Created ${result.created} free rounds, ${result.failed} failed`,
      };
    } catch (error) {
      this.logger.error(`Failed to bulk create free rounds: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'BULK_CREATE_FAILED',
            message: error.message,
          },
        },
        error.status || HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Cancel an active or pending free round
   */
  @Post('cancel')
  @ApiOperation({ summary: 'Cancel free round' })
  @ApiResponse({
    status: 200,
    description: 'Free round cancelled successfully',
    type: CancelFreeRoundResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Free round not found' })
  @ApiResponse({ status: 409, description: 'Cannot cancel - invalid status' })
  async cancelFreeRound(
    @Body() dto: CancelFreeRoundDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<CancelFreeRoundResponseDto> {
    try {
      const adminId = req.admin?.id || req.user?.sub || 'system';
      const tenantId = req.admin?.tenantId || req.user?.tenantId;

      this.logger.log(`Cancelling free round ${dto.freeRoundId} by admin ${adminId}`);

      const result = await this.freeRoundService.cancel(dto, adminId, tenantId);

      return {
        success: true,
        data: {
          id: result.id,
          status: result.status,
          cancelledAt: result.cancelledAt.toISOString(),
        },
        message: 'Free round cancelled successfully',
      };
    } catch (error) {
      this.logger.error(`Failed to cancel free round: ${error.message}`);

      let statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
      let errorCode = 'CANCEL_FREE_ROUND_FAILED';

      if (error.name === 'NotFoundException') {
        statusCode = HttpStatus.NOT_FOUND;
        errorCode = 'NOT_FOUND';
      } else if (error.name === 'ConflictException') {
        statusCode = HttpStatus.CONFLICT;
        errorCode = 'INVALID_STATUS';
      }

      throw new HttpException(
        {
          success: false,
          error: {
            code: errorCode,
            message: error.message,
          },
        },
        statusCode,
      );
    }
  }

  /**
   * Get free round statistics
   */
  @Get('stats/summary')
  @ApiOperation({ summary: 'Get free round statistics' })
  @ApiResponse({
    status: 200,
    description: 'Free round statistics',
  })
  async getStatistics(@Req() req: AuthenticatedRequest) {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      const stats = await this.freeRoundService.getStatistics(tenantId);

      return {
        success: true,
        data: stats,
      };
    } catch (error) {
      this.logger.error(`Failed to get statistics: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'GET_STATS_FAILED',
            message: error.message,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }
}
