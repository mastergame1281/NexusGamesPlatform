import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiResponse,
  ApiQuery,
  ApiHeader,
  ApiParam,
} from '@nestjs/swagger';
import { WageringService } from './wagering.service';
import { JwtAuthGuard, AuthenticatedRequest } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';

@ApiTags('wagering')
@Controller('wagering')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
@ApiHeader({ name: 'Authorization', description: 'JWT Bearer token with tenantId claim' })
@ApiHeader({ name: 'X-Tenant-Id', description: 'Tenant ID for service-to-service calls', required: false })
@ApiHeader({ name: 'X-Internal-Api-Key', description: 'Internal API key for service-to-service calls', required: false })
export class WageringController {
  constructor(private readonly wageringService: WageringService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    // For service-to-service calls, prefer X-Tenant-Id header
    const headerTenantId = req.headers['x-tenant-id'] as string;
    if (headerTenantId) {
      return headerTenantId;
    }

    const tenantId = req.user?.tenantId;
    if (!tenantId || tenantId === 'default') {
      throw new BadRequestException('Tenant ID is required');
    }
    return tenantId;
  }

  /**
   * Get wagering progress for all active bonuses of a player
   * GET /wagering/players/:playerId
   */
  @Get('players/:playerId')
  @Roles('admin', 'operator', 'player')
  @ApiOperation({ summary: 'Get player wagering progress across all active bonuses' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  @ApiResponse({
    status: 200,
    description: 'Player wagering progress retrieved',
    schema: {
      example: {
        success: true,
        data: [
          {
            playerBonusId: 'uuid',
            bonusId: 'uuid',
            bonusName: 'Welcome Bonus',
            wageringRequired: 1000,
            wageringCompleted: 750,
            remaining: 250,
            percentage: 75,
            status: 'WAGERING',
          },
        ],
      },
    },
  })
  async getPlayerWagering(
    @Req() req: AuthenticatedRequest,
    @Param('playerId') playerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.wageringService.getPlayerWageringProgress(playerId, tenantId);
    return {
      success: true,
      data,
    };
  }

  /**
   * Get wagering transaction history for a player
   * GET /wagering/players/:playerId/history
   */
  @Get('players/:playerId/history')
  @Roles('admin', 'operator', 'player')
  @ApiOperation({ summary: 'Get player wagering transaction history' })
  @ApiParam({ name: 'playerId', description: 'Player UUID' })
  @ApiQuery({ name: 'page', required: false, type: Number, example: 0 })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 20 })
  @ApiQuery({ name: 'playerBonusId', required: false, description: 'Filter by specific bonus' })
  @ApiResponse({ status: 200, description: 'Player wagering history retrieved' })
  async getPlayerWageringHistory(
    @Req() req: AuthenticatedRequest,
    @Param('playerId') playerId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('playerBonusId') playerBonusId?: string,
  ) {
    const tenantId = this.getTenantId(req);
    const data = await this.wageringService.getPlayerWageringHistory(playerId, tenantId, {
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? Math.min(parseInt(limit, 10), 100) : 20,
      playerBonusId,
    });
    return {
      success: true,
      ...data,
    };
  }

  /**
   * Get wagering progress for a specific player bonus
   * GET /wagering/bonus/:playerBonusId
   */
  @Get('bonus/:playerBonusId')
  @Roles('admin', 'operator', 'player')
  @ApiOperation({ summary: 'Get wagering progress for a specific bonus' })
  @ApiParam({ name: 'playerBonusId', description: 'Player Bonus UUID' })
  @ApiResponse({ status: 200, description: 'Wagering progress retrieved' })
  async getBonusWagering(@Req() req: AuthenticatedRequest, @Param('playerBonusId') playerBonusId: string) {
    const tenantId = this.getTenantId(req);
    const data = await this.wageringService.getWageringProgress(playerBonusId, tenantId);
    return {
      success: true,
      data,
    };
  }

  /**
   * Get wagering transaction history for a specific bonus
   * GET /wagering/bonus/:playerBonusId/history
   */
  @Get('bonus/:playerBonusId/history')
  @Roles('admin', 'operator', 'player')
  @ApiOperation({ summary: 'Get wagering history for a specific bonus' })
  @ApiParam({ name: 'playerBonusId', description: 'Player Bonus UUID' })
  @ApiResponse({ status: 200, description: 'Wagering history retrieved' })
  async getBonusWageringHistory(@Req() req: AuthenticatedRequest, @Param('playerBonusId') playerBonusId: string) {
    const tenantId = this.getTenantId(req);
    const data = await this.wageringService.getWageringHistory(playerBonusId, tenantId);
    return {
      success: true,
      data,
    };
  }
}
