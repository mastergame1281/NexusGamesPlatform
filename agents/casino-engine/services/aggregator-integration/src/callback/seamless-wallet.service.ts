import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlayerMappingService } from './player-mapping.service';
import { GscCurrencyService } from '../aggregator/gsc/gsc-currency.service';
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

  // These will be injected via gRPC or direct service calls
  private walletClient: WalletClient | null = null;
  private transactionClient: TransactionClient | null = null;

  constructor(
    @InjectRepository(GscTransaction)
    private gscTransactionRepository: Repository<GscTransaction>,
    private playerMappingService: PlayerMappingService,
    private currencyService: GscCurrencyService
  ) {}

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

        // Get balance from wallet service
        let balance = 0;
        if (this.walletClient) {
          balance = await this.walletClient.getBalance(playerId, internalCurrency);
        }

        // Convert to GSC amount
        const gscBalance = this.currencyService.toGscAmount(balance, internalCurrency);

        results.push({
          member_account: item.member_account,
          code: GscErrorCode.SUCCESS,
          message: 'Success',
          balance: gscBalance
        });
      } catch (error) {
        this.logger.error(`Balance error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          code: GscErrorCode.PLAYER_NOT_FOUND,
          message: error.message,
          balance: 0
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

        // Get before balance
        let beforeBalance = 0;
        if (this.walletClient) {
          beforeBalance = await this.walletClient.getBalance(playerId, internalCurrency);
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

        // Get after balance
        let afterBalance = 0;
        if (this.walletClient) {
          afterBalance = await this.walletClient.getBalance(playerId, internalCurrency);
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

        // Get before balance
        let beforeBalance = 0;
        if (this.walletClient) {
          beforeBalance = await this.walletClient.getBalance(playerId, internalCurrency);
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

        // Get after balance
        let afterBalance = 0;
        if (this.walletClient) {
          afterBalance = await this.walletClient.getBalance(playerId, internalCurrency);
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
        const playerId = await this.playerMappingService.getPlayerId(wager.member_account);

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
