import { Injectable, Logger, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  MobCashWithdrawal,
  MobCashWithdrawalStatus,
} from './entities/mobcash-withdrawal.entity';
import {
  CreditPlayerDto,
  DebitPlayerDto,
  NotifyWithdrawalCompleteDto,
  PlayerMobCashWithdrawDto,
} from './dto/adapter.dto';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { WithdrawalCodeService } from './services/withdrawal-code.service';
import { NativePayMerchantApiService } from './services/nativepay-merchant-api.service';

/**
 * AdapterService handles NativePay ↔ Platform integration calls.
 *
 * This service bridges NativePay's merchant adapter API with the platform's
 * internal wallet and player systems. Each operation is idempotent — duplicate
 * requests with the same reference are detected and rejected gracefully.
 */
@Injectable()
export class AdapterService {
  private readonly logger = new Logger(AdapterService.name);

  constructor(
    @InjectRepository(MobCashWithdrawal)
    private readonly mobCashWithdrawalRepo: Repository<MobCashWithdrawal>,
    private readonly gammatrixClient: GammatrixCoreClient,
    private readonly withdrawalCodeService: WithdrawalCodeService,
    private readonly nativePayApi: NativePayMerchantApiService,
  ) {}

  /**
   * Credit a player's wallet.
   *
   * Idempotency: if a credit with the same reference already exists,
   * the call is rejected with a ConflictException rather than double-crediting.
   *
   * @param dto - Credit details from NativePay
   * @param tenantId - Resolved from the request context / HMAC credentials
   */
  async creditPlayer(
    dto: CreditPlayerDto,
    tenantId: string,
  ): Promise<{ merchant_ref: string; status: string }> {
    this.logger.log(
      `creditPlayer: account=${dto.player_account_id} amount=${dto.amount} ${dto.currency} ref=${dto.reference} tenant=${tenantId}`,
    );

    // Idempotency check — reject if we've already processed this reference
    const existing = await this.mobCashWithdrawalRepo.findOne({
      where: { merchantReference: dto.reference },
    });

    if (existing) {
      this.logger.warn(
        `creditPlayer: duplicate reference detected: ${dto.reference}`,
      );
      throw new ConflictException(
        `Credit with reference ${dto.reference} has already been processed`,
      );
    }

    // Look up player by account number
    const player = await this.gammatrixClient.getPlayerByAccountNumber(dto.player_account_id, tenantId);

    // Get player's real money wallet for the requested currency
    const wallet = await this.gammatrixClient.getPlayerWalletByCurrency(player.id, dto.currency, 'REAL_MONEY');
    if (!wallet) {
      throw new NotFoundException(`No ${dto.currency} wallet found for player`);
    }

    // Credit wallet
    await this.gammatrixClient.creditWallet(wallet.id, dto.amount, {
      transactionId: dto.reference,
      source: 'DEPOSIT',
      providerCode: 'mobcash',
      externalTransactionId: dto.reference,
      description: 'MobCash agent deposit via NativePay',
    });

    this.logger.log(`creditPlayer: successfully credited ref=${dto.reference} wallet=${wallet.id}`);
    return { merchant_ref: dto.reference, status: 'credited' };
  }

  /**
   * Debit a player's wallet.
   *
   * Idempotency: if a debit with the same reference already exists,
   * the call is rejected with a ConflictException.
   *
   * @param dto - Debit details from NativePay
   * @param tenantId - Resolved from the request context / HMAC credentials
   */
  async debitPlayer(
    dto: DebitPlayerDto,
    tenantId: string,
  ): Promise<{ merchant_ref: string; status: string }> {
    this.logger.log(
      `debitPlayer: account=${dto.player_account_id} amount=${dto.amount} ${dto.currency} ref=${dto.reference} tenant=${tenantId}`,
    );

    // Idempotency check — reject if we've already processed this reference
    const existing = await this.mobCashWithdrawalRepo.findOne({
      where: { merchantReference: dto.reference },
    });

    if (existing) {
      this.logger.warn(
        `debitPlayer: duplicate reference detected: ${dto.reference}`,
      );
      throw new ConflictException(
        `Debit with reference ${dto.reference} has already been processed`,
      );
    }

    // Look up player by account number
    const player = await this.gammatrixClient.getPlayerByAccountNumber(dto.player_account_id, tenantId);

    // Get player's real money wallet for the requested currency
    const wallet = await this.gammatrixClient.getPlayerWalletByCurrency(player.id, dto.currency, 'REAL_MONEY');
    if (!wallet) {
      throw new NotFoundException(`No ${dto.currency} wallet found for player`);
    }

    // Debit wallet
    await this.gammatrixClient.debitWallet(wallet.id, dto.amount, {
      transactionId: dto.reference,
      source: 'WITHDRAWAL',
      providerCode: 'mobcash',
      externalTransactionId: dto.reference,
      description: 'MobCash agent debit via NativePay',
    });

    this.logger.log(`debitPlayer: successfully debited ref=${dto.reference} wallet=${wallet.id}`);
    return { merchant_ref: dto.reference, status: 'debited' };
  }

  /**
   * Retrieve basic player information by account ID.
   *
   * @param accountId - The platform player account number (e.g. ACC-123456)
   * @param tenantId - The tenant context
   */
  async getPlayerInfo(
    accountId: string,
    tenantId: string,
  ): Promise<Record<string, any>> {
    this.logger.log(`getPlayerInfo: accountId=${accountId} tenant=${tenantId}`);

    const player = await this.gammatrixClient.getPlayerByAccountNumber(accountId, tenantId);

    // Return partial name for privacy (first name + last initial)
    const name = player.firstName
      ? `${player.firstName} ${player.lastName?.[0] || ''}.`.trim()
      : 'Player';

    return {
      player_account_id: accountId,
      name,
      status: player.status || 'active',
      currency: 'BDT',
    };
  }

  /**
   * Retrieve a player's wallet balance by account ID.
   *
   * @param accountId - The platform player account number
   * @param tenantId - The tenant context
   */
  async getPlayerBalance(
    accountId: string,
    tenantId: string,
  ): Promise<Record<string, any>> {
    this.logger.log(`getPlayerBalance: accountId=${accountId} tenant=${tenantId}`);

    const player = await this.gammatrixClient.getPlayerByAccountNumber(accountId, tenantId);
    const wallets = await this.gammatrixClient.getPlayerWallets(player.id);

    const realMoneyWallet = wallets.find((w) => w.walletType === 'REAL_MONEY');

    return {
      player_account_id: accountId,
      available_balance: realMoneyWallet?.availableBalance ?? 0,
      currency: realMoneyWallet?.currency ?? 'BDT',
    };
  }

  /**
   * Mark a MobCash withdrawal as COMPLETED after the agent dispenses cash.
   *
   * This is called by NativePay after the merchant agent confirms that cash
   * has been successfully handed to the player.
   *
   * @param dto - Contains merchant_ref (our withdrawalCode) and agent_ref (NativePay's agent ID)
   */
  async notifyWithdrawalComplete(
    dto: NotifyWithdrawalCompleteDto,
  ): Promise<{ success: boolean; withdrawalId: string }> {
    this.logger.log(
      `notifyWithdrawalComplete: merchant_ref=${dto.merchant_ref} agent_ref=${dto.agent_ref}`,
    );

    const withdrawal = await this.mobCashWithdrawalRepo.findOne({
      where: { merchantReference: dto.merchant_ref },
    });

    if (!withdrawal) {
      this.logger.warn(
        `notifyWithdrawalComplete: withdrawal not found for merchant_ref=${dto.merchant_ref}`,
      );
      throw new NotFoundException(
        `MobCash withdrawal not found for reference: ${dto.merchant_ref}`,
      );
    }

    // Idempotency: already completed
    if (withdrawal.status === MobCashWithdrawalStatus.COMPLETED) {
      this.logger.log(
        `notifyWithdrawalComplete: already completed for merchant_ref=${dto.merchant_ref}`,
      );
      return { success: true, withdrawalId: withdrawal.id };
    }

    withdrawal.status = MobCashWithdrawalStatus.COMPLETED;
    await this.mobCashWithdrawalRepo.save(withdrawal);

    this.logger.log(
      `notifyWithdrawalComplete: marked COMPLETED — withdrawal.id=${withdrawal.id}`,
    );
    return { success: true, withdrawalId: withdrawal.id };
  }

  /**
   * Player-initiated MobCash withdrawal.
   *
   * Flow:
   * 1. Look up the player's wallet and verify sufficient balance
   * 2. Debit the withdrawal amount from the wallet immediately
   * 3. Generate a unique MBC-XXXX-XXXX withdrawal code (24h expiry)
   * 4. Register the withdrawal with NativePay so agents can look up the code
   * 5. Return the code to the player
   *
   * If the code expires unclaimed, the expiry cron will refund the debited amount.
   *
   * @param userId - Authenticated player's UUID
   * @param tenantId - Tenant context from JWT
   * @param dto - Withdrawal amount and optional currency
   */
  async requestMobCashWithdrawal(
    userId: string,
    tenantId: string,
    dto: PlayerMobCashWithdrawDto,
  ): Promise<{
    withdrawal_code: string;
    amount: number;
    currency: string;
    expires_at: Date;
    status: string;
  }> {
    const currency = dto.currency || 'BDT';

    this.logger.log(
      `requestMobCashWithdrawal: userId=${userId} amount=${dto.amount} ${currency}`,
    );

    // 1. Get player's real-money wallet
    const wallet = await this.gammatrixClient.getPlayerWalletByCurrency(
      userId,
      currency,
      'REAL_MONEY',
    );

    if (!wallet) {
      throw new NotFoundException(`No ${currency} wallet found for player`);
    }

    // 2. Check available balance
    if (wallet.availableBalance < dto.amount) {
      throw new BadRequestException(
        `Insufficient balance. Available: ${wallet.availableBalance} ${currency}, requested: ${dto.amount} ${currency}`,
      );
    }

    // 3. Generate a unique transaction reference
    const transactionId = `MBC-WD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    // 4. Debit the wallet immediately
    await this.gammatrixClient.debitWallet(wallet.id, dto.amount, {
      transactionId,
      source: 'WITHDRAWAL',
      providerCode: 'mobcash',
      externalTransactionId: transactionId,
      description: 'MobCash cash-out withdrawal',
    });

    this.logger.log(
      `requestMobCashWithdrawal: debited ${dto.amount} ${currency} from wallet=${wallet.id}`,
    );

    // 5. Create withdrawal record with generated code
    const withdrawal = await this.withdrawalCodeService.createWithdrawal({
      transactionId,
      userId,
      tenantId,
      amount: String(dto.amount),
      currency,
      merchantReference: transactionId,
    });

    // 6. Register withdrawal with NativePay
    const registrationResult = await this.nativePayApi.registerWithdrawal({
      withdrawalId: withdrawal.id,
      withdrawalCode: withdrawal.withdrawalCode,
      userId,
      amount: String(dto.amount),
      currency,
      merchantReference: transactionId,
    });

    if (registrationResult.success) {
      withdrawal.status = MobCashWithdrawalStatus.REGISTERED;
      withdrawal.nativepayWithdrawalId =
        registrationResult.data?.withdrawal_id ?? null;
      await this.mobCashWithdrawalRepo.save(withdrawal);

      this.logger.log(
        `requestMobCashWithdrawal: registered with NativePay — code=${withdrawal.withdrawalCode}`,
      );
    } else {
      this.logger.warn(
        `requestMobCashWithdrawal: NativePay registration failed — ${registrationResult.error}. ` +
        `Code ${withdrawal.withdrawalCode} remains PENDING_REGISTRATION.`,
      );
    }

    return {
      withdrawal_code: withdrawal.withdrawalCode,
      amount: dto.amount,
      currency,
      expires_at: withdrawal.codeExpiresAt,
      status: withdrawal.status,
    };
  }
}
