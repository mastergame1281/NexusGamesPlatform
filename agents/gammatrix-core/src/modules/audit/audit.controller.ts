import {
  Controller,
  Get,
  Query,
  Param,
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
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { AuditService, ListAuditLogsDto, PaginatedAuditLogs } from './audit.service';
import { AuditAction, AuditLevel } from './entities/audit-log.entity';
import { SkipAudit } from './audit-log.interceptor';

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
 * Audit Logs Controller
 *
 * Provides admin endpoints for viewing audit logs.
 */
@ApiTags('Audit Logs')
@Controller('api/v1/admin/audit-logs')
// @UseGuards(JwtAuthGuard)
// @ApiBearerAuth()
export class AuditController {
  private readonly logger = new Logger(AuditController.name);

  constructor(private readonly auditService: AuditService) {}

  /**
   * List audit logs with pagination and filters
   */
  @Get()
  @SkipAudit() // Don't audit the audit log queries
  @ApiOperation({ summary: 'List audit logs' })
  @ApiResponse({
    status: 200,
    description: 'Paginated list of audit logs',
  })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'adminId', required: false, type: String })
  @ApiQuery({ name: 'playerId', required: false, type: String })
  @ApiQuery({ name: 'action', required: false, enum: AuditAction })
  @ApiQuery({ name: 'entityType', required: false, type: String })
  @ApiQuery({ name: 'entityId', required: false, type: String })
  @ApiQuery({ name: 'level', required: false, enum: AuditLevel })
  @ApiQuery({ name: 'dateFrom', required: false, type: String })
  @ApiQuery({ name: 'dateTo', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'sortBy', required: false, enum: ['createdAt', 'level', 'action'] })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'] })
  async listAuditLogs(
    @Query() query: ListAuditLogsDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<PaginatedAuditLogs> {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      return await this.auditService.findAll({ ...query, tenantId });
    } catch (error) {
      this.logger.error(`Failed to list audit logs: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'LIST_AUDIT_LOGS_FAILED',
            message: error.message,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get audit log by ID
   */
  @Get(':id')
  @SkipAudit()
  @ApiOperation({ summary: 'Get audit log by ID' })
  @ApiParam({ name: 'id', description: 'Audit log UUID' })
  @ApiResponse({ status: 200, description: 'Audit log details' })
  @ApiResponse({ status: 404, description: 'Audit log not found' })
  async getAuditLog(@Param('id') id: string) {
    try {
      const log = await this.auditService.findById(id);

      if (!log) {
        throw new HttpException(
          {
            success: false,
            error: {
              code: 'NOT_FOUND',
              message: `Audit log ${id} not found`,
            },
          },
          HttpStatus.NOT_FOUND,
        );
      }

      return {
        success: true,
        data: log,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;

      this.logger.error(`Failed to get audit log: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'GET_AUDIT_LOG_FAILED',
            message: error.message,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get audit logs for a specific entity
   */
  @Get('entity/:entityType/:entityId')
  @SkipAudit()
  @ApiOperation({ summary: 'Get audit logs for a specific entity' })
  @ApiParam({ name: 'entityType', description: 'Entity type (e.g., PLAYER, WALLET)' })
  @ApiParam({ name: 'entityId', description: 'Entity UUID' })
  async getEntityAuditLogs(
    @Param('entityType') entityType: string,
    @Param('entityId') entityId: string,
  ) {
    try {
      const logs = await this.auditService.findByEntity(entityType, entityId);

      return {
        success: true,
        data: logs,
      };
    } catch (error) {
      this.logger.error(`Failed to get entity audit logs: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'GET_ENTITY_AUDIT_LOGS_FAILED',
            message: error.message,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get audit logs for a specific player
   */
  @Get('player/:playerId')
  @SkipAudit()
  @ApiOperation({ summary: 'Get audit logs for a player' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  async getPlayerAuditLogs(@Param('playerId') playerId: string) {
    try {
      const logs = await this.auditService.findByPlayer(playerId);

      return {
        success: true,
        data: logs,
      };
    } catch (error) {
      this.logger.error(`Failed to get player audit logs: ${error.message}`);
      throw new HttpException(
        {
          success: false,
          error: {
            code: 'GET_PLAYER_AUDIT_LOGS_FAILED',
            message: error.message,
          },
        },
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  /**
   * Get audit statistics
   */
  @Get('stats/summary')
  @SkipAudit()
  @ApiOperation({ summary: 'Get audit log statistics' })
  async getStatistics(@Req() req: AuthenticatedRequest) {
    try {
      const tenantId = req.admin?.tenantId || req.user?.tenantId;
      const stats = await this.auditService.getStatistics(tenantId);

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
