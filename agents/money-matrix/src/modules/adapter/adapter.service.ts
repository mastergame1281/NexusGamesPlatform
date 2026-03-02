import { Injectable, Logger, ConflictException, NotFoundException } from '@nestjs/common';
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
} from './dto/adapter.dto';

/**
 * AdapterService handles NativePay ↔ Platform integration calls.
 *
 * This service bridges NativePay's merchant adapter API with the platform's
 * internal wallet and player systems. Each operation is idempotent — duplicate
 * requests with the same reference are detected and rejected gracefully.
 *
 * TODOs are marked where integration with gammatrix-core or the wallet service
 * is required once those internal clients are available.
 */
@Injectable()
export class AdapterService {
  private readonly logger = new Logger(AdapterService.name);

  constructor(
    @InjectRepository(MobCashWithdrawal)
    private readonly mobCashWithdrawalRepo: Repository<MobCashWithdrawal>,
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
  ): Promise<{ success: boolean; reference: string }> {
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

    // TODO: look up internal playerId from player_account_id via gammatrix-core client
    // const player = await this.gammatrixCoreClient.getPlayerByAccountId(dto.player_account_id, tenantId);

    // TODO: credit the player's wallet via WalletsService or a direct wallet client
    // await this.walletsService.credit(player.id, dto.currency, dto.amount, dto.reference);

    this.logger.log(`creditPlayer: successfully credited (stub) ref=${dto.reference}`);
    return { success: true, reference: dto.reference };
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
  ): Promise<{ success: boolean; reference: string }> {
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

    // TODO: look up internal playerId from player_account_id via gammatrix-core client
    // const player = await this.gammatrixCoreClient.getPlayerByAccountId(dto.player_account_id, tenantId);

    // TODO: debit the player's wallet via WalletsService or a direct wallet client
    // await this.walletsService.debit(player.id, dto.currency, dto.amount, dto.reference);

    this.logger.log(`debitPlayer: successfully debited (stub) ref=${dto.reference}`);
    return { success: true, reference: dto.reference };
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

    // TODO: look up player via gammatrix-core client
    // const player = await this.gammatrixCoreClient.getPlayerByAccountId(accountId, tenantId);
    // return { id: player.id, accountId: player.accountNumber, email: player.email, tenantId: player.tenantId };

    return {
      accountId,
      tenantId,
      // Stub — replace with real data once gammatrix-core client is wired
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

    // TODO: look up player then fetch wallet balance
    // const player = await this.gammatrixCoreClient.getPlayerByAccountId(accountId, tenantId);
    // const wallets = await this.walletsService.getPlayerWallets(player.id);
    // return { accountId, balances: wallets.map(w => ({ currency: w.currency, balance: w.balance })) };

    return {
      accountId,
      tenantId,
      balances: [],
      // Stub — replace with real data once wallet client is wired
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
}
