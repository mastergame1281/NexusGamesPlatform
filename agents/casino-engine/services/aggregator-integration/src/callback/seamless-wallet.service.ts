import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';
import { PlayerMappingService } from './player-mapping.service';
import { GscCurrencyService } from '../aggregator/gsc/gsc-currency.service';
import { SessionStoreService } from '../session/session-store.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GscErrorCode, VALID_GSC_ACTIONS } from '../aggregator/gsc/gsc.types';
import { KafkaService } from '../kafka/kafka.service';
import { BettingClient, BetAction, GameType } from '../clients/betting.client';
import {
  BalanceBatchItemDto,
  BalanceBatchResponseDto,
  WithdrawBatchItemDto,
  WithdrawBatchResponseDto,
  DepositBatchItemDto,
  DepositBatchResponseDto,
  TransactionResultDto,
  PushBetDataWagerDto
} from './dto/callback.dto';

export interface WalletClient {
  getBalance(playerId: string, currency: string): Promise<number>;
  debit(playerId: string, amount: number, currency: string, transactionId: string): Promise<void>;
  credit(playerId: string, amount: number, currency: string, transactionId: string): Promise<void>;
}

export interface TransactionClient {
  create(data: CreateTransactionData): Promise<{ id: string }>;
}

export interface CreateTransactionData {
  userId: string;
  type: string;
  amount: number;
  currency: string;
  externalTransactionId: string;
  metadata: Record<string, any>;
}

@Injectable()
export class SeamlessWalletService {
  private readonly logger = new Logger(SeamlessWalletService.name);
  private readonly gammatrixCoreUrl: string;
  private readonly internalApiKey: string;

  // These will be injected via gRPC or direct service calls (optional - HTTP fallback available)
  private walletClient: WalletClient | null = null;
  private transactionClient: TransactionClient | null = null;

  constructor(
    @InjectRepository(GscTransaction)
    private gscTransactionRepository: Repository<GscTransaction>,
    private playerMappingService: PlayerMappingService,
    private currencyService: GscCurrencyService,
    private httpService: HttpService,
    private configService: ConfigService,
    private sessionStoreService: SessionStoreService,
    private kafkaService: KafkaService,
    private bettingClient: BettingClient
  ) {
    this.gammatrixCoreUrl = this.configService.get('GAMMATRIX_CORE_URL', 'http://gammatrix-core.applications.svc.cluster.local:8001');
    this.internalApiKey = this.configService.get('INTERNAL_API_KEY', 'nexusgames-internal-service-key-2024-secure');
  }

  /**
   * Fetch balance from GamMatrix Core using JWT from session or internal API key
   * Returns 0 if auth fails - GSC expects SUCCESS response
   */
  private async fetchWalletBalance(playerId: string, currency: string, memberAccount: string): Promise<number> {
    // Always use internal API key - more reliable than session-based JWT
    // Session JWT can expire, causing 401 errors for active players
    const headers: Record<string, string> = { 'X-Internal-Api-Key': this.internalApiKey };
    this.logger.debug(`Using internal API key for balance lookup: ${memberAccount}`);

    try {
      // Get player wallets from GamMatrix Core
      const response = await firstValueFrom(
        this.httpService.get(`${this.gammatrixCoreUrl}/api/v1/wallets/player/${playerId}`, {
          headers
        })
      );

      const wallets = response.data;
      if (!wallets || !Array.isArray(wallets) || wallets.length === 0) {
        this.logger.warn(`No wallets found for player ${playerId}`);
        return 0;
      }

      // Find wallet matching currency (default to first wallet or MAIN type)
      const wallet = wallets.find((w: any) => w.currency === currency)
        || wallets.find((w: any) => w.walletType === 'MAIN')
        || wallets[0];

      this.logger.debug(`Found wallet for ${playerId}: balance=${wallet.availableBalance} ${wallet.currency}`);

      return wallet.availableBalance || 0;
    } catch (error) {
      this.logger.error(`Failed to fetch wallet balance for ${playerId}: ${error.message}`);

      // If wallet not found (404), return 0 balance - player just has no wallet yet
      if (error.response?.status === 404) {
        this.logger.warn(`No wallet found for player ${playerId}, returning 0 balance`);
        return 0;
      }

      throw error;
    }
  }

  /**
   * Debit wallet via HTTP call to GamMatrix Core
   * Uses internal API key for service-to-service auth
   */
  private async debitWalletHttp(
    playerId: string,
    walletId: string,
    amount: number,
    currency: string,
    transactionId: string,
    metadata: Record<string, any>
  ): Promise<number> {
    try {
      // GSC sends negative amounts for withdrawals, but debit API expects positive amount
      const debitAmount = Math.abs(amount);
      this.logger.log(`Debiting wallet ${walletId} for player ${playerId}: ${debitAmount} ${currency}`);

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.gammatrixCoreUrl}/api/v1/wallets/${walletId}/debit`,
          {
            amount: debitAmount,
            type: 'BET',
            transactionId,
            description: `GSC bet ${transactionId}`,
            metadata
          },
          {
            headers: {
              'X-Internal-Api-Key': this.internalApiKey,
              'Content-Type': 'application/json'
            }
          }
        )
      );

      const wallet = response.data?.wallet;
      this.logger.log(`Wallet debit successful: new balance ${wallet?.availableBalance} ${currency}`);
      return wallet?.availableBalance || 0;
    } catch (error) {
      this.logger.error(`Failed to debit wallet ${walletId}: ${error.message}`, error.response?.data);
      throw error;
    }
  }

  /**
   * Credit wallet via HTTP call to GamMatrix Core
   * Uses internal API key for service-to-service auth
   */
  private async creditWalletHttp(
    playerId: string,
    walletId: string,
    amount: number,
    currency: string,
    transactionId: string,
    transactionType: string,
    metadata: Record<string, any>
  ): Promise<number> {
    try {
      this.logger.log(`Crediting wallet ${walletId} for player ${playerId}: ${amount} ${currency}`);

      const response = await firstValueFrom(
        this.httpService.post(
          `${this.gammatrixCoreUrl}/api/v1/wallets/${walletId}/credit`,
          {
            amount,
            type: transactionType,
            transactionId,
            description: `GSC ${transactionType.toLowerCase()} ${transactionId}`,
            metadata
          },
          {
            headers: {
              'X-Internal-Api-Key': this.internalApiKey,
              'Content-Type': 'application/json'
            }
          }
        )
      );

      const wallet = response.data?.wallet;
      this.logger.log(`Wallet credit successful: new balance ${wallet?.availableBalance} ${currency}`);
      return wallet?.availableBalance || 0;
    } catch (error) {
      this.logger.error(`Failed to credit wallet ${walletId}: ${error.message}`, error.response?.data);
      throw error;
    }
  }

  /**
   * Get wallet ID for player by currency
   */
  private async getWalletId(playerId: string, currency: string, memberAccount: string): Promise<string | null> {
    try {
      // Always use internal API key for callback operations (session tokens may expire)
      // Session-based auth is only reliable during active game sessions
      this.logger.debug(`Using internal API key for wallet lookup: ${memberAccount}`);
      const headers = { 'X-Internal-Api-Key': this.internalApiKey };

      const response = await firstValueFrom(
        this.httpService.get(`${this.gammatrixCoreUrl}/api/v1/wallets/player/${playerId}`, {
          headers
        })
      );

      const wallets = response.data;
      if (!wallets || !Array.isArray(wallets) || wallets.length === 0) {
        return null;
      }

      // Find wallet matching currency
      const wallet = wallets.find((w: any) => w.currency === currency)
        || wallets.find((w: any) => w.walletType === 'REAL_MONEY')
        || wallets[0];

      return wallet?.id || null;
    } catch (error) {
      this.logger.error(`Failed to get wallet ID for ${playerId}: ${error.message}`);
      return null;
    }
  }

  /**
   * Set wallet client (called during module initialization)
   */
  setWalletClient(client: WalletClient): void {
    this.walletClient = client;
  }

  /**
   * Set transaction client (called during module initialization)
   */
  setTransactionClient(client: TransactionClient): void {
    this.transactionClient = client;
  }

  /**
   * Process balance request
   */
  async processBalance(batchItems: BalanceBatchItemDto[], rootCurrency: string): Promise<BalanceBatchResponseDto[]> {
    const results: BalanceBatchResponseDto[] = [];

    for (const item of batchItems) {
      try {
        const currency = item.currency || rootCurrency;

        // Validate currency first - GSC test expects currency error for invalid currencies
        if (!this.currencyService.isSupportedCurrency(currency)) {
          this.logger.warn(`Unsupported currency: ${currency} for ${item.member_account}`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            balance: 0,
            code: GscErrorCode.CURRENCY_NOT_SUPPORTED,
            message: `Currency not supported: ${currency}`
          });
          continue;
        }

        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get balance from wallet service (try HTTP first, then injected client)
        let balance = 0;
        if (this.walletClient) {
          balance = await this.walletClient.getBalance(playerId, internalCurrency);
          this.logger.debug(`Got wallet balance from client for ${playerId}: ${balance} ${internalCurrency}`);
        } else {
          // Try HTTP fetch from GamMatrix Core with JWT from session
          balance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
          this.logger.debug(`Got wallet balance from HTTP for ${playerId}: ${balance} ${internalCurrency}`);
        }

        // Convert to GSC amount using the requested GSC currency (not internal)
        // If GSC sends IDR2, divide by 1000. If GSC sends IDR, return as-is.
        const gscBalance = this.currencyService.toGscAmount(balance, currency);

        this.logger.log(`Balance response for ${item.member_account}: ${gscBalance} (internal: ${balance} ${internalCurrency}, gscCurrency: ${currency})`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          balance: gscBalance,
          code: GscErrorCode.SUCCESS,
          message: ''
        });
      } catch (error) {
        // GSC test expects PLAYER_NOT_FOUND error for invalid members
        this.logger.warn(`Balance error for ${item.member_account}: ${error.message}`);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          balance: 0,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: `Player not found: ${item.member_account}`
        });
      }
    }

    return results;
  }

  /**
   * Process withdraw request (debit)
   * GSC+ API v2.0.5 Section 2.2
   * Now uses unified betting API for atomic bet tracking
   */
  async processWithdraw(batchItems: WithdrawBatchItemDto[], rootCurrency: string): Promise<WithdrawBatchResponseDto[]> {
    const results: WithdrawBatchResponseDto[] = [];

    for (const item of batchItems) {
      try {
        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get wallet ID for operations
        const walletId = await this.getWalletId(playerId, internalCurrency, item.member_account);

        // Get before balance
        let beforeBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        let lastBalance = beforeBalance;

        // Validate all transaction actions first
        const invalidAction = item.transactions.find(tx => !VALID_GSC_ACTIONS.includes(tx.action));
        if (invalidAction) {
          this.logger.warn(`Invalid action: ${invalidAction.action} for member ${item.member_account}`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
            balance: this.currencyService.toGscAmount(beforeBalance, currency),
            code: GscErrorCode.INVALID_ACTION,
            message: `Invalid action: ${invalidAction.action}`
          });
          continue; // Skip to next batch item
        }

        // Check for duplicate transactions first - GSC test expects error code 1003
        const duplicateTx = await this.findDuplicateTransaction(item.transactions);
        if (duplicateTx) {
          this.logger.warn(`Duplicate withdraw transaction: ${duplicateTx.id}`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
            balance: this.currencyService.toGscAmount(beforeBalance, currency),
            code: GscErrorCode.DUPLICATE_TRANSACTION,
            message: `Duplicate transaction: ${duplicateTx.id}`
          });
          continue; // Skip to next batch item
        }

        for (const tx of item.transactions) {
          // Convert amount from GSC to internal
          const internalAmount = this.currencyService.fromGscAmount(tx.amount, currency);

          // Use unified betting API for atomic bet placement
          let betResponse;
          if (walletId) {
            try {
              betResponse = await this.bettingClient.placeBet({
                playerId,
                walletId,
                provider: 'GSC',
                aggregator: 'GSC',
                externalBetId: tx.id,
                externalRoundId: tx.round_id || tx.wager_code,
                externalWagerCode: tx.wager_code,
                action: this.bettingClient.mapGscActionToBetAction(tx.action),
                amount: Math.abs(internalAmount), // GSC sends negative amounts for withdrawals
                currency: internalCurrency,
                gameCode: tx.game_code || 'UNKNOWN',
                gameType: this.bettingClient.mapGscGameType(item.game_type || 'SLOT'),
                productCode: item.product_code,
                wagerStatus: tx.wager_status,
                wagerType: tx.wager_type || 'NORMAL',
                channelCode: tx.channel_code,
                isFreeRound: tx.wager_type === 'FREEROUND',
                providerData: {
                  gsc: tx,
                  memberAccount: item.member_account,
                },
              });
              lastBalance = betResponse.balanceAfter;
              this.logger.log(`Bet placed via unified API: ${betResponse.bet.id}, balance: ${lastBalance}`);
            } catch (betError) {
              this.logger.error(`Unified betting API failed, falling back to direct wallet: ${betError.message}`);
              // Fallback to direct wallet debit if unified API fails
              lastBalance = await this.debitWalletHttp(
                playerId,
                walletId,
                internalAmount,
                internalCurrency,
                tx.id,
                { gsc: tx }
              );
            }
          } else {
            this.logger.warn(`Cannot process bet: no walletId found for player ${playerId}`);
          }

          // Store GSC transaction (provider-specific tracking for reconciliation)
          await this.gscTransactionRepository.save({
            gscTransactionId: tx.id,
            wagerCode: tx.wager_code,
            wagerStatus: tx.wager_status,
            roundId: tx.round_id,
            action: tx.action,
            playerId,
            memberAccount: item.member_account,
            amount: tx.amount,
            betAmount: tx.amount,
            validBetAmount: tx.amount,
            prizeAmount: 0,
            tipAmount: 0,
            currency: currency,
            productCode: item.product_code,
            gameCode: tx.game_code || 'UNKNOWN',
            gameType: item.game_type || 'SLOT',
            wagerType: tx.wager_type || 'NORMAL',
            channelCode: tx.channel_code,
            payload: tx,
            internalTransactionId: betResponse?.bet?.walletTransactionId
          });

          // Kafka event is now published by the unified betting service
        }

        this.logger.log(`Withdraw complete for ${item.member_account}: before=${beforeBalance} after=${lastBalance}`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: this.currencyService.toGscAmount(beforeBalance, internalCurrency),
          balance: this.currencyService.toGscAmount(lastBalance, internalCurrency),
          code: GscErrorCode.SUCCESS,
          message: ''
        });
      } catch (error) {
        this.logger.error(`Withdraw error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: 0,
          balance: 0,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: error.message
        });
      }
    }

    return results;
  }

  /**
   * Process deposit request (credit)
   * GSC+ API v2.0.5 Section 2.3
   * Now uses unified betting API for atomic bet tracking
   */
  async processDeposit(batchItems: DepositBatchItemDto[], rootCurrency: string): Promise<DepositBatchResponseDto[]> {
    const results: DepositBatchResponseDto[] = [];

    for (const item of batchItems) {
      try {
        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get wallet ID for operations
        const walletId = await this.getWalletId(playerId, internalCurrency, item.member_account);

        // Get before balance
        let beforeBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        let lastBalance = beforeBalance;

        // Check for duplicate deposit actions (CANCEL/ROLLBACK/VOID/REFUND/SETTLED)
        for (const tx of item.transactions) {
          const actionUpper = tx.action.toUpperCase();

          // For cancel/rollback/void/refund, the original wager must exist
          if (actionUpper === 'CANCEL' || actionUpper === 'ROLLBACK' || actionUpper === 'VOID' || actionUpper === 'REFUND') {
            const originalWager = await this.gscTransactionRepository.findOne({
              where: { wagerCode: tx.wager_code }
            });

            if (!originalWager) {
              this.logger.warn(`Wager not found for ${actionUpper}: ${tx.wager_code}`);
              results.push({
                member_account: item.member_account,
                product_code: item.product_code,
                before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
                balance: this.currencyService.toGscAmount(beforeBalance, currency),
                code: GscErrorCode.WAGER_NOT_FOUND,
                message: `Wager not found: ${tx.wager_code}`
              });
              continue; // Skip to next batch item - don't process this member's transactions
            }
          }

          // Check if this action has already been processed for the same wager (duplicate)
          // This applies to CANCEL, ROLLBACK, VOID, REFUND, and SETTLED actions
          if (actionUpper === 'CANCEL' || actionUpper === 'ROLLBACK' || actionUpper === 'VOID' ||
              actionUpper === 'REFUND' || actionUpper === 'SETTLED') {
            const existingAction = await this.gscTransactionRepository.findOne({
              where: {
                wagerCode: tx.wager_code,
                action: actionUpper
              }
            });

            if (existingAction) {
              this.logger.warn(`Duplicate ${actionUpper} for wager: ${tx.wager_code}`);
              results.push({
                member_account: item.member_account,
                product_code: item.product_code,
                before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
                balance: this.currencyService.toGscAmount(beforeBalance, currency),
                code: GscErrorCode.DUPLICATE_TRANSACTION,
                message: `Duplicate ${actionUpper}: ${tx.wager_code}`
              });
              continue; // Skip to next batch item
            }
          }
        }

        // If we already added an error result for this member, skip processing
        if (results.some(r => r.member_account === item.member_account && r.code !== GscErrorCode.SUCCESS)) {
          continue;
        }

        for (const tx of item.transactions) {
          // Check for duplicate transaction by transaction ID (idempotency)
          const existing = await this.gscTransactionRepository.findOne({
            where: { gscTransactionId: tx.id }
          });

          if (existing) {
            this.logger.warn(`Duplicate deposit transaction: ${tx.id}`);
            continue;
          }

          // Convert amount from GSC to internal
          const internalAmount = this.currencyService.fromGscAmount(tx.amount, currency);

          // Use unified betting API for atomic win/refund processing
          let betResponse;
          if (walletId) {
            try {
              betResponse = await this.bettingClient.placeBet({
                playerId,
                walletId,
                provider: 'GSC',
                aggregator: 'GSC',
                externalBetId: tx.id,
                externalRoundId: tx.round_id || tx.wager_code,
                externalWagerCode: tx.wager_code,
                action: this.bettingClient.mapGscActionToBetAction(tx.action),
                amount: Math.abs(internalAmount), // GSC sends negative amounts for withdrawals
                currency: internalCurrency,
                gameCode: tx.game_code || 'UNKNOWN',
                gameType: this.bettingClient.mapGscGameType(item.game_type || 'SLOT'),
                productCode: item.product_code,
                wagerStatus: tx.wager_status,
                wagerType: tx.wager_type || 'NORMAL',
                channelCode: tx.channel_code,
                isFreeRound: tx.wager_type === 'FREEROUND',
                providerData: {
                  gsc: tx,
                  memberAccount: item.member_account,
                  betAmount: tx.bet_amount,
                  validBetAmount: tx.valid_bet_amount,
                  prizeAmount: tx.prize_amount,
                  tipAmount: tx.tip_amount,
                },
              });
              lastBalance = betResponse.balanceAfter;
              this.logger.log(`Win/refund processed via unified API: ${betResponse.bet.id}, balance: ${lastBalance}`);
            } catch (betError) {
              this.logger.error(`Unified betting API failed, falling back to direct wallet: ${betError.message}`);
              // Fallback to direct wallet credit if unified API fails
              lastBalance = await this.creditWalletHttp(
                playerId,
                walletId,
                internalAmount,
                internalCurrency,
                tx.id,
                this.mapActionToTransactionType(tx.action),
                { gsc: tx }
              );
            }
          } else {
            this.logger.warn(`Cannot process win/refund: no walletId found for player ${playerId}`);
          }

          // Store GSC transaction (provider-specific tracking for reconciliation)
          await this.gscTransactionRepository.save({
            gscTransactionId: tx.id,
            wagerCode: tx.wager_code,
            wagerStatus: tx.wager_status,
            roundId: tx.round_id,
            action: tx.action,
            playerId,
            memberAccount: item.member_account,
            amount: tx.amount,
            betAmount: tx.bet_amount || 0,
            validBetAmount: tx.valid_bet_amount || 0,
            prizeAmount: tx.prize_amount || 0,
            tipAmount: tx.tip_amount || 0,
            currency: currency,
            productCode: item.product_code,
            gameCode: tx.game_code || 'UNKNOWN',
            gameType: item.game_type || 'SLOT',
            wagerType: tx.wager_type || 'NORMAL',
            channelCode: tx.channel_code,
            payload: tx,
            settledAt: tx.wager_status === 'SETTLED' ? new Date() : null,
            internalTransactionId: betResponse?.bet?.walletTransactionId
          });

          // Kafka events are now published by the unified betting service
        }

        this.logger.log(`Deposit complete for ${item.member_account}: before=${beforeBalance} after=${lastBalance}`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: this.currencyService.toGscAmount(beforeBalance, internalCurrency),
          balance: this.currencyService.toGscAmount(lastBalance, internalCurrency),
          code: GscErrorCode.SUCCESS,
          message: ''
        });
      } catch (error) {
        this.logger.error(`Deposit error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: 0,
          balance: 0,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: error.message
        });
      }
    }

    return results;
  }

  /**
   * Process push bet data (no balance change, just record)
   * GSC+ API v2.0.5 Section 2.4
   */
  async processPushBetData(wagers: PushBetDataWagerDto[]): Promise<{ code: number; message: string }> {
    for (const wager of wagers) {
      try {
        // Validate member exists - GSC expects error 1000 for invalid members
        let playerId: string;
        try {
          playerId = await this.playerMappingService.getPlayerId(wager.member_account);
        } catch (error) {
          // Player mapping not found - return error 1000 (Member Not Exists)
          this.logger.warn(`Player mapping not found for ${wager.member_account}`);
          return { code: GscErrorCode.PLAYER_NOT_FOUND, message: `Member not found: ${wager.member_account}` };
        }

        // Check if we already have this wager
        const existing = await this.gscTransactionRepository.findOne({
          where: { wagerCode: wager.wager_code }
        });

        if (existing) {
          // Update existing record
          await this.gscTransactionRepository.update(existing.id, {
            wagerStatus: wager.wager_status,
            betAmount: wager.bet_amount,
            validBetAmount: wager.valid_bet_amount,
            prizeAmount: wager.prize_amount,
            tipAmount: wager.tip_amount || 0,
            settledAt: wager.settled_at ? new Date(wager.settled_at) : null
          });
        } else {
          // Create new record
          await this.gscTransactionRepository.save({
            gscTransactionId: `pushbetdata_${wager.wager_code}`,
            wagerCode: wager.wager_code,
            wagerStatus: wager.wager_status,
            roundId: wager.round_id,
            action: 'pushbetdata',
            playerId,
            memberAccount: wager.member_account,
            amount: wager.bet_amount,
            betAmount: wager.bet_amount,
            validBetAmount: wager.valid_bet_amount,
            prizeAmount: wager.prize_amount,
            tipAmount: wager.tip_amount || 0,
            currency: wager.currency,
            productCode: wager.product_code,
            gameCode: wager.game_code,
            gameType: wager.game_type || 'SLOT',
            wagerType: wager.wager_type || 'NORMAL',
            channelCode: wager.channel_code,
            settledAt: wager.settled_at ? new Date(wager.settled_at) : null,
            payload: wager.payload
          });
        }

        // Publish Kafka events for wagering contribution tracking and analytics
        await this.publishBettingEvents(wager, playerId);
      } catch (error) {
        this.logger.error(`Push bet data error for wager ${wager.wager_code}`, error);
        return { code: GscErrorCode.INTERNAL_ERROR, message: error.message };
      }
    }
    return { code: GscErrorCode.SUCCESS, message: '' };
  }

  /**
   * Publish betting events to Kafka for bonus wagering tracking and analytics
   */
  private async publishBettingEvents(wager: PushBetDataWagerDto, playerId: string): Promise<void> {
    try {
      const provider = 'GSC'; // GSC aggregator

      // Publish BET_PLACED event when wager starts (RUNNING status or first SETTLED)
      if (wager.wager_status === 'RUNNING' || wager.bet_amount > 0) {
        await this.kafkaService.publishBetPlaced({
          playerId,
          memberAccount: wager.member_account,
          wagerCode: wager.wager_code,
          roundId: wager.round_id || wager.wager_code,
          betAmount: wager.bet_amount,
          currency: wager.currency || 'USD',
          gameCode: wager.game_code || 'UNKNOWN',
          gameType: wager.game_type || 'SLOT',
          productCode: wager.product_code || 0,
          provider,
        });
        this.logger.debug(`Published BET_PLACED event for wager ${wager.wager_code}`);
      }

      // Publish ROUND_COMPLETED event when wager is settled
      if (wager.wager_status === 'SETTLED' && wager.settled_at) {
        const winAmount = (wager.prize_amount || 0) + (wager.tip_amount || 0);
        const netResult = winAmount - wager.bet_amount;

        await this.kafkaService.publishRoundCompleted({
          playerId,
          memberAccount: wager.member_account,
          wagerCode: wager.wager_code,
          roundId: wager.round_id || wager.wager_code,
          betAmount: wager.bet_amount,
          validBetAmount: wager.valid_bet_amount,
          prizeAmount: wager.prize_amount || 0,
          tipAmount: wager.tip_amount || 0,
          currency: wager.currency || 'USD',
          gameCode: wager.game_code || 'UNKNOWN',
          gameType: wager.game_type || 'SLOT',
          productCode: wager.product_code || 0,
          provider,
          winAmount,
          netResult,
        });
        this.logger.debug(`Published ROUND_COMPLETED event for wager ${wager.wager_code} (net: ${netResult})`);
      }
    } catch (error) {
      // Don't fail the whole operation if Kafka publish fails
      this.logger.warn(`Failed to publish Kafka events for wager ${wager.wager_code}: ${error.message}`);
    }
  }

  /**
   * Map GSC action to internal transaction type
   */
  private mapActionToTransactionType(action: string): string {
    const mapping: Record<string, string> = {
      'bet': 'BET',
      'settled': 'WIN',
      'rollback': 'REFUND',
      'tip': 'TIP',
      'bonus': 'BONUS',
      'jackpot': 'JACKPOT',
      'wbet': 'MANUAL_PAYOUT'
    };

    return mapping[action] || 'OTHER';
  }

  /**
   * Check if any transaction in the list already exists (duplicate)
   */
  private async findDuplicateTransaction(transactions: { id: string }[]): Promise<{ id: string } | null> {
    for (const tx of transactions) {
      const existing = await this.gscTransactionRepository.findOne({
        where: { gscTransactionId: tx.id }
      });
      if (existing) {
        return tx;
      }
    }
    return null;
  }
}

