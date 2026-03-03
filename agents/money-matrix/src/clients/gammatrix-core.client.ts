import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom, catchError, retry, timer, throwError } from 'rxjs';
import { AxiosError, AxiosRequestConfig } from 'axios';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';

/**
 * Error codes that are safe to retry because the request never reached the server
 * or was definitively not processed. Do NOT retry on timeouts (ETIMEDOUT, ECONNABORTED)
 * because the server may have received and processed the request.
 */
const SAFE_TO_RETRY_CODES = new Set([
  'ECONNREFUSED',  // Server not listening
  'ENOTFOUND',     // DNS resolution failed
  'ECONNRESET',    // Connection reset before request sent
  'EAI_AGAIN',     // Temporary DNS failure
]);

export interface WalletResponse {
  id: string;
  playerId: string;
  currency: string;
  walletType: string;
  balance: number;
  availableBalance: number;
  reservedBalance: number;
  lastTransactionAt: string;
}

export interface PlayerResponse {
  id: string;
  email: string;
  username: string;
  tenantId: string;
  status: string;
  kycLevel: string;
}

export interface PlayerInternalResponse {
  id: string;
  email: string;
  username: string;
  tenantId: string;
  firstName?: string;
  lastName?: string;
  vipTier?: string;
  kycVerified: boolean;
  emailVerified: boolean;
  phoneVerified: boolean;
  status: string;
  currency: string;
}

export interface CreditMetadata {
  transactionId: string;
  source: 'DEPOSIT' | 'REFUND' | 'BONUS' | 'WIN' | 'REFUND_REVERSAL';
  providerCode?: string;
  externalTransactionId?: string;
  description?: string;
  fromReserved?: boolean; // Debit from reserved balance instead of available
  fee?: number; // Provider fee (for tracking, not deducted from player)
}

export interface DebitMetadata {
  transactionId: string;
  source: 'WITHDRAWAL' | 'BET' | 'FEE' | 'REFUND';
  providerCode?: string;
  externalTransactionId?: string;
  description?: string;
  fromReserved?: boolean; // Debit from reserved balance instead of available
}

export interface TransactionResponse {
  id: string;
  walletId: string;
  type: string;
  amount: number;
  currency: string;
  balanceBefore: number;
  balanceAfter: number;
  status: string;
  createdAt: string;
}

@Injectable()
export class GammatrixCoreClient implements OnModuleInit {
  private readonly logger = new Logger(GammatrixCoreClient.name);
  private baseUrl: string;
  private internalApiKey: string;
  private readonly maxRetries = 3;
  private readonly retryDelayMs = 1000;
  private readonly circuitName = 'gammatrix-core';
  private readonly serviceName = 'money-matrix';

  constructor(
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly circuitBreaker: CircuitBreakerService,
  ) {}

  onModuleInit() {
    this.baseUrl = this.configService.get<string>(
      'GAMMATRIX_URL',
      'http://gammatrix-core-nexusgames-service.applications.svc.cluster.local:3000',
    );
    this.internalApiKey = this.configService.get<string>('INTERNAL_API_KEY', '');
    this.logger.log(`GammatrixCoreClient initialized: ${this.baseUrl}`);
    if (this.internalApiKey) {
      this.logger.log('Internal API key configured for service-to-service auth');
    }
  }

  /**
   * Get default headers for internal service calls
   */
  private getServiceHeaders(): AxiosRequestConfig {
    return {
      headers: {
        'X-Internal-Api-Key': this.internalApiKey,
        'X-Service-Name': this.serviceName,
      },
    };
  }

  /**
   * Get all wallets for a player
   */
  async getPlayerWallets(playerId: string): Promise<WalletResponse[]> {
    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        const response = await firstValueFrom(
          this.httpService
            .get<WalletResponse[]>(`${this.baseUrl}/api/v1/wallets/player/${playerId}`, this.getServiceHeaders())
            .pipe(
              retry({
                count: this.maxRetries,
                delay: (error, retryCount) => {
                  this.logger.warn(
                    `Retry ${retryCount}/${this.maxRetries} for getPlayerWallets: ${error.message}`,
                  );
                  return timer(this.retryDelayMs * retryCount);
                },
              }),
              catchError((error: AxiosError) => {
                this.logger.error(
                  `Failed to get wallets for player ${playerId}: ${error.message}`,
                );
                throw error;
              }),
            ),
        );
        return response.data;
      },
      { failureThreshold: 5, timeout: 30000 },
    );
  }

  /**
   * Get player's wallet by currency and type
   */
  async getPlayerWalletByCurrency(
    playerId: string,
    currency: string,
    walletType: string = 'REAL_MONEY',
  ): Promise<WalletResponse | null> {
    const wallets = await this.getPlayerWallets(playerId);
    return (
      wallets.find(
        (w) => w.currency === currency && w.walletType === walletType,
      ) || null
    );
  }

  /**
   * Get wallet by ID
   */
  async getWallet(walletId: string): Promise<WalletResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}`, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for getWallet: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Failed to get wallet ${walletId}: ${error.message}`,
              );
              throw error;
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getWallet failed for ${walletId}`, error);
      throw error;
    }
  }

  /**
   * Get wallet balance
   */
  async getBalance(walletId: string): Promise<number> {
    const wallet = await this.getWallet(walletId);
    return wallet.availableBalance;
  }

  /**
   * Credit wallet (for deposits, wins, refunds)
   * Only retries on connection-level errors where the request definitely did not reach the server.
   * Timeouts are NOT retried because the server may have processed the credit.
   */
  async creditWallet(
    walletId: string,
    amount: number,
    metadata: CreditMetadata,
  ): Promise<WalletResponse> {
    this.logger.log(
      `Crediting wallet ${walletId} with ${amount} - source: ${metadata.source}`,
    );

    return this.circuitBreaker.execute(
      this.circuitName,
      async () => {
        const response = await firstValueFrom(
          this.httpService
            .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}/credit`, {
              amount,
              type: metadata.source,
              metadata: {
                transactionId: metadata.transactionId,
                providerCode: metadata.providerCode,
                externalTransactionId: metadata.externalTransactionId,
                description: metadata.description,
                creditedAt: new Date().toISOString(),
                creditedBy: 'money-matrix',
              },
            }, this.getServiceHeaders())
            .pipe(
              retry({
                count: this.maxRetries,
                delay: (error: AxiosError, retryCount) => {
                  const errorCode = error.code || '';
                  if (!SAFE_TO_RETRY_CODES.has(errorCode)) {
                    this.logger.warn(
                      `creditWallet error code=${errorCode} is not safe to retry, failing immediately`,
                    );
                    return throwError(() => error);
                  }
                  this.logger.warn(
                    `Retry ${retryCount}/${this.maxRetries} for creditWallet (${errorCode}): ${error.message}`,
                  );
                  return timer(this.retryDelayMs * retryCount);
                },
              }),
              catchError((error: AxiosError) => {
                this.logger.error(
                  `Failed to credit wallet ${walletId}: ${error.message}`,
                );
                throw error;
              }),
            ),
        );

        this.logger.log(
          `Successfully credited wallet ${walletId}. New balance: ${response.data.balance}`,
        );
        return response.data;
      },
      { failureThreshold: 3, timeout: 30000 },
    );
  }

  /**
   * Debit wallet (for withdrawals, bets)
   * Only retries on connection-level errors where the request definitely did not reach the server.
   * Timeouts are NOT retried because the server may have processed the debit.
   */
  async debitWallet(
    walletId: string,
    amount: number,
    metadata: DebitMetadata,
  ): Promise<WalletResponse> {
    try {
      this.logger.log(
        `Debiting wallet ${walletId} with ${amount} - source: ${metadata.source}`,
      );

      const response = await firstValueFrom(
        this.httpService
          .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}/debit`, {
            amount,
            type: metadata.source,
            metadata: {
              transactionId: metadata.transactionId,
              providerCode: metadata.providerCode,
              externalTransactionId: metadata.externalTransactionId,
              description: metadata.description,
              debitedAt: new Date().toISOString(),
              debitedBy: 'money-matrix',
            },
          }, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error: AxiosError, retryCount) => {
                const errorCode = error.code || '';
                if (!SAFE_TO_RETRY_CODES.has(errorCode)) {
                  this.logger.warn(
                    `debitWallet error code=${errorCode} is not safe to retry, failing immediately`,
                  );
                  return throwError(() => error);
                }
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for debitWallet (${errorCode}): ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Failed to debit wallet ${walletId}: ${error.message}`,
              );
              throw error;
            }),
          ),
      );

      this.logger.log(
        `Successfully debited wallet ${walletId}. New balance: ${response.data.balance}`,
      );
      return response.data;
    } catch (error) {
      this.logger.error(
        `debitWallet failed for ${walletId} amount ${amount}`,
        error,
      );
      throw error;
    }
  }

  /**
   * Reserve funds in wallet (for pending withdrawals)
   */
  async reserveFunds(walletId: string, amount: number): Promise<void> {
    try {
      await firstValueFrom(
        this.httpService
          .post(`${this.baseUrl}/api/v1/wallets/${walletId}/reserve`, { amount }, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for reserveFunds: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
          ),
      );
      this.logger.log(`Reserved ${amount} in wallet ${walletId}`);
    } catch (error) {
      this.logger.error(`reserveFunds failed for ${walletId}`, error);
      throw error;
    }
  }

  /**
   * Release reserved funds (for cancelled withdrawals)
   */
  async releaseFunds(walletId: string, amount: number): Promise<void> {
    try {
      await firstValueFrom(
        this.httpService
          .post(`${this.baseUrl}/api/v1/wallets/${walletId}/release`, { amount }, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for releaseFunds: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
          ),
      );
      this.logger.log(`Released ${amount} in wallet ${walletId}`);
    } catch (error) {
      this.logger.error(`releaseFunds failed for ${walletId}`, error);
      throw error;
    }
  }

  /**
   * Commit reserved funds (for successful withdrawals)
   * Deducts from both balance and reservedBalance, keeping availableBalance unchanged
   */
  async commitReservedFunds(
    walletId: string,
    amount: number,
    metadata: DebitMetadata,
  ): Promise<WalletResponse> {
    try {
      this.logger.log(
        `Committing reserved ${amount} from wallet ${walletId} - source: ${metadata.source}`,
      );

      const response = await firstValueFrom(
        this.httpService
          .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}/commit-reserved`, {
            amount,
            type: metadata.source,
            metadata: {
              transactionId: metadata.transactionId,
              providerCode: metadata.providerCode,
              externalTransactionId: metadata.externalTransactionId,
              description: metadata.description,
              committedAt: new Date().toISOString(),
              committedBy: 'money-matrix',
            },
          }, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for commitReservedFunds: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Failed to commit reserved funds for wallet ${walletId}: ${error.message}`,
              );
              throw error;
            }),
          ),
      );

      this.logger.log(
        `Successfully committed reserved ${amount} from wallet ${walletId}. New balance: ${response.data.balance}`,
      );
      return response.data;
    } catch (error) {
      this.logger.error(
        `commitReservedFunds failed for ${walletId} amount ${amount}`,
        error,
      );
      throw error;
    }
  }

  /**
   * Get player details by account number (e.g. ACC-123456)
   * Calls the internal GET /api/v1/players/by-account-number endpoint.
   */
  async getPlayerByAccountNumber(accountNumber: string, tenantId: string): Promise<PlayerResponse & { accountNumber: string; firstName?: string; lastName?: string }> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<PlayerResponse & { accountNumber: string; firstName?: string; lastName?: string }>(
            `${this.baseUrl}/api/v1/players/by-account-number?accountNumber=${encodeURIComponent(accountNumber)}&tenantId=${encodeURIComponent(tenantId)}`,
            this.getServiceHeaders(),
          )
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for getPlayerByAccountNumber: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
            catchError((error: AxiosError) => {
              this.logger.error(
                `Failed to get player by account number ${accountNumber}: ${error.message}`,
              );
              throw error;
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getPlayerByAccountNumber failed for ${accountNumber}`, error);
      throw error;
    }
  }

  /**
   * Get player details
   */
  async getPlayer(playerId: string): Promise<PlayerResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<PlayerResponse>(`${this.baseUrl}/api/v1/players/${playerId}`, this.getServiceHeaders())
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for getPlayer: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getPlayer failed for ${playerId}`, error);
      throw error;
    }
  }

  /**
   * Get player details from internal API (includes emailVerified, phoneVerified)
   * Use this for eligibility checks
   */
  async getPlayerInternal(playerId: string): Promise<PlayerInternalResponse | null> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<PlayerInternalResponse>(
            `${this.baseUrl}/api/v1/internal/players/${playerId}`,
            this.getServiceHeaders(),
          )
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for getPlayerInternal: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getPlayerInternal failed for ${playerId}`, error);
      return null;
    }
  }

  /**
   * Create wallet for player
   */
  async createWallet(
    playerId: string,
    currency: string,
    walletType: string = 'REAL_MONEY',
  ): Promise<WalletResponse> {
    try {
      this.logger.log(`Creating wallet for player ${playerId} currency ${currency}`);
      const response = await firstValueFrom(
        this.httpService
          .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets`, {
            playerId,
            currency,
            walletType,
          }, this.getServiceHeaders())
          .pipe(
            catchError((error: AxiosError) => {
              this.logger.error(`Failed to create wallet: ${error.message}`);
              throw error;
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`createWallet failed for ${playerId}`, error);
      throw error;
    }
  }

  /**
   * Get wallet by player ID and currency (using new dedicated endpoint)
   */
  async getWalletByPlayerAndCurrency(
    playerId: string,
    currency: string,
    walletType: string = 'REAL_MONEY',
  ): Promise<WalletResponse> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .get<WalletResponse>(
            `${this.baseUrl}/api/v1/wallets/player/${playerId}/currency/${currency}`,
            {
              ...this.getServiceHeaders(),
              params: { walletType },
            },
          )
          .pipe(
            retry({
              count: this.maxRetries,
              delay: (error, retryCount) => {
                this.logger.warn(
                  `Retry ${retryCount}/${this.maxRetries} for getWalletByPlayerAndCurrency: ${error.message}`,
                );
                return timer(this.retryDelayMs * retryCount);
              },
            }),
          ),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`getWalletByPlayerAndCurrency failed for ${playerId}/${currency}`, error);
      throw error;
    }
  }

  /**
   * Lock wallet (for fraud prevention)
   */
  async lockWallet(walletId: string, reason: string, lockedBy?: string): Promise<WalletResponse> {
    try {
      this.logger.warn(`Locking wallet ${walletId}: ${reason}`);
      const response = await firstValueFrom(
        this.httpService
          .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}/lock`, {
            reason,
            lockedBy: lockedBy || 'money-matrix',
          }, this.getServiceHeaders()),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`lockWallet failed for ${walletId}`, error);
      throw error;
    }
  }

  /**
   * Unlock wallet
   */
  async unlockWallet(walletId: string, unlockedBy?: string): Promise<WalletResponse> {
    try {
      this.logger.log(`Unlocking wallet ${walletId}`);
      const response = await firstValueFrom(
        this.httpService
          .post<WalletResponse>(`${this.baseUrl}/api/v1/wallets/${walletId}/unlock`, {
            unlockedBy: unlockedBy || 'money-matrix',
          }, this.getServiceHeaders()),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`unlockWallet failed for ${walletId}`, error);
      throw error;
    }
  }

  /**
   * Check if deposit is allowed (responsible gaming limits)
   */
  async checkDepositLimit(playerId: string, amount: number): Promise<{
    allowed: boolean;
    remainingDaily?: number;
    remainingWeekly?: number;
    remainingMonthly?: number;
    reason?: string;
  }> {
    try {
      const response = await firstValueFrom(
        this.httpService
          .post(`${this.baseUrl}/api/v1/players/${playerId}/check-deposit-limit`, {
            amount,
          }, this.getServiceHeaders()),
      );
      return response.data;
    } catch (error) {
      this.logger.error(`checkDepositLimit failed for ${playerId}`, error);
      throw error;
    }
  }

  /**
   * Verify player's KYC level meets the required level
   * KYC levels hierarchy: none < basic < intermediate < advanced < full
   */
  async verifyKycLevel(
    playerId: string,
    requiredLevel: string,
  ): Promise<{
    verified: boolean;
    currentLevel: string;
    requiredLevel: string;
    reason?: string;
  }> {
    const kycLevelHierarchy: Record<string, number> = {
      none: 0,
      basic: 1,
      intermediate: 2,
      advanced: 3,
      full: 4,
    };

    try {
      const player = await this.getPlayer(playerId);
      const currentLevel = (player.kycLevel || 'none').toLowerCase();
      const required = requiredLevel.toLowerCase();

      const currentLevelValue = kycLevelHierarchy[currentLevel] ?? 0;
      const requiredLevelValue = kycLevelHierarchy[required] ?? 0;

      if (currentLevelValue >= requiredLevelValue) {
        return {
          verified: true,
          currentLevel,
          requiredLevel: required,
        };
      }

      this.logger.warn(
        `KYC verification failed for player ${playerId}: has ${currentLevel}, requires ${required}`,
      );

      return {
        verified: false,
        currentLevel,
        requiredLevel: required,
        reason: `KYC level insufficient. Current: ${currentLevel}, Required: ${required}`,
      };
    } catch (error) {
      this.logger.error(`verifyKycLevel failed for ${playerId}`, error);
      return {
        verified: false,
        currentLevel: 'unknown',
        requiredLevel,
        reason: 'Unable to verify KYC status',
      };
    }
  }

  /**
   * Health check for Gammatrix Core
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await firstValueFrom(
        this.httpService.get(`${this.baseUrl}/api/v1/health`, { timeout: 5000 }),
      );
      return response.status === 200;
    } catch (error) {
      this.logger.warn('Gammatrix Core health check failed');
      return false;
    }
  }
}
