import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdapterService } from './adapter.service';
import { PlayerMobCashWithdrawDto } from './dto/adapter.dto';

/**
 * MobCashController exposes player-facing MobCash endpoints.
 *
 * Unlike the AdapterController (which uses HMAC auth for NativePay callbacks),
 * this controller uses JWT auth (the global guard) so only authenticated
 * players can request withdrawals.
 *
 * Base route: /api/v1/mobcash
 */
@Controller('mobcash')
export class MobCashController {
  private readonly logger = new Logger(MobCashController.name);

  constructor(private readonly adapterService: AdapterService) {}

  /**
   * Request a MobCash withdrawal.
   *
   * The player submits the withdrawal amount. The platform:
   * 1. Debits the player's wallet
   * 2. Generates a unique MBC-XXXX-XXXX code (valid for 24 hours)
   * 3. Registers the code with NativePay
   * 4. Returns the code to the player
   *
   * The player then gives this code to a MobCash agent who enters it
   * into the NativePay system to dispense cash.
   *
   * POST /api/v1/mobcash/withdraw
   */
  @Post('withdraw')
  @HttpCode(HttpStatus.OK)
  async requestWithdrawal(
    @Body() dto: PlayerMobCashWithdrawDto,
    @CurrentUser() user: JwtPayload,
  ) {
    this.logger.log(
      `POST /mobcash/withdraw — userId=${user.sub} amount=${dto.amount} currency=${dto.currency || 'BDT'}`,
    );
    return this.adapterService.requestMobCashWithdrawal(
      user.sub,
      user.tenantId,
      dto,
    );
  }
}
