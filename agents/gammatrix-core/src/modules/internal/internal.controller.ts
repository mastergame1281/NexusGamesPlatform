import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiSecurity } from '@nestjs/swagger';
import { InternalApiKeyGuard } from './guards/internal-api-key.guard';
import { InternalService } from './internal.service';
import { CreatePlayerFromAuthDto } from './dto/create-player.dto';

@ApiTags('Internal API')
@ApiSecurity('internal-api-key')
@Controller('internal')
@UseGuards(InternalApiKeyGuard)
export class InternalController {
  private readonly logger = new Logger(InternalController.name);

  constructor(private readonly internalService: InternalService) {}

  /**
   * Create player from auth-service
   * POST /api/v1/internal/players
   */
  @Post('players')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create player from auth-service',
    description: 'Called by auth-service after user registration to create domain-specific player record',
  })
  @ApiResponse({ status: 201, description: 'Player created successfully' })
  @ApiResponse({ status: 409, description: 'Player already exists' })
  async createPlayer(@Body() dto: CreatePlayerFromAuthDto) {
    this.logger.log(`Creating player from auth-service: ${dto.userId} (${dto.email})`);

    const player = await this.internalService.createPlayerFromAuth(dto);

    return {
      success: true,
      playerId: player.id,
      email: player.email,
      username: player.username,
      currency: player.currency,
    };
  }

  /**
   * Get all player IDs for reconciliation
   * GET /api/v1/internal/players/ids
   * NOTE: Static routes MUST come before parameterized routes
   */
  @Get('players/ids')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get all player IDs',
    description: 'Returns all player IDs for auth-service reconciliation',
  })
  @ApiResponse({ status: 200, description: 'Player IDs returned' })
  async getAllPlayerIds() {
    this.logger.debug('Fetching all player IDs for reconciliation');
    const result = await this.internalService.getAllPlayerIds();
    return { ids: result.ids, count: result.ids.length, page: result.page, limit: result.limit };
  }

  /**
   * Batch get players by IDs
   * POST /api/v1/internal/players/batch
   * NOTE: Static routes MUST come before parameterized routes
   */
  @Post('players/batch')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Batch get players by IDs',
    description: 'Returns player profiles for a list of player IDs',
  })
  @ApiResponse({ status: 200, description: 'Player profiles returned' })
  async getPlayersBatch(@Body() body: { playerIds: string[] }) {
    const playerIds = body.playerIds?.slice(0, 100) || []; // Cap at 100
    const players = await this.internalService.getPlayersBatch(playerIds);
    return {
      players: players.map(p => ({
        id: p.id,
        username: p.username,
        email: p.email,
        firstName: p.firstName,
        lastName: p.lastName,
        currency: p.currency,
        status: p.status,
      })),
    };
  }

  /**
   * Get player by ID
   * GET /api/v1/internal/players/:playerId
   */
  @Get('players/:playerId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get player by ID',
    description: 'Retrieve player domain data for auth-service token enrichment',
  })
  @ApiResponse({ status: 200, description: 'Player found' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  async getPlayer(@Param('playerId') playerId: string) {
    this.logger.debug(`Fetching player: ${playerId}`);

    const player = await this.internalService.getPlayer(playerId);

    if (!player) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    return {
      id: player.id,
      email: player.email,
      username: player.username,
      tenantId: player.tenantId,
      firstName: player.firstName,
      lastName: player.lastName,
      vipTier: player.vipTier,
      kycVerified: player.kycVerified,
      emailVerified: player.emailVerified,
      phoneVerified: player.phoneVerified,
      status: player.status,
      currency: player.currency,
    };
  }

  /**
   * Get player claims for token enrichment
   * GET /api/v1/internal/players/:playerId/claims
   */
  @Get('players/:playerId/claims')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get player claims',
    description: 'Get player-specific claims for JWT token enrichment',
  })
  async getPlayerClaims(@Param('playerId') playerId: string) {
    const claims = await this.internalService.getPlayerClaims(playerId);

    if (!claims) {
      throw new NotFoundException(`Player ${playerId} not found`);
    }

    return claims;
  }

  /**
   * Update player email_verified flag
   * PATCH /api/v1/internal/players/:userId/email-verified
   */
  @Patch('players/:userId/email-verified')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark player email as verified',
    description: 'Called by auth-service after OTP verification to sync emailVerified flag',
  })
  @ApiResponse({ status: 200, description: 'Email verified flag updated' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  async updateEmailVerified(@Param('userId') userId: string) {
    this.logger.log(`Syncing email verified for player: ${userId}`);

    const updated = await this.internalService.updateEmailVerified(userId);

    if (!updated) {
      throw new NotFoundException(`Player ${userId} not found`);
    }

    return { success: true, message: 'Email verified flag synced' };
  }

  /**
   * Update player phone_verified flag
   * PATCH /api/v1/internal/players/:userId/phone-verified
   */
  @Patch('players/:userId/phone-verified')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark player phone as verified',
    description: 'Called by auth-service after SMS OTP verification to sync phoneVerified flag',
  })
  @ApiResponse({ status: 200, description: 'Phone verified flag updated' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  async updatePhoneVerified(@Param('userId') userId: string) {
    this.logger.log(`Syncing phone verified for player: ${userId}`);

    const updated = await this.internalService.updatePhoneVerified(userId);

    if (!updated) {
      throw new NotFoundException(`Player ${userId} not found`);
    }

    return { success: true, message: 'Phone verified flag synced' };
  }

  /**
   * Health check
   * GET /api/v1/internal/health
   */
  @Get('health')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Internal API health check' })
  healthCheck() {
    return {
      status: 'ok',
      service: 'gammatrix-core',
      timestamp: new Date().toISOString(),
    };
  }
}
