import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PaymentMethod,
  PaymentMethodStatus,
  PaymentMethodType,
} from '../entities/payment-method.entity';
import Decimal from 'decimal.js';

export interface PaymentMethodListOptions {
  page?: number;
  limit?: number;
  currency?: string;
  country?: string;
  type?: PaymentMethodType;
  supportsDeposit?: boolean;
  supportsWithdrawal?: boolean;
  includeInactive?: boolean;
  isActive?: boolean;
  search?: string;
}

export interface PaginatedPaymentMethodsResponse {
  data: PaymentMethodPublicResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaymentMethodPublicResponse {
  id: string;
  code: string;
  name: string;
  displayName: string;
  description?: string;
  type: PaymentMethodType;
  providerCode: string;
  supportedCurrencies: string[];
  limits: {
    minDeposit: string;
    maxDeposit: string | null;
    minWithdrawal: string;
    maxWithdrawal: string | null;
  };
  fees: {
    depositPercent: string;
    depositFixed: string;
    withdrawalPercent: string;
    withdrawalFixed: string;
  };
  processingTime: {
    deposit: string | null;
    withdrawal: string | null;
  };
  supportsDeposit: boolean;
  supportsWithdrawal: boolean;
  requiresKyc: boolean;
  kycLevelRequired: string | null;
  iconUrl: string | null;
  displayOrder: number;
  formFields?: any[];
}

@Injectable()
export class PaymentMethodService {
  private readonly logger = new Logger(PaymentMethodService.name);

  constructor(
    @InjectRepository(PaymentMethod)
    private readonly paymentMethodRepo: Repository<PaymentMethod>,
  ) {}

  /**
   * Get all available payment methods (without pagination - legacy)
   */
  async findAll(options: PaymentMethodListOptions = {}): Promise<PaymentMethodPublicResponse[]> {
    const result = await this.findAllPaginated(options);
    return result.data;
  }

  /**
   * Get all available payment methods with pagination
   */
  async findAllPaginated(options: PaymentMethodListOptions = {}): Promise<PaginatedPaymentMethodsResponse> {
    const { page = 0, limit = 20, search } = options;

    const queryBuilder = this.paymentMethodRepo
      .createQueryBuilder('pm')
      .leftJoinAndSelect('pm.provider', 'provider');

    // Base active filter - use actual DB column names (snake_case)
    if (options.isActive !== false) {
      queryBuilder.where('pm.is_active = :isActive', { isActive: true });
    }

    if (!options.includeInactive) {
      queryBuilder.andWhere('pm.status = :status', {
        status: PaymentMethodStatus.ACTIVE,
      });
      queryBuilder.andWhere('(provider.is_active = :providerActive OR provider.id IS NULL)', {
        providerActive: true,
      });
    }

    if (options.currency) {
      // simple-array is stored as comma-separated TEXT, use LIKE for matching
      queryBuilder.andWhere(
        '(pm.supported_currencies LIKE :currencyPattern OR pm.supported_currencies = :currency)',
        {
          currency: options.currency.toUpperCase(),
          currencyPattern: `%${options.currency.toUpperCase()}%`,
        },
      );
    }

    if (options.country) {
      // simple-array is stored as comma-separated TEXT, use LIKE for matching
      queryBuilder.andWhere(
        '(pm.supported_countries = \'\' OR pm.supported_countries IS NULL OR pm.supported_countries LIKE :countryPattern OR pm.supported_countries = :country)',
        {
          country: options.country.toUpperCase(),
          countryPattern: `%${options.country.toUpperCase()}%`,
        },
      );
    }

    if (options.type) {
      queryBuilder.andWhere('pm.type = :type', { type: options.type });
    }

    if (options.supportsDeposit !== undefined) {
      queryBuilder.andWhere('pm.supportsDeposit = :supportsDeposit', {
        supportsDeposit: options.supportsDeposit,
      });
    }

    if (options.supportsWithdrawal !== undefined) {
      queryBuilder.andWhere('pm.supportsWithdrawal = :supportsWithdrawal', {
        supportsWithdrawal: options.supportsWithdrawal,
      });
    }

    if (search) {
      queryBuilder.andWhere(
        '(pm.name ILIKE :search OR pm.displayName ILIKE :search OR pm.code ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    queryBuilder.orderBy('pm.displayOrder', 'ASC');

    // Get total count
    const total = await queryBuilder.getCount();

    // Apply pagination
    queryBuilder.skip(page * limit).take(limit);

    const methods = await queryBuilder.getMany();

    return {
      data: methods.map((m) => this.toPublicResponse(m)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get payment method by ID
   */
  async findById(id: string): Promise<PaymentMethod> {
    const method = await this.paymentMethodRepo.findOne({
      where: { id },
      relations: ['provider'],
    });

    if (!method) {
      throw new NotFoundException(`Payment method ${id} not found`);
    }

    return method;
  }

  /**
   * Get payment method by code
   */
  async findByCode(code: string): Promise<PaymentMethod | null> {
    return this.paymentMethodRepo.findOne({
      where: { code },
      relations: ['provider'],
    });
  }

  /**
   * Get deposit methods for a currency/country
   */
  async getDepositMethods(
    currency: string,
    country?: string,
  ): Promise<PaymentMethodPublicResponse[]> {
    return this.findAll({
      currency,
      country,
      supportsDeposit: true,
    });
  }

  /**
   * Get withdrawal methods for a currency/country
   */
  async getWithdrawalMethods(
    currency: string,
    country?: string,
  ): Promise<PaymentMethodPublicResponse[]> {
    return this.findAll({
      currency,
      country,
      supportsWithdrawal: true,
    });
  }

  /**
   * Calculate fee for a transaction
   */
  calculateFee(
    method: PaymentMethod,
    amount: number,
    transactionType: 'deposit' | 'withdrawal',
  ): { feePercent: Decimal; feeFixed: Decimal; totalFee: Decimal; netAmount: Decimal } {
    const feePercent =
      transactionType === 'deposit'
        ? new Decimal(method.depositFeePercent || 0)
        : new Decimal(method.withdrawalFeePercent || 0);

    const feeFixed =
      transactionType === 'deposit'
        ? new Decimal(method.depositFeeFixed || 0)
        : new Decimal(method.withdrawalFeeFixed || 0);

    const percentFee = new Decimal(amount).times(feePercent).div(100);
    const totalFee = percentFee.plus(feeFixed);
    const netAmount = new Decimal(amount).minus(totalFee);

    return {
      feePercent,
      feeFixed,
      totalFee,
      netAmount: netAmount.lt(0) ? new Decimal(0) : netAmount,
    };
  }

  /**
   * Validate amount against method limits
   */
  validateAmount(
    method: PaymentMethod,
    amount: number,
    transactionType: 'deposit' | 'withdrawal',
  ): { valid: boolean; error?: string } {
    const amountDecimal = new Decimal(amount);

    if (transactionType === 'deposit') {
      const min = new Decimal(method.minDeposit || 0);
      const max = method.maxDeposit ? new Decimal(method.maxDeposit) : null;

      if (amountDecimal.lt(min)) {
        return {
          valid: false,
          error: `Minimum deposit amount is ${min.toFixed(2)}`,
        };
      }

      if (max && amountDecimal.gt(max)) {
        return {
          valid: false,
          error: `Maximum deposit amount is ${max.toFixed(2)}`,
        };
      }
    } else {
      const min = new Decimal(method.minWithdrawal || 0);
      const max = method.maxWithdrawal ? new Decimal(method.maxWithdrawal) : null;

      if (amountDecimal.lt(min)) {
        return {
          valid: false,
          error: `Minimum withdrawal amount is ${min.toFixed(2)}`,
        };
      }

      if (max && amountDecimal.gt(max)) {
        return {
          valid: false,
          error: `Maximum withdrawal amount is ${max.toFixed(2)}`,
        };
      }
    }

    return { valid: true };
  }

  /**
   * Get supported countries grouped by payment method
   */
  async getCountriesByMethod(): Promise<{
    methods: Array<{
      methodId: string;
      code: string;
      name: string;
      displayName: string;
      type: PaymentMethodType;
      supportedCountries: string[];
    }>;
  }> {
    const methods = await this.paymentMethodRepo.find({
      where: { isActive: true, status: PaymentMethodStatus.ACTIVE },
      order: { displayOrder: 'ASC' },
    });

    return {
      methods: methods.map((m) => ({
        methodId: m.id,
        code: m.code,
        name: m.name,
        displayName: m.displayName,
        type: m.type,
        supportedCountries: m.supportedCountries?.filter((c) => c.length > 0) || [],
      })),
    };
  }

  /**
   * Create a new payment method
   */
  async create(data: Partial<PaymentMethod>): Promise<PaymentMethod> {
    const method = this.paymentMethodRepo.create(data);
    return this.paymentMethodRepo.save(method);
  }

  /**
   * Update payment method
   */
  async update(id: string, data: Partial<PaymentMethod>): Promise<PaymentMethod> {
    await this.paymentMethodRepo.update(id, data);
    return this.findById(id);
  }

  /**
   * Soft delete payment method
   */
  async delete(id: string): Promise<void> {
    await this.paymentMethodRepo.update(id, {
      isActive: false,
      status: PaymentMethodStatus.DEPRECATED,
    });
  }

  /**
   * Convert to public response format
   */
  private toPublicResponse(method: PaymentMethod): PaymentMethodPublicResponse {
    return {
      id: method.id,
      code: method.code,
      name: method.name,
      displayName: method.displayName,
      description: method.description,
      type: method.type,
      providerCode: method.provider?.code || 'unknown',
      supportedCurrencies: method.supportedCurrencies,
      limits: {
        minDeposit: method.minDeposit,
        maxDeposit: method.maxDeposit,
        minWithdrawal: method.minWithdrawal,
        maxWithdrawal: method.maxWithdrawal,
      },
      fees: {
        depositPercent: method.depositFeePercent,
        depositFixed: method.depositFeeFixed,
        withdrawalPercent: method.withdrawalFeePercent,
        withdrawalFixed: method.withdrawalFeeFixed,
      },
      processingTime: {
        deposit: method.depositProcessingTime,
        withdrawal: method.withdrawalProcessingTime,
      },
      supportsDeposit: method.supportsDeposit,
      supportsWithdrawal: method.supportsWithdrawal,
      requiresKyc: method.requiresKyc,
      kycLevelRequired: method.kycLevelRequired,
      iconUrl: method.iconUrl,
      displayOrder: method.displayOrder,
      formFields: method.formFields,
    };
  }
}
