import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  Headers,
  Req,
} from '@nestjs/common';
import { Request } from 'express';
import { PaymentsService } from './services/payments.service';
import { PaymentMethodService, PaymentMethodPublicResponse } from '@modules/providers/services/payment-method.service';
import {
  InitiateDepositDto,
  InitiateWithdrawalDto,
  PaymentStatusResponse,
  PaymentSummaryResponse,
} from './dto/payment.dto';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { Public } from '@common/decorators/public.decorator';
import { Currency } from '@modules/transactions/entities/transaction.entity';

@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paymentMethodService: PaymentMethodService,
  ) {}

  /**
   * Get available deposit payment methods by currency
   * GET /api/v1/payments/methods/deposit?currency=BDT&country=BD
   * Public endpoint - no auth required
   */
  @Get('methods/deposit')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getDepositMethods(
    @Query('currency') currency: string,
    @Query('country') country?: string,
  ): Promise<PaymentMethodPublicResponse[]> {
    this.logger.log(`Fetching deposit methods for currency: ${currency}, country: ${country || 'any'}`);
    return this.paymentMethodService.getDepositMethods(currency, country);
  }

  /**
   * Get available withdrawal payment methods by currency
   * GET /api/v1/payments/methods/withdrawal?currency=BDT&country=BD
   * Public endpoint - no auth required
   */
  @Get('methods/withdrawal')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getWithdrawalMethods(
    @Query('currency') currency: string,
    @Query('country') country?: string,
  ): Promise<PaymentMethodPublicResponse[]> {
    this.logger.log(`Fetching withdrawal methods for currency: ${currency}, country: ${country || 'any'}`);
    return this.paymentMethodService.getWithdrawalMethods(currency, country);
  }

  /**
   * Initiate a deposit
   * POST /api/v1/payments/deposit
   */
  @Post('deposit')
  @HttpCode(HttpStatus.CREATED)
  async initiateDeposit(
    @Body() dto: InitiateDepositDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Headers('x-forwarded-for') forwardedFor?: string,
    @Headers('user-agent') userAgent?: string,
  ): Promise<PaymentStatusResponse> {
    const userIp = forwardedFor || req.ip;

    this.logger.log(`Deposit request from user ${user.sub}: ${dto.amount} ${dto.currency}`);

    return this.paymentsService.initiateDeposit(
      user.sub,
      user.tenantId,
      dto,
      userIp,
      userAgent,
    );
  }

  /**
   * Initiate a withdrawal
   * POST /api/v1/payments/withdrawal
   */
  @Post('withdrawal')
  @HttpCode(HttpStatus.CREATED)
  async initiateWithdrawal(
    @Body() dto: InitiateWithdrawalDto,
    @CurrentUser() user: JwtPayload,
    @Req() req: Request,
    @Headers('x-forwarded-for') forwardedFor?: string,
    @Headers('user-agent') userAgent?: string,
  ): Promise<PaymentStatusResponse> {
    const userIp = forwardedFor || req.ip;

    this.logger.log(`Withdrawal request from user ${user.sub}: ${dto.amount} ${dto.currency}`);

    return this.paymentsService.initiateWithdrawal(
      user.sub,
      user.tenantId,
      dto,
      userIp,
      userAgent,
    );
  }

  /**
   * Get deposit preview/summary (fees, limits, validation)
   * GET /api/v1/payments/deposit/preview
   */
  @Get('deposit/preview')
  @HttpCode(HttpStatus.OK)
  async getDepositPreview(
    @Query('amount') amount: string,
    @Query('currency') currency: Currency,
    @Query('paymentMethodId') paymentMethodId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentSummaryResponse> {
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return {
        amount: 0,
        currency,
        fee: { percent: '0', fixed: '0', total: '0' },
        netAmount: '0',
        paymentMethod: { id: '', name: '', type: '' },
        limits: { min: '0', max: null },
        processingTime: null,
        isValid: false,
        validationError: 'Invalid amount',
      };
    }

    return this.paymentsService.getDepositSummary(
      user.sub,
      amountNum,
      currency,
      paymentMethodId,
    );
  }

  /**
   * Get withdrawal preview/summary
   * GET /api/v1/payments/withdrawal/preview
   */
  @Get('withdrawal/preview')
  @HttpCode(HttpStatus.OK)
  async getWithdrawalPreview(
    @Query('amount') amount: string,
    @Query('currency') currency: Currency,
    @Query('paymentMethodId') paymentMethodId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentSummaryResponse> {
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return {
        amount: 0,
        currency,
        fee: { percent: '0', fixed: '0', total: '0' },
        netAmount: '0',
        paymentMethod: { id: '', name: '', type: '' },
        limits: { min: '0', max: null },
        processingTime: null,
        isValid: false,
        validationError: 'Invalid amount',
      };
    }

    return this.paymentsService.getWithdrawalSummary(
      user.sub,
      amountNum,
      currency,
      paymentMethodId,
    );
  }

  /**
   * Get payment status
   * GET /api/v1/payments/:transactionId/status
   */
  @Get(':transactionId/status')
  @HttpCode(HttpStatus.OK)
  async getPaymentStatus(
    @Param('transactionId') transactionId: string,
    @CurrentUser() user: JwtPayload,
  ): Promise<PaymentStatusResponse> {
    return this.paymentsService.getPaymentStatus(transactionId, user.sub);
  }

  /**
   * Get user's recent payments
   * GET /api/v1/payments/history
   */
  @Get('history')
  @HttpCode(HttpStatus.OK)
  async getPaymentHistory(
    @CurrentUser() user: JwtPayload,
    @Query('limit') limit?: string,
    @Query('type') type?: 'deposit' | 'withdrawal',
  ) {
    // This delegates to the transaction service
    // Could add filtering by type here
    return {
      message: 'Use /api/v1/transactions/me for payment history',
      redirect: '/api/v1/transactions/me',
    };
  }
}
