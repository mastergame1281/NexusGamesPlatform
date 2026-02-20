import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PlayerMappingService } from './player-mapping.service';
import { GscCurrencyService } from '../aggregator/gsc/gsc-currency.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { GscErrorCode } from '../aggregator/gsc/gsc.types';
import { KafkaService } from '../kafka/kafka.service';
import { BettingClient } from '../clients/betting.client';
import { GscWalletClient } from '../clients/gsc-wallet.client';
import { GscTransactionValidator } from './gsc-transaction.validator';
import { BonusEngineClient } from '../clients/bonus-engine.client';
import { WalletLockService } from './wallet-lock.service';
import {
  BalanceBatchItemDto,
  BalanceBatchResponseDto,
  WithdrawBatchItemDto,
  WithdrawBatchResponseDto,
  DepositBatchItemDto,
  DepositBatchResponseDto,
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

  // These will be injected via gRPC or direct service calls (optional - HTTP fallback available)
  private walletClient: WalletClient | null = null;
  private transactionClient: TransactionClient | null = null;

  constructor(
    @InjectRepository(GscTransaction)
    private readonly gscTransactionRepository: Repository<GscTransaction>,
    private readonly playerMappingService: PlayerMappingService,
    private readonly currencyService: GscCurrencyService,
    private readonly kafkaService: KafkaService,
    private readonly bettingClient: BettingClient,
    private readonly gscWalletClient: GscWalletClient,
    private readonly transactionValidator: GscTransactionValidator,
    private readonly walletLockService: WalletLockService,
    @Optional() private readonly bonusEngineClient?: BonusEngineClient,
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

        // Get real wallet balance (ensure it's a number to avoid string concatenation)
        let balance = 0;
        if (this.walletClient) {
          balance = Number(await this.walletClient.getBalance(playerId, internalCurrency)) || 0;
          this.logger.debug(`Got wallet balance from client for ${playerId}: ${balance} ${internalCurrency}`);
        } else {
          balance = Number(await this.gscWalletClient.getBalance(playerId, internalCurrency)) || 0;
          this.logger.debug(`Got wallet balance from HTTP for ${playerId}: ${balance} ${internalCurrency}`);
        }

        // Get bonus balance and add to total
        const tenantId = await this.playerMappingService.getTenantId(item.member_account);
        if (this.bonusEngineClient && tenantId) {
          const bonusData = await this.bonusEngineClient.getActiveBonusBalance(playerId, tenantId);
          if (bonusData?.bonusBalance) {
            this.logger.debug(`Adding bonus balance for ${playerId}: ${bonusData.bonusBalance} ${internalCurrency}`);
            balance += Number(bonusData.bonusBalance);
          }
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
        const isPlayerNotFound = error.message?.includes('Player not found') || error.message?.includes('not found');
        this.logger.warn(`Balance error for ${item.member_account}: ${error.message}`);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          balance: 0,
          code: isPlayerNotFound ? GscErrorCode.PLAYER_NOT_FOUND : GscErrorCode.INTERNAL_ERROR,
          message: isPlayerNotFound ? `Player not found: ${item.member_account}` : error.message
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

        // Acquire per-player distributed lock to prevent concurrent wallet mutations
        const lockValue = await this.walletLockService.acquire(playerId);
        if (!lockValue) {
          this.logger.error(`Could not acquire wallet lock for player ${playerId}, rejecting withdraw`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: 0,
            balance: 0,
            code: GscErrorCode.INTERNAL_ERROR,
            message: 'Concurrent operation in progress, please retry'
          });
          continue;
        }

        try {
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get wallet ID for operations
        const walletId = await this.gscWalletClient.getWalletId(playerId, internalCurrency);

        // Get before balance (used for validation and early-exit responses only;
        // the authoritative balance snapshots come from inside the pessimistic_write lock
        // via betResponse.balanceBefore/balanceAfter to prevent balance chain breaks)
        let beforeBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
        let lastBalance = beforeBalance;
        // Track the lock-authoritative balance from the first bet operation
        let lockBeforeBalance: number | null = null;

        // Validate all transaction actions first
        const actionValidation = this.transactionValidator.validateActions(item.transactions);
        if (!actionValidation.valid) {
          this.logger.warn(`Invalid action for member ${item.member_account}: ${actionValidation.errorMessage}`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
            balance: this.currencyService.toGscAmount(beforeBalance, currency),
            code: actionValidation.errorCode!,
            message: actionValidation.errorMessage!
          });
          continue;
        }

        // Check for duplicate transactions first - GSC test expects error code 1003
        const duplicateValidation = await this.transactionValidator.findDuplicateById(item.transactions);
        if (!duplicateValidation.valid) {
          this.logger.warn(`Duplicate withdraw transaction: ${duplicateValidation.errorMessage}`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
            balance: this.currencyService.toGscAmount(beforeBalance, currency),
            code: duplicateValidation.errorCode!,
            message: duplicateValidation.errorMessage!
          });
          continue;
        }

        // Get tenant ID for bonus operations (needed for balance check)
        const tenantId = await this.playerMappingService.getTenantId(item.member_account);

        // Calculate total withdraw amount and check for insufficient balance
        const totalWithdrawAmount = item.transactions
          .filter(tx => tx.action === 'BET' || tx.action === 'TIP')
          .reduce((sum, tx) => sum + Math.abs(this.currencyService.fromGscAmount(tx.amount, currency)), 0);

        // Get combined balance (real + bonus) for insufficient balance check
        let availableBalance = Number(beforeBalance);
        if (this.bonusEngineClient && tenantId) {
          const bonusData = await this.bonusEngineClient.getActiveBonusBalance(playerId, tenantId);
          if (bonusData?.bonusBalance) {
            availableBalance += Number(bonusData.bonusBalance);
          }
        }

        if (availableBalance < totalWithdrawAmount) {
          this.logger.warn(
            `Insufficient balance for ${item.member_account}: ` +
            `realBalance=${beforeBalance}, bonusBalance=${availableBalance - beforeBalance}, total=${availableBalance}, required=${totalWithdrawAmount}`
          );
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
            balance: this.currencyService.toGscAmount(beforeBalance, currency),
            code: GscErrorCode.INSUFFICIENT_BALANCE,
            message: 'Insufficient balance'
          });
          continue;
        }

        for (const tx of item.transactions) {
          // Convert amount from GSC to internal
          const internalAmount = this.currencyService.fromGscAmount(tx.amount, currency);

          // Use unified betting API for atomic bet placement
          let betResponse;
          let bonusConsumeResult;

          // For BET actions, consume bonus first (if bonus engine is available)
          if (tx.action.toUpperCase() === 'BET' && this.bonusEngineClient && tenantId) {
            bonusConsumeResult = await this.bonusEngineClient.consumeBonus({
              playerId,
              tenantId,
              amount: Math.abs(internalAmount),
              gameCode: tx.game_code || 'UNKNOWN',
              gameType: item.game_type,
              betId: tx.id,
              currency: internalCurrency,
            });

            this.logger.log(
              `Bonus consumed for bet ${tx.id}: bonusDeducted=${bonusConsumeResult.bonusDeducted}, ` +
              `realMoneyNeeded=${bonusConsumeResult.realMoneyNeeded}, bonusBalanceAfter=${bonusConsumeResult.bonusBalanceAfter}`
            );

            // Only debit real wallet for remaining amount
            if (bonusConsumeResult.realMoneyNeeded > 0 && walletId) {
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
                  amount: bonusConsumeResult.realMoneyNeeded, // Use remaining amount, not full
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
                    bonusDeducted: bonusConsumeResult.bonusDeducted,
                    playerBonusId: bonusConsumeResult.playerBonusId,
                  },
                });
                if (lockBeforeBalance === null) lockBeforeBalance = betResponse.balanceBefore;
                lastBalance = betResponse.balanceAfter;
                this.logger.log(`Bet placed via unified API: ${betResponse.bet.id}, realBalance: ${lastBalance}`);
              } catch (betError) {
                this.logger.error(`Unified betting API failed, falling back to direct wallet: ${betError.message}`);
                // Fallback to direct wallet debit if unified API fails
                try {
                  const debitResult = await this.gscWalletClient.debit(
                    walletId,
                    bonusConsumeResult.realMoneyNeeded,
                    tx.id,
                    { gsc: tx, bonusDeducted: bonusConsumeResult.bonusDeducted }
                  );
                  if (!debitResult.success) {
                    throw new Error(`Wallet debit failed for tx ${tx.id}: ${debitResult.error || 'unknown error'}`);
                  }
                  lastBalance = debitResult.balance;
                } catch (debitError) {
                  // Both placeBet and fallback debit failed - reverse the bonus consumption
                  if (bonusConsumeResult.bonusDeducted > 0) {
                    this.logger.error(
                      `CRITICAL: Bet placement AND fallback debit both failed for tx ${tx.id}. ` +
                      `Reversing bonus consumption: bonusDeducted=${bonusConsumeResult.bonusDeducted}, ` +
                      `playerBonusId=${bonusConsumeResult.playerBonusId}`
                    );
                    try {
                      await this.bonusEngineClient!.reverseConsumption({
                        playerId,
                        tenantId: tenantId!,
                        betId: tx.id,
                        bonusDeducted: bonusConsumeResult.bonusDeducted,
                        playerBonusId: bonusConsumeResult.playerBonusId,
                        reason: `Bet placement failed: ${debitError.message}`,
                      });
                      this.logger.log(`Bonus consumption reversed for tx ${tx.id}`);
                    } catch (reverseError) {
                      this.logger.error(
                        `CRITICAL: Failed to reverse bonus consumption for tx ${tx.id}. ` +
                        `Manual reconciliation required. bonusDeducted=${bonusConsumeResult.bonusDeducted}, ` +
                        `playerBonusId=${bonusConsumeResult.playerBonusId}, ` +
                        `reverseError=${reverseError.message}`
                      );
                    }
                  }
                  throw debitError;
                }
              }
            } else if (bonusConsumeResult.realMoneyNeeded === 0) {
              // Bet fully covered by bonus - still create bet record with amount=0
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
                    amount: 0, // Zero real money - fully bonus-covered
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
                      bonusDeducted: bonusConsumeResult.bonusDeducted,
                      playerBonusId: bonusConsumeResult.playerBonusId,
                      isBonusCoveredBet: true,
                    },
                  });
                  this.logger.log(`Bonus-covered bet record created: ${betResponse.bet.id}`);
                } catch (betError) {
                  this.logger.error(`Failed to create bonus-covered bet record: ${betError.message}`);
                }
              }
              lastBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
              if (lockBeforeBalance === null) lockBeforeBalance = lastBalance;
              this.logger.log(`Bet ${tx.id} fully covered by bonus, realBalance: ${lastBalance}`);

              // Kafka BET_PLACED event is published in the common path after GscTransaction save
            }

            // Add bonus balance back to total for response (ensure numeric addition)
            lastBalance = Number(lastBalance) + Number(bonusConsumeResult.bonusBalanceAfter);
          } else {
            // Non-BET actions or no tenant - use existing flow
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
                if (lockBeforeBalance === null) lockBeforeBalance = betResponse.balanceBefore;
                lastBalance = betResponse.balanceAfter;
                this.logger.log(`Bet placed via unified API: ${betResponse.bet.id}, balance: ${lastBalance}`);
              } catch (betError) {
                this.logger.error(`Unified betting API failed, falling back to direct wallet: ${betError.message}`);
                // Fallback to direct wallet debit if unified API fails
                const debitResult = await this.gscWalletClient.debit(
                  walletId,
                  Math.abs(internalAmount),
                  tx.id,
                  { gsc: tx }
                );
                if (!debitResult.success) {
                  throw new Error(`Wallet debit failed for tx ${tx.id}: ${debitResult.error || 'unknown error'}`);
                }
                lastBalance = debitResult.balance;
              }
            } else {
              this.logger.error(`Cannot process bet: no walletId found for player ${playerId}, currency ${internalCurrency}`);
              results.push({
                member_account: item.member_account,
                product_code: item.product_code,
                before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
                balance: this.currencyService.toGscAmount(beforeBalance, currency),
                code: GscErrorCode.INTERNAL_ERROR,
                message: `Wallet not found for player ${playerId}`
              });
              continue;
            }
          }

          // Store GSC transaction (provider-specific tracking for reconciliation)
          try {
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
              internalTransactionId: betResponse?.bet?.walletTransactionId,
              bonusDeducted: bonusConsumeResult?.bonusDeducted,
              playerBonusId: bonusConsumeResult?.playerBonusId,
              reconciled: false,
            });
          } catch (saveError) {
            this.logger.error(`Failed to save GscTransaction for tx ${tx.id}: ${saveError.message}. Manual reconciliation required.`);
          }

          // Publish BET_PLACED Kafka event for monitoring and analytics
          await this.kafkaService.publishBetPlaced({
            playerId,
            memberAccount: item.member_account,
            wagerCode: tx.wager_code,
            roundId: tx.round_id || tx.wager_code,
            betAmount: Math.abs(internalAmount),
            currency: internalCurrency,
            gameCode: tx.game_code || 'UNKNOWN',
            gameType: item.game_type || 'SLOT',
            productCode: item.product_code,
            provider: 'GSC',
          });
        }

        // Use lock-authoritative beforeBalance when available to prevent balance chain breaks
        const reportedBeforeBalance = lockBeforeBalance !== null ? lockBeforeBalance : beforeBalance;
        this.logger.log(`Withdraw complete for ${item.member_account}: before=${reportedBeforeBalance} after=${lastBalance}`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: this.currencyService.toGscAmount(reportedBeforeBalance, currency),
          balance: this.currencyService.toGscAmount(lastBalance, currency),
          code: GscErrorCode.SUCCESS,
          message: ''
        });
        } finally {
          await this.walletLockService.release(playerId, lockValue);
        }
      } catch (error) {
        const isPlayerNotFound = error.message?.includes('Player not found') || error.message?.includes('not found');
        this.logger.error(`Withdraw error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: 0,
          balance: 0,
          code: isPlayerNotFound ? GscErrorCode.PLAYER_NOT_FOUND : GscErrorCode.INTERNAL_ERROR,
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

        // Acquire per-player distributed lock to prevent concurrent wallet mutations
        const lockValue = await this.walletLockService.acquire(playerId);
        if (!lockValue) {
          this.logger.error(`Could not acquire wallet lock for player ${playerId}, rejecting deposit`);
          results.push({
            member_account: item.member_account,
            product_code: item.product_code,
            before_balance: 0,
            balance: 0,
            code: GscErrorCode.INTERNAL_ERROR,
            message: 'Concurrent operation in progress, please retry'
          });
          continue;
        }

        try {
        const currency = item.currency || rootCurrency;
        const internalCurrency = this.currencyService.fromGscCurrency(currency);

        // Get wallet ID for operations
        const walletId = await this.gscWalletClient.getWalletId(playerId, internalCurrency);

        // Get before balance (used for validation and early-exit responses only;
        // the authoritative balance snapshots come from inside the pessimistic_write lock
        // via betResponse.balanceBefore/balanceAfter to prevent balance chain breaks)
        let beforeBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
        let lastBalance = beforeBalance;
        // Track the lock-authoritative balance from the first deposit operation
        let lockBeforeBalance: number | null = null;

        // Validate deposit actions (wager existence, duplicate detection)
        let hasValidationError = false;
        for (const tx of item.transactions) {
          const validation = await this.transactionValidator.validateDepositAction(
            tx.wager_code,
            tx.action,
          );

          if (!validation.valid) {
            this.logger.warn(`Deposit validation failed for ${item.member_account}: ${validation.errorMessage}`);
            results.push({
              member_account: item.member_account,
              product_code: item.product_code,
              before_balance: this.currencyService.toGscAmount(beforeBalance, currency),
              balance: this.currencyService.toGscAmount(beforeBalance, currency),
              code: validation.errorCode!,
              message: validation.errorMessage!,
            });
            hasValidationError = true;
            break;
          }
        }

        // If validation failed, skip processing this member
        if (hasValidationError) {
          continue;
        }

        for (const tx of item.transactions) {
          // Check for duplicate transaction by transaction ID (idempotency)
          const existing = await this.gscTransactionRepository.findOne({
            where: { gscTransactionId: tx.id }
          });

          if (existing) {
            this.logger.warn(`Duplicate deposit transaction: ${tx.id}`);
            lastBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
            continue;
          }

          // Check for duplicate SETTLED/WIN action by wagerCode (action-level dedup)
          const actionUpper = tx.action.toUpperCase();
          if (actionUpper === 'SETTLED' || actionUpper === 'WIN') {
            const existingAction = await this.gscTransactionRepository.findOne({
              where: { wagerCode: tx.wager_code, action: actionUpper }
            });
            if (existingAction) {
              this.logger.warn(`Duplicate ${actionUpper} for wager ${tx.wager_code}, skipping tx ${tx.id}`);
              lastBalance = await this.gscWalletClient.getBalance(playerId, internalCurrency);
              continue;
            }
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
              if (lockBeforeBalance === null) lockBeforeBalance = betResponse.balanceBefore;
              lastBalance = betResponse.balanceAfter;
              this.logger.log(`Win/refund processed via unified API: ${betResponse.bet.id}, balance: ${lastBalance}`);
            } catch (betError) {
              this.logger.error(`Unified betting API failed, falling back to direct wallet: ${betError.message}`);
              // Fallback to direct wallet credit if unified API fails
              const transactionType = this.transactionValidator.mapActionToTransactionType(tx.action);
              const creditResult = await this.gscWalletClient.credit(
                walletId,
                internalAmount,
                tx.id,
                transactionType,
                { gsc: tx }
              );
              if (!creditResult.success) {
                throw new Error(`Wallet credit failed for tx ${tx.id}: ${creditResult.error || 'unknown error'}`);
              }
              lastBalance = creditResult.balance;
            }
          } else {
            this.logger.error(`Cannot process win/refund: no walletId found for player ${playerId}, currency ${internalCurrency}`);
            throw new Error(`Wallet not found for player ${playerId}, cannot process deposit`);
          }

          // Store GSC transaction (provider-specific tracking for reconciliation)
          try {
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
              internalTransactionId: betResponse?.bet?.walletTransactionId,
              reconciled: false,
            });
          } catch (saveError) {
            this.logger.error(`Failed to save GscTransaction for tx ${tx.id}: ${saveError.message}. Manual reconciliation required.`);
          }

          // Publish ROUND_COMPLETED Kafka event for monitoring and analytics
          if (tx.wager_status === 'SETTLED') {
            const winAmount = (tx.prize_amount || 0) + (tx.tip_amount || 0);
            const netResult = winAmount - (tx.bet_amount || 0);
            await this.kafkaService.publishRoundCompleted({
              playerId,
              memberAccount: item.member_account,
              wagerCode: tx.wager_code,
              roundId: tx.round_id || tx.wager_code,
              betAmount: tx.bet_amount || 0,
              validBetAmount: tx.valid_bet_amount || 0,
              prizeAmount: tx.prize_amount || 0,
              tipAmount: tx.tip_amount || 0,
              currency: internalCurrency,
              gameCode: tx.game_code || 'UNKNOWN',
              gameType: item.game_type || 'SLOT',
              productCode: item.product_code,
              provider: 'GSC',
              winAmount,
              netResult,
            });
          }
        }

        // Use lock-authoritative beforeBalance when available to prevent balance chain breaks
        const reportedBeforeBalance = lockBeforeBalance !== null ? lockBeforeBalance : beforeBalance;
        this.logger.log(`Deposit complete for ${item.member_account}: before=${reportedBeforeBalance} after=${lastBalance}`);

        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: this.currencyService.toGscAmount(reportedBeforeBalance, currency),
          balance: this.currencyService.toGscAmount(lastBalance, currency),
          code: GscErrorCode.SUCCESS,
          message: ''
        });
        } finally {
          await this.walletLockService.release(playerId, lockValue);
        }
      } catch (error) {
        const isPlayerNotFound = error.message?.includes('Player not found') || error.message?.includes('not found');
        this.logger.error(`Deposit error for ${item.member_account}`, error);
        results.push({
          member_account: item.member_account,
          product_code: item.product_code,
          before_balance: 0,
          balance: 0,
          code: isPlayerNotFound ? GscErrorCode.PLAYER_NOT_FOUND : GscErrorCode.INTERNAL_ERROR,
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
          try {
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
          } catch (saveError) {
            this.logger.error(`Failed to save GscTransaction for tx pushbetdata_${wager.wager_code}: ${saveError.message}. Manual reconciliation required.`);
          }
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

}

