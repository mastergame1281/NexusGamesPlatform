import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Query,
} from '@nestjs/common';
import { WalletsService } from '../wallets/services/wallets.service';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';

/**
 * Wallet Controller (singular)
 * Handles GET /wallet endpoint for frontend compatibility
 *
 * This controller provides a simplified wallet endpoint that returns
 * a single wallet balance for the authenticated player.
 */
@Controller('wallet')
export class WalletController {
  private readonly logger = new Logger(WalletController.name);

  constructor(private readonly walletsService: WalletsService) {}

  /**
   * Get current player's wallet balance
   * GET /api/v1/wallet
   *
   * Returns the player's primary wallet (first wallet or specified currency)
   *
   * Query Parameters:
   * - currency (optional): Filter by specific currency (e.g., BDT, USD)
   *
   * Response Format:
   * {
   *   success: true,
   *   data: {
   *     balance: number,
   *     currency: string,
   *     availableBalance: number,
   *     lockedBalance: number
   *   }
   * }
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async getWallet(
    @CurrentUser() user: JwtPayload,
    @Query('currency') currency?: string,
  ) {
    this.logger.log(`Getting wallet for player: ${user.sub} ${currency ? `(currency: ${currency})` : ''}`);

    try {
      const playerWallets = await this.walletsService.getPlayerWallets(user.sub);

      if (!playerWallets || !playerWallets.wallets || playerWallets.wallets.length === 0) {
        this.logger.warn(`No wallets found for player: ${user.sub}, returning default`);
        return {
          success: true,
          data: {
            balance: 0,
            currency: 'BDT',
            availableBalance: 0,
            lockedBalance: 0,
          },
        };
      }

      // If currency is specified, find wallet with that currency
      let selectedWallet;
      if (currency) {
        selectedWallet = playerWallets.wallets.find(
          (w) => w.currency.toUpperCase() === currency.toUpperCase()
        );

        if (!selectedWallet) {
          this.logger.warn(`Wallet not found for player ${user.sub} with currency ${currency}`);
          return {
            success: false,
            error: {
              code: 'WALLET_NOT_FOUND',
              message: `No wallet found with currency ${currency}`,
              details: { currency },
            },
          };
        }
      } else {
        // Return first wallet (primary wallet)
        selectedWallet = playerWallets.wallets[0];
      }

      // Format response according to frontend expectations
      return {
        success: true,
        data: {
          balance: selectedWallet.balance,
          currency: selectedWallet.currency,
          availableBalance: selectedWallet.availableBalance,
          lockedBalance: selectedWallet.reservedBalance, // Map reservedBalance to lockedBalance
        },
      };
    } catch (error) {
      this.logger.error(`Failed to get wallet for player ${user.sub}: ${error.message}`, error.stack);
      return {
        success: false,
        error: {
          code: 'WALLET_FETCH_FAILED',
          message: 'Failed to retrieve wallet information',
          details: { reason: error.message },
        },
      };
    }
  }
}
