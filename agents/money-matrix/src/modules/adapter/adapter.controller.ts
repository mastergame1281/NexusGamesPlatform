import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  UseGuards,
  Headers,
} from '@nestjs/common';
import { Public } from '@common/decorators/public.decorator';
import { HmacAuthGuard } from './guards/hmac-auth.guard';
import { AdapterService } from './adapter.service';
import {
  CreditPlayerDto,
  DebitPlayerDto,
  NotifyWithdrawalCompleteDto,
  PlayerInfoQueryDto,
  PlayerBalanceQueryDto,
} from './dto/adapter.dto';

/**
 * AdapterController exposes the NativePay merchant adapter API.
 *
 * All endpoints are marked @Public() so the global JwtAuthGuard is bypassed.
 * Authentication is instead handled by @UseGuards(HmacAuthGuard), which
 * verifies the HMAC-SHA256 signature on every incoming request.
 *
 * Base route: /api/v1/adapter
 */
@Controller('api/v1/adapter')
@Public()
@UseGuards(HmacAuthGuard)
export class AdapterController {
  private readonly logger = new Logger(AdapterController.name);

  constructor(private readonly adapterService: AdapterService) {}

  /**
   * Credit a player's wallet.
   * Called by NativePay when a deposit or external credit is confirmed.
   *
   * POST /api/v1/adapter/credit-player
   */
  @Post('credit-player')
  @HttpCode(HttpStatus.OK)
  async creditPlayer(
    @Body() dto: CreditPlayerDto,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    this.logger.log(
      `POST /credit-player — account=${dto.player_account_id} amount=${dto.amount} ${dto.currency}`,
    );
    return this.adapterService.creditPlayer(dto, tenantId ?? '');
  }

  /**
   * Debit a player's wallet.
   * Called by NativePay to deduct funds before initiating a withdrawal.
   *
   * POST /api/v1/adapter/debit-player
   */
  @Post('debit-player')
  @HttpCode(HttpStatus.OK)
  async debitPlayer(
    @Body() dto: DebitPlayerDto,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    this.logger.log(
      `POST /debit-player — account=${dto.player_account_id} amount=${dto.amount} ${dto.currency}`,
    );
    return this.adapterService.debitPlayer(dto, tenantId ?? '');
  }

  /**
   * Get player information by account ID.
   * NativePay queries this to verify the player exists before processing a payment.
   *
   * GET /api/v1/adapter/player-info?player_account_id=ACC-123456
   */
  @Get('player-info')
  @HttpCode(HttpStatus.OK)
  async getPlayerInfo(
    @Query() query: PlayerInfoQueryDto,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    this.logger.log(`GET /player-info — account=${query.player_account_id}`);
    return this.adapterService.getPlayerInfo(query.player_account_id, tenantId ?? '');
  }

  /**
   * Get a player's wallet balance by account ID.
   * NativePay queries this to check available funds before withdrawal.
   *
   * GET /api/v1/adapter/player-balance?player_account_id=ACC-123456
   */
  @Get('player-balance')
  @HttpCode(HttpStatus.OK)
  async getPlayerBalance(
    @Query() query: PlayerBalanceQueryDto,
    @Headers('x-tenant-id') tenantId: string,
  ) {
    this.logger.log(`GET /player-balance — account=${query.player_account_id}`);
    return this.adapterService.getPlayerBalance(query.player_account_id, tenantId ?? '');
  }

  /**
   * Notify the platform that a MobCash withdrawal is complete.
   * Called by NativePay after the merchant agent dispenses cash to the player.
   *
   * POST /api/v1/adapter/notify-withdrawal-complete
   */
  @Post('notify-withdrawal-complete')
  @HttpCode(HttpStatus.OK)
  async notifyWithdrawalComplete(
    @Body() dto: NotifyWithdrawalCompleteDto,
  ) {
    this.logger.log(
      `POST /notify-withdrawal-complete — merchant_ref=${dto.merchant_ref} agent_ref=${dto.agent_ref}`,
    );
    return this.adapterService.notifyWithdrawalComplete(dto);
  }
}
