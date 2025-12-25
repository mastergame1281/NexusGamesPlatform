import { Injectable, Logger } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

export interface WalletInfo {
  id: string;
  playerId: string;
  currency: string;
  walletType: string;
  balance: number;
  availableBalance: number;
}

export interface WalletOperationResult {
  success: boolean;
  balance: number;
  walletId?: string;
  error?: string;
}

/**
 * Client for wallet operations via GamMatrix Core HTTP API
 * Used by SeamlessWalletService for GSC callback processing
 */
@Injectable()
export class GscWalletClient {
  private readonly logger = new Logger(GscWalletClient.name);
  private readonly gammatrixCoreUrl: string;
  private readonly internalApiKey: string;

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
  ) {
    this.gammatrixCoreUrl = this.configService.get(
      'GAMMATRIX_URL',
      'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000',
    );
    this.internalApiKey = this.configService.get(
      'INTERNAL_API_KEY',
      'nexusgames-internal-service-key-2024-secure',
    );
  }

  private getHeaders(): Record<string, string> {
    return {
      'X-Internal-Api-Key': this.internalApiKey,
      'Content-Type': 'application/json',
    };
  }

  /**
   * Fetch player wallets from GamMatrix Core
   */
  async getPlayerWallets(playerId: string): Promise<WalletInfo[]> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.gammatrixCoreUrl}/api/v1/wallets/player/${playerId}`,
          { headers: this.getHeaders() },
        ),
      );
      return response.data || [];
    } catch (error) {
      if (error.response?.status === 404) {
        this.logger.warn(`No wallets found for player ${playerId}`);
        return [];
      }
      this.logger.error(`Failed to get wallets for ${playerId}: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get wallet balance for player by currency
   */
  async getBalance(playerId: string, currency: string): Promise<number> {
    const wallets = await this.getPlayerWallets(playerId);

    if (!wallets.length) {
      return 0;
    }

    const wallet =
      wallets.find((w) => w.currency === currency) ||
      wallets.find((w) => w.walletType === 'MAIN' || w.walletType === 'REAL_MONEY') ||
      wallets[0];

    this.logger.debug(
      `Balance for ${playerId}: ${wallet.availableBalance} ${wallet.currency}`,
    );

    return wallet.availableBalance || 0;
  }

  /**
   * Get wallet ID for player by currency
   */
  async getWalletId(playerId: string, currency: string): Promise<string | null> {
    const wallets = await this.getPlayerWallets(playerId);

    if (!wallets.length) {
      return null;
    }

    const wallet =
      wallets.find((w) => w.currency === currency) ||
      wallets.find((w) => w.walletType === 'REAL_MONEY') ||
      wallets[0];

    return wallet?.id || null;
  }

  /**
   * Debit wallet (for bets/withdrawals)
   */
  async debit(
    walletId: string,
    amount: number,
    transactionId: string,
    metadata?: Record<string, any>,
  ): Promise<WalletOperationResult> {
    try {
      const debitAmount = Math.abs(amount);
      this.logger.log(`Debiting wallet ${walletId}: ${debitAmount}`);

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.gammatrixCoreUrl}/api/v1/wallets/${walletId}/debit`,
          {
            amount: debitAmount,
            type: 'BET',
            transactionId,
            description: `GSC bet ${transactionId}`,
            metadata,
          },
          { headers: this.getHeaders() },
        ),
      );

      const wallet = response.data?.wallet;
      this.logger.log(`Debit successful: balance ${wallet?.availableBalance}`);

      return {
        success: true,
        balance: wallet?.availableBalance || 0,
        walletId,
      };
    } catch (error) {
      this.logger.error(`Debit failed for ${walletId}: ${error.message}`);
      return {
        success: false,
        balance: 0,
        error: error.message,
      };
    }
  }

  /**
   * Credit wallet (for wins/refunds)
   */
  async credit(
    walletId: string,
    amount: number,
    transactionId: string,
    transactionType: string,
    metadata?: Record<string, any>,
  ): Promise<WalletOperationResult> {
    try {
      this.logger.log(`Crediting wallet ${walletId}: ${amount} (${transactionType})`);

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.gammatrixCoreUrl}/api/v1/wallets/${walletId}/credit`,
          {
            amount,
            type: transactionType,
            transactionId,
            description: `GSC ${transactionType.toLowerCase()} ${transactionId}`,
            metadata,
          },
          { headers: this.getHeaders() },
        ),
      );

      const wallet = response.data?.wallet;
      this.logger.log(`Credit successful: balance ${wallet?.availableBalance}`);

      return {
        success: true,
        balance: wallet?.availableBalance || 0,
        walletId,
      };
    } catch (error) {
      this.logger.error(`Credit failed for ${walletId}: ${error.message}`);
      return {
        success: false,
        balance: 0,
        error: error.message,
      };
    }
  }
}
