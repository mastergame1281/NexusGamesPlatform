import {
  Controller,
  Get,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { WalletsService } from './services/wallets.service';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';

@Controller('wallets')
export class WalletsController {
  private readonly logger = new Logger(WalletsController.name);

  constructor(private readonly walletsService: WalletsService) {}

  /**
   * Get current user's wallets (from JWT)
   * GET /api/v1/wallets/me
   * NOTE: Must be defined BEFORE :walletId route to avoid route conflict
   */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  async getMyWallets(@CurrentUser() user: JwtPayload) {
    return this.walletsService.getPlayerWallets(user.sub);
  }

  /**
   * Get all wallets for a player
   * GET /api/v1/wallets/player/:playerId
   *
   * Used by Casino Engine for balance checks
   */
  @Get('player/:playerId')
  @HttpCode(HttpStatus.OK)
  async getPlayerWallets(@Param('playerId') playerId: string) {
    this.logger.log(`Getting wallets for player: ${playerId}`);
    return this.walletsService.getPlayerWallets(playerId);
  }

  /**
   * Get wallet by ID
   * GET /api/v1/wallets/:walletId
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

  /**
   * Get player wallet by currency
   * GET /api/v1/wallets/player/:playerId/currency/:currency
   */
  @Get('player/:playerId/currency/:currency')
  @HttpCode(HttpStatus.OK)
  async getPlayerWalletByCurrency(
    @Param('playerId') playerId: string,
    @Param('currency') currency: string,
    @Query('walletType') walletType?: string,
  ) {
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
   * Check if player has sufficient balance
   * GET /api/v1/wallets/check-balance
   */
  @Get('check-balance')
  @HttpCode(HttpStatus.OK)
  async checkBalance(
    @Query('playerId') playerId: string,
    @Query('currency') currency: string,
    @Query('amount') amount: string,
  ) {
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return {
        error: 'Invalid amount',
        sufficient: false,
      };
    }

    return this.walletsService.hasSufficientBalance(
      playerId,
      currency.toUpperCase(),
      amountNum,
    );
  }
}
