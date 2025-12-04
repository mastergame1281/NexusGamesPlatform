import { Controller, Post, Body, UseGuards, Logger, Req, HttpCode } from '@nestjs/common';
import { GscCallbackAuthGuard } from './callback-auth.guard';
import { SeamlessWalletService } from './seamless-wallet.service';
import { GscErrorCode } from '../aggregator/gsc/gsc.types';
import { Public } from '../common/decorators/public.decorator';
import {
  BalanceRequestDto,
  BalanceBatchResponseDto,
  WithdrawRequestDto,
  WithdrawBatchResponseDto,
  DepositRequestDto,
  DepositBatchResponseDto,
  PushBetDataRequestDto,
  PushBetDataResponseDto
} from './dto/callback.dto';

@Controller('seamless')
@Public()
@UseGuards(GscCallbackAuthGuard)
export class SeamlessWalletController {
  private readonly logger = new Logger(SeamlessWalletController.name);

  constructor(private seamlessWalletService: SeamlessWalletService) {}

  /**
   * Debug endpoint to log raw requests (temporary)
   */
  private logRawRequest(endpoint: string, body: any): void {
    this.logger.debug(`[RAW ${endpoint}] ${JSON.stringify(body)}`);
  }

  /**
   * Balance callback (2.1)
   * GSC calls this to get player balance
   * Response format: { data: [...] } - NO root code/message per GSC+ API v2.0.5
   */
  @Post('balance')
  @HttpCode(200)
  async getBalance(@Body() dto: BalanceRequestDto): Promise<{ data: BalanceBatchResponseDto[] }> {
    this.logRawRequest('BALANCE', dto);
    this.logger.log(`Balance request for ${dto.batch_requests?.length || 0} players`);

    try {
      const results = await this.seamlessWalletService.processBalance(dto.batch_requests, dto.currency);
      return { data: results };
    } catch (error) {
      this.logger.error('Balance request failed', error);
      return { data: [] };
    }
  }

  /**
   * Withdraw callback (2.2)
   * GSC calls this to deduct balance for bets/tips
   * Response format: { data: [...] } per GSC+ API v2.0.5
   */
  @Post('withdraw')
  @HttpCode(200)
  async withdraw(@Body() dto: WithdrawRequestDto): Promise<{ data: WithdrawBatchResponseDto[] }> {
    this.logRawRequest('WITHDRAW', dto);
    this.logger.log(`Withdraw request for ${dto.batch_requests?.length || 0} players`);

    try {
      const results = await this.seamlessWalletService.processWithdraw(dto.batch_requests, dto.currency);
      return { data: results };
    } catch (error) {
      this.logger.error('Withdraw request failed', error);
      return { data: [] };
    }
  }

  /**
   * Deposit callback (2.3)
   * GSC calls this to credit winnings/bonuses
   * Response format: { data: [...] } per GSC+ API v2.0.5
   */
  @Post('deposit')
  @HttpCode(200)
  async deposit(@Body() dto: DepositRequestDto): Promise<{ data: DepositBatchResponseDto[] }> {
    this.logRawRequest('DEPOSIT', dto);
    this.logger.log(`Deposit request for ${dto.batch_requests?.length || 0} players`);

    try {
      const results = await this.seamlessWalletService.processDeposit(dto.batch_requests, dto.currency);
      return { data: results };
    } catch (error) {
      this.logger.error('Deposit request failed', error);
      return { data: [] };
    }
  }

  /**
   * Push Bet Data callback (2.4)
   * GSC calls this to sync bet data (no balance change)
   * Response format: { code: 0, message: "" } per GSC+ API v2.0.5
   */
  @Post('pushbetdata')
  @HttpCode(200)
  async pushBetData(@Body() dto: PushBetDataRequestDto): Promise<PushBetDataResponseDto> {
    this.logRawRequest('PUSHBETDATA', dto);
    this.logger.log(`Push bet data request with ${dto.wagers?.length || 0} wagers`);

    try {
      await this.seamlessWalletService.processPushBetData(dto.wagers || []);
      return { code: GscErrorCode.SUCCESS, message: '' };
    } catch (error) {
      this.logger.error('Push bet data request failed', error);
      return { code: GscErrorCode.INTERNAL_ERROR, message: error.message };
    }
  }
}
