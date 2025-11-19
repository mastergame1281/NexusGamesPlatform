import { Controller, Post, Body, UseGuards, Logger } from '@nestjs/common';
import { GscCallbackAuthGuard } from './callback-auth.guard';
import { SeamlessWalletService } from './seamless-wallet.service';
import { GscErrorCode } from '../aggregator/gsc/gsc.types';
import {
  BalanceRequestDto,
  BalanceResponseDto,
  WithdrawRequestDto,
  WithdrawResponseDto,
  DepositRequestDto,
  DepositResponseDto,
  PushBetDataRequestDto,
  PushBetDataResponseDto
} from './dto/callback.dto';

@Controller('seamless')
@UseGuards(GscCallbackAuthGuard)
export class SeamlessWalletController {
  private readonly logger = new Logger(SeamlessWalletController.name);

  constructor(private seamlessWalletService: SeamlessWalletService) {}

  /**
   * Balance callback (2.1)
   * GSC calls this to get player balance
   */
  @Post('balance')
  async getBalance(@Body() dto: BalanceRequestDto): Promise<BalanceResponseDto> {
    this.logger.log(`Balance request for ${dto.batch_request.length} players`);

    try {
      const results = await this.seamlessWalletService.processBalance(dto.batch_request);

      return {
        code: GscErrorCode.SUCCESS,
        message: 'Success',
        data: results
      };
    } catch (error) {
      this.logger.error('Balance request failed', error);
      return {
        code: GscErrorCode.INTERNAL_ERROR,
        message: error.message,
        data: []
      };
    }
  }

  /**
   * Withdraw callback (2.2)
   * GSC calls this to deduct balance for bets/tips
   */
  @Post('withdraw')
  async withdraw(@Body() dto: WithdrawRequestDto): Promise<WithdrawResponseDto> {
    this.logger.log(`Withdraw request for ${dto.batch_request.length} players`);

    try {
      const results = await this.seamlessWalletService.processWithdraw(dto.batch_request);

      return {
        code: GscErrorCode.SUCCESS,
        message: 'Success',
        data: results
      };
    } catch (error) {
      this.logger.error('Withdraw request failed', error);
      return {
        code: GscErrorCode.INTERNAL_ERROR,
        message: error.message,
        data: []
      };
    }
  }

  /**
   * Deposit callback (2.3)
   * GSC calls this to credit winnings/bonuses
   */
  @Post('deposit')
  async deposit(@Body() dto: DepositRequestDto): Promise<DepositResponseDto> {
    this.logger.log(`Deposit request for ${dto.batch_request.length} players`);

    try {
      const results = await this.seamlessWalletService.processDeposit(dto.batch_request);

      return {
        code: GscErrorCode.SUCCESS,
        message: 'Success',
        data: results
      };
    } catch (error) {
      this.logger.error('Deposit request failed', error);
      return {
        code: GscErrorCode.INTERNAL_ERROR,
        message: error.message,
        data: []
      };
    }
  }

  /**
   * Push Bet Data callback (2.4)
   * GSC calls this to sync bet data (no balance change)
   */
  @Post('pushbetdata')
  async pushBetData(@Body() dto: PushBetDataRequestDto): Promise<PushBetDataResponseDto> {
    this.logger.log(`Push bet data request with ${dto.batch_request.length} batches`);

    try {
      // Flatten all wagers from batch items
      const allWagers = dto.batch_request.flatMap(item => item.wagers);

      await this.seamlessWalletService.processPushBetData(allWagers);

      return {
        code: GscErrorCode.SUCCESS,
        message: 'Success'
      };
    } catch (error) {
      this.logger.error('Push bet data request failed', error);
      return {
        code: GscErrorCode.INTERNAL_ERROR,
        message: error.message
      };
    }
  }
}
