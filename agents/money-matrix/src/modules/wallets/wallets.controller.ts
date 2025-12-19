import {
  Controller,
  Get,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  ForbiddenException,
  Headers,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WalletsService } from './services/wallets.service';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';

@Controller('wallets')
export class WalletsController {
  private readonly logger = new Logger(WalletsController.name);
  private readonly internalApiKey: string;

  constructor(
    private readonly walletsService: WalletsService,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly configService: ConfigService,
  ) {
    this.internalApiKey = this.configService.get<string>('INTERNAL_API_KEY', '');
  }

  /**
   * Check if request is from internal service (service-to-service call)
   */
  private isInternalServiceCall(apiKey: string | undefined): boolean {
    return !!(this.internalApiKey && apiKey === this.internalApiKey);
  }

  /**
   * Check if user has super_admin role
   */
  private isSuperAdmin(user: JwtPayload): boolean {
    return user.roles?.includes('super_admin') || false;
  }

  /**
   * Validate player wallet access authorization
   * - Players can only access their own wallets
   * - Admins can access wallets in their tenant (or all if super_admin)
   * - Internal service calls bypass authorization
   */
  private async validateWalletAccess(
    user: JwtPayload | undefined,
    playerId: string,
    internalApiKey?: string,
  ): Promise<void> {
    // Allow internal service calls (e.g., from casino-engine)
    if (this.isInternalServiceCall(internalApiKey)) {
      this.logger.debug(`Internal service call for player ${playerId}`);
      return;
    }

    // If no user and no valid internal API key, deny access
    if (!user) {
      this.logger.warn(`Unauthenticated request attempted to access wallet for player ${playerId}`);
      throw new ForbiddenException('Authentication required to access wallets');
    }

    // Players can only access their own wallets
    if (user.type === 'player') {
      if (user.sub !== playerId) {
        this.logger.warn(
          `Player ${user.sub} attempted to access wallet of player ${playerId}`,
        );
        throw new ForbiddenException('Cannot access other player wallets');
      }
      return;
    }

    // Super admin can access all wallets
    if (this.isSuperAdmin(user)) {
      return;
    }

    // Tenant admin - verify player belongs to same tenant
    if (user.type === 'admin' || user.type === 'ADMIN') {
      try {
        const player = await this.gammatrixClient.getPlayer(playerId);
        if (player.tenantId !== user.tenantId) {
          this.logger.warn(
            `Admin ${user.email} (tenant: ${user.tenantId}) attempted to access wallet of player ${playerId} (tenant: ${player.tenantId})`,
          );
          throw new ForbiddenException('Cannot access wallets from other tenants');
        }
      } catch (error) {
        if (error instanceof ForbiddenException) {
          throw error;
        }
        this.logger.error(`Failed to verify player tenant: ${error.message}`);
        throw new ForbiddenException('Unable to verify wallet access permissions');
      }
      return;
    }

    // Affiliates and other types - deny by default
    this.logger.warn(`User type ${user.type} attempted wallet access for player ${playerId}`);
    throw new ForbiddenException('Insufficient permissions to access wallets');
  }

  /**
   * Get current user's wallets (from JWT)
   * GET /api/v1/wallets/me
   * NOTE: Static routes must be defined BEFORE parameterized routes to avoid conflicts
   */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMyWallets(@CurrentUser() user: JwtPayload) {
    return this.walletsService.getPlayerWallets(user.sub);
  }

  /**
   * Check if player has sufficient balance
   * GET /api/v1/wallets/check-balance
   * NOTE: Must be defined BEFORE :walletId route to avoid route conflict
   *
   * Authorization:
   * - Players: can only check their own balance
   * - Admins: can check balances in their tenant (super_admin can check all)
   * - Internal services: can check any balance with valid API key
   */
  @Get('check-balance')
  @HttpCode(HttpStatus.OK)
  async checkBalance(
    @Query('playerId') playerId: string,
    @Query('currency') currency: string,
    @Query('amount') amount: string,
    @CurrentUser() user?: JwtPayload,
    @Headers('x-internal-api-key') internalApiKey?: string,
  ) {
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return {
        error: 'Invalid amount',
        sufficient: false,
      };
    }

    // Validate authorization
    await this.validateWalletAccess(user, playerId, internalApiKey);

    return this.walletsService.hasSufficientBalance(
      playerId,
      currency.toUpperCase(),
      amountNum,
    );
  }

  /**
   * Get all wallets for a player
   * GET /api/v1/wallets/player/:playerId
   *
   * Authorization:
   * - Players: can only access their own wallets
   * - Admins: can access wallets in their tenant (super_admin can access all)
   * - Internal services: can access any wallet with valid API key
   *
   * Used by Casino Engine for balance checks (via internal API key)
   */
  @Get('player/:playerId')
  @HttpCode(HttpStatus.OK)
  async getPlayerWallets(
    @Param('playerId') playerId: string,
    @CurrentUser() user: JwtPayload,
    @Headers('x-internal-api-key') internalApiKey?: string,
  ) {
    this.logger.log(`Getting wallets for player: ${playerId} (requested by: ${user?.email || 'internal-service'})`);

    // Validate authorization
    await this.validateWalletAccess(user, playerId, internalApiKey);

    return this.walletsService.getPlayerWallets(playerId);
  }

  /**
   * Get player wallet by currency
   * GET /api/v1/wallets/player/:playerId/currency/:currency
   *
   * Authorization:
   * - Players: can only access their own wallets
   * - Admins: can access wallets in their tenant (super_admin can access all)
   * - Internal services: can access any wallet with valid API key
   */
  @Get('player/:playerId/currency/:currency')
  @HttpCode(HttpStatus.OK)
  async getPlayerWalletByCurrency(
    @Param('playerId') playerId: string,
    @Param('currency') currency: string,
    @Query('walletType') walletType?: string,
    @CurrentUser() user?: JwtPayload,
    @Headers('x-internal-api-key') internalApiKey?: string,
  ) {
    // Validate authorization
    await this.validateWalletAccess(user, playerId, internalApiKey);

    const wallet = await this.walletsService.getPlayerWalletByCurrency(
      playerId,
      currency.toUpperCase(),
      walletType || 'REAL_MONEY',
    );

    if (!wallet) {
      return {
        found: false,
        playerId,
        currency: currency.toUpperCase(),
        message: 'Wallet not found',
      };
    }

    return wallet;
  }

  /**
   * Get wallet by ID
   * GET /api/v1/wallets/:walletId
   * NOTE: Parameterized routes must be defined AFTER static routes
   */
  @Get(':walletId')
  @HttpCode(HttpStatus.OK)
  async getWallet(@Param('walletId') walletId: string) {
    return this.walletsService.getWallet(walletId);
  }

  /**
   * Get wallet balance only
   * GET /api/v1/wallets/:walletId/balance
   */
  @Get(':walletId/balance')
  @HttpCode(HttpStatus.OK)
  async getBalance(@Param('walletId') walletId: string) {
    const balance = await this.walletsService.getBalance(walletId);
    return { walletId, balance };
  }
}
