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
  BadRequestException,
} from '@nestjs/common';
import { Request } from 'express';
import { PaymentsService } from './services/payments.service';
import { PaymentMethodService, PaymentMethodPublicResponse } from '@modules/providers/services/payment-method.service';
import {
  InitiateDepositDto,
  InitiateWithdrawalDto,
  PaymentStatusResponse,
  PaymentSummaryResponse,
  H2HSubmitDto,
} from './dto/payment.dto';
import { H2HSubmitRequestDto, H2HSubmitResponseDto } from './dto/h2h-submit.dto';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { Public } from '@common/decorators/public.decorator';
import { Currency } from '@modules/transactions/entities/transaction.entity';
import { Pay2LocalProvider } from '@modules/providers/integrations/pay2local.provider';

@Controller('payments')
export class PaymentsController {
  private readonly logger = new Logger(PaymentsController.name);

  constructor(
    private readonly paymentsService: PaymentsService,
    private readonly paymentMethodService: PaymentMethodService,
    private readonly pay2localProvider: Pay2LocalProvider,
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

  /**
   * Check Pay2Local payment status
   * GET /api/v1/payments/pay2local/status/:requestId
   */
  @Get('pay2local/status/:requestId')
  @HttpCode(HttpStatus.OK)
  async checkPay2LocalStatus(
    @Param('requestId') requestId: string,
    @Query('currency') currency: string = 'BDT',
    @CurrentUser() user: JwtPayload,
  ) {
    this.logger.log(`Checking Pay2Local status for request: ${requestId}`);

    const result = await this.pay2localProvider.checkPaymentStatus(requestId, currency);

    if (!result.success) {
      throw new BadRequestException(result.errorMessage || 'Failed to check status');
    }

    return {
      requestId,
      status: result.status,
      requestType: result.data?.request_type,
      bankType: result.data?.bank_type,
      serviceType: result.data?.service_type,
      amount: result.data?.requested_amount,
      currency: result.data?.currency,
      notes: result.data?.notes,
    };
  }

  /**
   * Submit H2H transaction for Pay2Local
   * POST /api/v1/payments/pay2local/h2h/submit
   * Used when customer has sent money to agent_number and provides their transaction ID
   */
  @Post('pay2local/h2h/submit')
  @HttpCode(HttpStatus.OK)
  async submitH2HTransaction(
    @Body() dto: H2HSubmitDto,
    @CurrentUser() user: JwtPayload,
  ) {
    this.logger.log(`H2H submit from user ${user.sub}: txnId=${dto.transactionId}`);

    if (!dto.merchantPaymentId || !dto.transactionId) {
      throw new BadRequestException('merchantPaymentId and transactionId are required');
    }

    const result = await this.pay2localProvider.submitH2HTransaction(
      dto.merchantPaymentId,
      dto.transactionId,
      dto.customerNumber,
    );

    if (!result.success) {
      throw new BadRequestException(result.errorMessage || 'Failed to submit H2H transaction');
    }

    return {
      success: true,
      status: result.status,
      message: result.data?.message,
      requestedAmount: result.data?.requested_amount,
      merchantPaymentId: result.data?.merchant_payment_id,
      agentNumber: result.data?.agent_number,
    };
  }

  /**
   * Submit H2H transaction for verification (public endpoint)
   * POST /api/v1/payments/h2h-submit
   * Used when customer has sent money to agent_number and provides their transaction ID
   * This endpoint validates transaction ownership and routes through the proper service layer
   */
  @Post('h2h-submit')
  @HttpCode(HttpStatus.OK)
  async submitH2HTransactionPublic(
    @Body() dto: H2HSubmitRequestDto,
    @CurrentUser() user: JwtPayload,
  ): Promise<H2HSubmitResponseDto> {
    this.logger.log(`H2H submit from user ${user.sub}: transactionId=${dto.transactionId}`);

    return this.paymentsService.submitH2HTransaction(
      dto.transactionId,
      dto.customerTransactionId,
      dto.customerNumber,
      { sub: user.sub },
    );
  }

  /**
   * Get available Pay2Local bank types and service types
   * GET /api/v1/payments/pay2local/options
   */
  @Get('pay2local/options')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getPay2LocalOptions() {
    return {
      bankTypes: [
        { code: 'Bkash', name: 'bKash', icon: 'bkash', active: true },
        { code: 'Nagad', name: 'Nagad', icon: 'nagad', active: true },
        { code: 'Upay', name: 'Upay', icon: 'upay', active: false },
        { code: 'Rocket', name: 'Rocket', icon: 'rocket', active: false },
      ],
      serviceTypes: [
        {
          code: 'p2c_qr',
          name: 'QR Code Payment',
          description: 'Pay via QR code on Pay2Local page',
          supportedBanks: ['Bkash', 'Nagad'],
        },
        {
          code: 'p2p_agent',
          name: 'Agent Payment (H2H)',
          description: 'Send to agent number and submit transaction ID',
          supportedBanks: ['Bkash', 'Nagad', 'Upay', 'Rocket'],
        },
        {
          code: 'p2c_api',
          name: 'Direct API',
          description: 'Direct integration',
          supportedBanks: ['Bkash'],
        },
      ],
      currency: 'BDT',
      country: 'BD',
    };
  }
}
