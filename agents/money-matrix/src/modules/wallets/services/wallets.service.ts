import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { GammatrixCoreClient, WalletResponse } from '@clients/gammatrix-core.client';

export interface WalletBalanceResponse {
  walletId: string;
  playerId: string;
  currency: string;
  walletType: string;
  balance: number;
  availableBalance: number;
  reservedBalance: number;
}

export interface PlayerWalletsResponse {
  playerId: string;
  wallets: WalletBalanceResponse[];
  totalBalance: {
    [currency: string]: number;
  };
}

@Injectable()
export class WalletsService {
  private readonly logger = new Logger(WalletsService.name);

  constructor(private readonly gammatrixClient: GammatrixCoreClient) {}

  /**
   * Get all wallets for a player
   * This proxies to Gammatrix Core
   */
  async getPlayerWallets(playerId: string): Promise<PlayerWalletsResponse> {
    this.logger.log(`Getting wallets for player: ${playerId}`);

    try {
      const wallets = await this.gammatrixClient.getPlayerWallets(playerId);

      if (!wallets || wallets.length === 0) {
        throw new NotFoundException(`No wallets found for player ${playerId}`);
      }

      // Calculate total balance by currency
      const totalBalance: { [currency: string]: number } = {};
      wallets.forEach((wallet) => {
        if (!totalBalance[wallet.currency]) {
          totalBalance[wallet.currency] = 0;
        }
        // Parse to number in case it comes as string from database
        totalBalance[wallet.currency] += parseFloat(String(wallet.availableBalance)) || 0;
      });

      return {
        playerId,
        wallets: wallets.map((w) => this.mapWalletResponse(w)),
        totalBalance,
      };
    } catch (error) {
      this.logger.error(`Failed to get wallets for player ${playerId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get specific wallet by ID
   */
  async getWallet(walletId: string): Promise<WalletBalanceResponse> {
    this.logger.log(`Getting wallet: ${walletId}`);

    try {
      const wallet = await this.gammatrixClient.getWallet(walletId);
      return this.mapWalletResponse(wallet);
    } catch (error) {
      this.logger.error(`Failed to get wallet ${walletId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get wallet balance only
   */
  async getBalance(walletId: string): Promise<number> {
    const wallet = await this.getWallet(walletId);
    return wallet.availableBalance;
  }

  /**
   * Get player's wallet by currency
   */
  async getPlayerWalletByCurrency(
    playerId: string,
    currency: string,
    walletType: string = 'REAL_MONEY',
  ): Promise<WalletBalanceResponse | null> {
    this.logger.log(`Getting ${currency} ${walletType} wallet for player: ${playerId}`);

    try {
      const wallet = await this.gammatrixClient.getPlayerWalletByCurrency(
        playerId,
        currency,
        walletType,
      );

      if (!wallet) {
        return null;
      }

      return this.mapWalletResponse(wallet);
    } catch (error) {
      this.logger.error(`Failed to get wallet: ${error.message}`);
      throw error;
    }
  }

  /**
   * Check if player has sufficient balance
   */
  async hasSufficientBalance(
    playerId: string,
    currency: string,
    amount: number,
  ): Promise<{ sufficient: boolean; availableBalance: number; walletId?: string }> {
    const wallet = await this.getPlayerWalletByCurrency(playerId, currency);

    if (!wallet) {
      return { sufficient: false, availableBalance: 0 };
    }

    return {
      sufficient: wallet.availableBalance >= amount,
      availableBalance: wallet.availableBalance,
      walletId: wallet.walletId,
    };
  }

  /**
   * Check if wallet has sufficient balance (by wallet ID)
   */
  async checkBalance(
    walletId: string,
    amount: number,
    currency: string,
  ): Promise<{ sufficient: boolean; available: number }> {
    const wallet = await this.getWallet(walletId);

    return {
      sufficient: wallet.availableBalance >= amount,
      available: wallet.availableBalance,
    };
  }

  /**
   * Reserve funds in wallet (for pending withdrawals)
   */
  async reserveFunds(walletId: string, amount: number): Promise<void> {
    this.logger.log(`Reserving ${amount} in wallet ${walletId}`);
    await this.gammatrixClient.reserveFunds(walletId, amount);
  }

  /**
   * Release reserved funds (if withdrawal cancelled/failed)
   */
  async releaseFunds(walletId: string, amount: number): Promise<void> {
    this.logger.log(`Releasing ${amount} from wallet ${walletId}`);
    await this.gammatrixClient.releaseFunds(walletId, amount);
  }

  /**
   * Map Gammatrix wallet response to our format
   * Ensures numeric values are properly parsed (DB returns strings for numeric columns)
   */
  private mapWalletResponse(wallet: WalletResponse): WalletBalanceResponse {
    return {
      walletId: wallet.id,
      playerId: wallet.playerId,
      currency: wallet.currency,
      walletType: wallet.walletType,
      balance: parseFloat(String(wallet.balance)) || 0,
      availableBalance: parseFloat(String(wallet.availableBalance)) || 0,
      reservedBalance: parseFloat(String(wallet.reservedBalance)) || 0,
    };
  }
}
