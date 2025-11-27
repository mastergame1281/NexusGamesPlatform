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
import { GscErrorCode } from '../aggregator/gsc/gsc.types';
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

  // These will be injected via gRPC or direct service calls
  private walletClient: WalletClient | null = null;
  private transactionClient: TransactionClient | null = null;

  constructor(
    @InjectRepository(GscTransaction)
    private gscTransactionRepository: Repository<GscTransaction>,
    private playerMappingService: PlayerMappingService,
    private currencyService: GscCurrencyService,
    private httpService: HttpService,
    private configService: ConfigService,
    private sessionStoreService: SessionStoreService
  ) {
    this.gammatrixCoreUrl = this.configService.get('GAMMATRIX_CORE_URL', 'http://gammatrix-core.applications.svc.cluster.local:8001');
  }

  /**
   * Fetch balance from GamMatrix Core using JWT from session
   * Returns 0 if session not found or auth fails - GSC expects SUCCESS response
   */
  private async fetchWalletBalance(playerId: string, currency: string, memberAccount: string): Promise<number> {
    try {
      // Get session to retrieve JWT
      const session = await this.sessionStoreService.getSessionByMemberAccount(memberAccount);

      if (!session || !session.authToken) {
        // No session found - this happens when GSC calls balance before game launch completes
        // or session expired. Return 0 balance - GSC still expects SUCCESS response
        this.logger.warn(`No session or JWT found for member ${memberAccount}, returning 0 balance`);
        return 0;
      }

      // Get player wallets from GamMatrix Core with JWT
      // Note: GamMatrix Core has global prefix /api/v1
      const response = await firstValueFrom(
        this.httpService.get(`${this.gammatrixCoreUrl}/api/v1/wallets/player/${playerId}`, {
          headers: {
            'Authorization': session.authToken
          }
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

      // Extend session TTL on successful use
      await this.sessionStoreService.extendSession(session.sessionId, memberAccount);

      return wallet.availableBalance || 0;
    } catch (error) {
      this.logger.error(`Failed to fetch wallet balance for ${playerId}: ${error.message}`);

      // If JWT expired or invalid (401), return 0 balance and log warning
      // This allows the game to load - player can still play with 0 balance
      if (error.response?.status === 401) {
        this.logger.warn(`JWT auth failed for player ${playerId}, returning 0 balance`);
        return 0;
      }

      // If wallet not found (404), return 0 balance - player just has no wallet yet
      if (error.response?.status === 404) {
        this.logger.warn(`No wallet found for player ${playerId}, returning 0 balance`);
        return 0;
      }

      throw error;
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
        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const currency = item.currency || rootCurrency;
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

        // Convert to GSC amount
        const gscBalance = this.currencyService.toGscAmount(balance, internalCurrency);

        this.logger.log(`Balance response for ${item.member_account}: ${gscBalance} (internal: ${balance} ${internalCurrency})`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          balance: gscBalance,
          code: GscErrorCode.SUCCESS,
          message: ''
        });
      } catch (error) {
        // GSC expects SUCCESS response even for unknown players
        // Return 0 balance with SUCCESS to allow game to proceed
        this.logger.warn(`Balance error for ${item.member_account}: ${error.message} - returning 0 balance with SUCCESS`);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          balance: 0,
          code: GscErrorCode.SUCCESS,
          message: ''
        });
      }
    }

    return results;
  }

  /**
   * Process withdraw request (debit)
   */
  async processWithdraw(batchItems: WithdrawBatchItemDto[], rootCurrency: string): Promise<WithdrawBatchResponseDto[]> {
    const results: WithdrawBatchResponseDto[] = [];

    for (const item of batchItems) {
      try {
        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get before balance (use HTTP if no client injected)
        let beforeBalance = 0;
        if (this.walletClient) {
          beforeBalance = await this.walletClient.getBalance(playerId, internalCurrency);
        } else {
          beforeBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        }

        const transactionResults: TransactionResultDto[] = [];

        for (const tx of item.transactions) {
          try {
            // Convert amount from GSC to internal
            const internalAmount = this.currencyService.fromGscAmount(tx.amount, currency);

            // Create transaction record
            let internalTxId: string | undefined;
            if (this.transactionClient) {
              const transaction = await this.transactionClient.create({
                userId: playerId,
                type: this.mapActionToTransactionType(tx.action),
                amount: internalAmount,
                currency: internalCurrency,
                externalTransactionId: tx.id,
                metadata: {
                  gsc: {
                    wagerCode: tx.wager_code,
                    wagerStatus: tx.wager_status,
                    roundId: tx.round_id,
                    gameCode: tx.game_code,
                    productCode: item.product_code,
                    channelCode: tx.channel_code,
                    wagerType: tx.wager_type
                  }
                }
              });
              internalTxId = transaction.id;
            }

            // Debit wallet
            if (this.walletClient) {
              await this.walletClient.debit(playerId, internalAmount, internalCurrency, internalTxId || tx.id);
            }

            // Store GSC transaction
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
              currency: item.currency,
              productCode: item.product_code,
              gameCode: tx.game_code,
              gameType: 'SLOT', // Will be determined from game catalog
              wagerType: tx.wager_type,
              channelCode: tx.channel_code,
              payload: tx,
              internalTransactionId: internalTxId
            });

            transactionResults.push({
              id: tx.id,
              code: GscErrorCode.SUCCESS,
              message: 'Success'
            });
          } catch (txError) {
            this.logger.error(`Withdraw transaction error: ${tx.id}`, txError);
            transactionResults.push({
              id: tx.id,
              code: GscErrorCode.INTERNAL_ERROR,
              message: txError.message
            });
          }
        }

        // Get after balance (use HTTP if no client injected)
        let afterBalance = 0;
        if (this.walletClient) {
          afterBalance = await this.walletClient.getBalance(playerId, internalCurrency);
        } else {
          afterBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        }

        results.push({
          member_account: item.member_account,
          code: GscErrorCode.SUCCESS,
          message: 'Success',
          before_balance: this.currencyService.toGscAmount(beforeBalance, internalCurrency),
          balance: this.currencyService.toGscAmount(afterBalance, internalCurrency),
          transaction_results: transactionResults
        });
      } catch (error) {
        this.logger.error(`Withdraw error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: error.message,
          before_balance: 0,
          balance: 0,
          transaction_results: []
        });
      }
    }

    return results;
  }

  /**
   * Process deposit request (credit)
   */
  async processDeposit(batchItems: DepositBatchItemDto[], rootCurrency: string): Promise<DepositBatchResponseDto[]> {
    const results: DepositBatchResponseDto[] = [];

    for (const item of batchItems) {
      try {
        const playerId = await this.playerMappingService.getPlayerId(item.member_account);
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get before balance (use HTTP if no client injected)
        let beforeBalance = 0;
        if (this.walletClient) {
          beforeBalance = await this.walletClient.getBalance(playerId, internalCurrency);
        } else {
          beforeBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        }

        const transactionResults: TransactionResultDto[] = [];

        for (const tx of item.transactions) {
          try {
            // Convert amount from GSC to internal
            const internalAmount = this.currencyService.fromGscAmount(tx.amount, currency);

            // Create transaction record
            let internalTxId: string | undefined;
            if (this.transactionClient) {
              const transaction = await this.transactionClient.create({
                userId: playerId,
                type: this.mapActionToTransactionType(tx.action),
                amount: internalAmount,
                currency: internalCurrency,
                externalTransactionId: tx.id,
                metadata: {
                  gsc: {
                    wagerCode: tx.wager_code,
                    wagerStatus: tx.wager_status,
                    roundId: tx.round_id,
                    gameCode: tx.game_code,
                    productCode: item.product_code,
                    channelCode: tx.channel_code,
                    wagerType: tx.wager_type,
                    betAmount: tx.bet_amount,
                    validBetAmount: tx.valid_bet_amount,
                    prizeAmount: tx.prize_amount,
                    tipAmount: tx.tip_amount
                  }
                }
              });
              internalTxId = transaction.id;
            }

            // Credit wallet
            if (this.walletClient) {
              await this.walletClient.credit(playerId, internalAmount, internalCurrency, internalTxId || tx.id);
            }

            // Store GSC transaction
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
              currency: item.currency,
              productCode: item.product_code,
              gameCode: tx.game_code,
              gameType: 'SLOT',
              wagerType: tx.wager_type,
              channelCode: tx.channel_code,
              payload: tx,
              settledAt: tx.wager_status === 'SETTLED' ? new Date() : null,
              internalTransactionId: internalTxId
            });

            transactionResults.push({
              id: tx.id,
              code: GscErrorCode.SUCCESS,
              message: 'Success'
            });
          } catch (txError) {
            this.logger.error(`Deposit transaction error: ${tx.id}`, txError);
            transactionResults.push({
              id: tx.id,
              code: GscErrorCode.INTERNAL_ERROR,
              message: txError.message
            });
          }
        }

        // Get after balance (use HTTP if no client injected)
        let afterBalance = 0;
        if (this.walletClient) {
          afterBalance = await this.walletClient.getBalance(playerId, internalCurrency);
        } else {
          afterBalance = await this.fetchWalletBalance(playerId, internalCurrency, item.member_account);
        }

        results.push({
          member_account: item.member_account,
          code: GscErrorCode.SUCCESS,
          message: 'Success',
          before_balance: this.currencyService.toGscAmount(beforeBalance, internalCurrency),
          balance: this.currencyService.toGscAmount(afterBalance, internalCurrency),
          transaction_results: transactionResults
        });
      } catch (error) {
        this.logger.error(`Deposit error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: error.message,
          before_balance: 0,
          balance: 0,
          transaction_results: []
        });
      }
    }

    return results;
  }

  /**
   * Process push bet data (no balance change, just record)
   */
  async processPushBetData(wagers: PushBetDataWagerDto[]): Promise<void> {
    for (const wager of wagers) {
      try {
        // Try to get player ID, but don't fail if not found - just use member_account
        let playerId: string;
        try {
          playerId = await this.playerMappingService.getPlayerId(wager.member_account);
        } catch (error) {
          // Player mapping not found - use member_account as fallback identifier
          this.logger.warn(`Player mapping not found for ${wager.member_account}, using as identifier`);
          playerId = wager.member_account;
        }

        // Check if we already have this wager
        const existing = await this.gscTransactionRepository.findOne({
          where: { wagerCode: wager.code }
        });

        if (existing) {
          // Update existing record
          await this.gscTransactionRepository.update(existing.id, {
            wagerStatus: wager.status,
            betAmount: wager.bet_amount,
            validBetAmount: wager.valid_bet_amount,
            prizeAmount: wager.prize_amount,
            tipAmount: wager.tip_amount,
            settledAt: wager.settled_at ? new Date(wager.settled_at * 1000) : null
          });
        } else {
          // Create new record
          await this.gscTransactionRepository.save({
            gscTransactionId: `pushbetdata_${wager.code}`,
            wagerCode: wager.code,
            wagerStatus: wager.status,
            roundId: wager.round_id,
            action: 'pushbetdata',
            playerId,
            memberAccount: wager.member_account,
            amount: wager.bet_amount,
            betAmount: wager.bet_amount,
            validBetAmount: wager.valid_bet_amount,
            prizeAmount: wager.prize_amount,
            tipAmount: wager.tip_amount,
            currency: wager.currency,
            productCode: wager.product_code,
            gameCode: wager.game_code,
            gameType: wager.game_type,
            wagerType: 'NORMAL',
            settledAt: wager.settled_at ? new Date(wager.settled_at * 1000) : null
          });
        }

        // TODO: Trigger wagering contribution tracking for bonuses
      } catch (error) {
        this.logger.error(`Push bet data error for wager ${wager.code}`, error);
      }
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
}
