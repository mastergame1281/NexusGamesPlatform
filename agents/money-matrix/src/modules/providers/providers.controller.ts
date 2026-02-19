import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ProviderService } from './services/provider.service';
import { PaymentMethodService, PaymentMethodListOptions } from './services/payment-method.service';
import { PaymentMethodType } from './entities/payment-method.entity';
import { Public } from '@common/decorators/public.decorator';

@Controller('providers')
export class ProvidersController {
  private readonly logger = new Logger(ProvidersController.name);

  constructor(
    private readonly providerService: ProviderService,
    private readonly paymentMethodService: PaymentMethodService,
  ) {}

  /**
   * Get all active providers
   * GET /api/v1/providers
   */
  @Get()
  @HttpCode(HttpStatus.OK)
  async getAllProviders() {
    return this.providerService.getAllProviders();
  }

  /**
   * Get provider by ID
   * GET /api/v1/providers/:id
   */
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  async getProviderById(@Param('id') id: string) {
    return this.providerService.getProviderById(id);
  }
}

@Controller('payments/methods')
export class PaymentMethodsController {
  private readonly logger = new Logger(PaymentMethodsController.name);

  constructor(private readonly paymentMethodService: PaymentMethodService) {}

  /**
   * Get all available payment methods with pagination
   * GET /api/v1/payments/methods
   *
   * Query params:
   * - page: Page number (0-indexed, default: 0)
   * - limit: Items per page (default: 20, max: 100)
   * - currency: Filter by supported currency (e.g., USD, EUR)
   * - country: Filter by supported country (e.g., US, GB)
   * - type: Filter by method type (credit_card, bank_transfer, etc.)
   * - deposit: Filter methods that support deposits (true/false)
   * - withdrawal: Filter methods that support withdrawals (true/false)
   * - search: Search by name or code
   */
  @Get()
  @Public() // Payment methods can be viewed without auth
  @HttpCode(HttpStatus.OK)
  async getAllMethods(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('currency') currency?: string,
    @Query('country') country?: string,
    @Query('type') type?: PaymentMethodType,
    @Query('deposit') deposit?: string,
    @Query('withdrawal') withdrawal?: string,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
  ) {
    const options: PaymentMethodListOptions = {
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? Math.min(parseInt(limit, 10), 100) : 20,
    };

    if (currency) options.currency = currency;
    if (country) options.country = country;
    if (type) options.type = type;
    if (deposit !== undefined) options.supportsDeposit = deposit === 'true';
    if (withdrawal !== undefined) options.supportsWithdrawal = withdrawal === 'true';
    if (search) options.search = search;
    if (isActive !== undefined) options.isActive = isActive === 'true';

    return this.paymentMethodService.findAllPaginated(options);
  }

  /**
   * Get supported countries per payment method
   * GET /api/v1/payments/methods/countries
   */
  @Get('countries')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getCountriesByMethod() {
    return this.paymentMethodService.getCountriesByMethod();
  }

  /**
   * Get deposit methods for a currency
   * GET /api/v1/payments/methods/deposit
   */
  @Get('deposit')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getDepositMethods(
    @Query('currency') currency: string,
    @Query('country') country?: string,
  ) {
    if (!currency) {
      return { error: 'Currency is required' };
    }
    return this.paymentMethodService.getDepositMethods(currency, country);
  }

  /**
   * Get withdrawal methods for a currency
   * GET /api/v1/payments/methods/withdrawal
   */
  @Get('withdrawal')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getWithdrawalMethods(
    @Query('currency') currency: string,
    @Query('country') country?: string,
  ) {
    if (!currency) {
      return { error: 'Currency is required' };
    }
    return this.paymentMethodService.getWithdrawalMethods(currency, country);
  }

  /**
   * Get payment method by ID
   * GET /api/v1/payments/methods/:id
   */
  @Get(':id')
  @Public()
  @HttpCode(HttpStatus.OK)
  async getMethodById(@Param('id') id: string) {
    return this.paymentMethodService.findById(id);
  }

  /**
   * Calculate fee for a transaction
   * GET /api/v1/payments/methods/:id/fee
   */
  @Get(':id/fee')
  @HttpCode(HttpStatus.OK)
  async calculateFee(
    @Param('id') id: string,
    @Query('amount') amount: string,
    @Query('type') type: 'deposit' | 'withdrawal',
  ) {
    const method = await this.paymentMethodService.findById(id);
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return { error: 'Invalid amount' };
    }

    const feeResult = this.paymentMethodService.calculateFee(method, amountNum, type);

    return {
      amount: amountNum,
      transactionType: type,
      fee: {
        percent: feeResult.feePercent.toString(),
        fixed: feeResult.feeFixed.toString(),
        total: feeResult.totalFee.toString(),
      },
      netAmount: feeResult.netAmount.toString(),
    };
  }

  /**
   * Validate amount against method limits
   * GET /api/v1/payments/methods/:id/validate
   */
  @Get(':id/validate')
  @HttpCode(HttpStatus.OK)
  async validateAmount(
    @Param('id') id: string,
    @Query('amount') amount: string,
    @Query('type') type: 'deposit' | 'withdrawal',
  ) {
    const method = await this.paymentMethodService.findById(id);
    const amountNum = parseFloat(amount);

    if (isNaN(amountNum) || amountNum <= 0) {
      return { valid: false, error: 'Invalid amount' };
    }

    return this.paymentMethodService.validateAmount(method, amountNum, type);
  }
}
