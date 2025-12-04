import {
  Injectable,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantConfig } from './entities/tenant-config.entity';
import { Tenant } from './entities/tenant.entity';
import { TenantConfigService, TIER_QUOTAS } from './tenant-config.service';

export interface CurrencyDisplayFormat {
  symbol: string;
  symbolPosition: 'before' | 'after';
  decimalSeparator: string;
  thousandsSeparator: string;
  decimalPlaces: number;
}

export interface ExchangeRate {
  from: string;
  to: string;
  rate: number;
  lastUpdated: Date;
}

export interface CurrencyConfig {
  default: string;
  supported: string[];
  rates: Record<string, number>; // Rates relative to default currency
  displayFormats: Record<string, CurrencyDisplayFormat>;
}

/**
 * Default display formats for common currencies
 */
const DEFAULT_CURRENCY_FORMATS: Record<string, CurrencyDisplayFormat> = {
  USD: {
    symbol: '$',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 2,
  },
  EUR: {
    symbol: '€',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 2,
  },
  GBP: {
    symbol: '£',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 2,
  },
  JPY: {
    symbol: '¥',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 0,
  },
  BTC: {
    symbol: '₿',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 8,
  },
  ETH: {
    symbol: 'Ξ',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 8,
  },
  USDT: {
    symbol: '₮',
    symbolPosition: 'before',
    decimalSeparator: '.',
    thousandsSeparator: ',',
    decimalPlaces: 2,
  },
};

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger(CurrencyService.name);

  constructor(
    @InjectRepository(TenantConfig)
    private readonly configRepository: Repository<TenantConfig>,
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    private readonly tenantConfigService: TenantConfigService,
  ) {}

  /**
   * Get tenant currency configuration
   */
  async getCurrencyConfig(tenantId: string): Promise<CurrencyConfig> {
    const config = await this.tenantConfigService.getConfig(tenantId);

    return {
      default: config.currencies.default,
      supported: config.currencies.supported,
      rates: (config.currencies as any).rates || {},
      displayFormats: (config.currencies as any).displayFormats || this.getDefaultFormats(config.currencies.supported),
    };
  }

  /**
   * Add currency to tenant
   */
  async addCurrency(
    tenantId: string,
    currency: string,
    rate?: number,
    displayFormat?: CurrencyDisplayFormat,
  ): Promise<CurrencyConfig> {
    const config = await this.tenantConfigService.getConfig(tenantId);
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });

    if (!tenant) {
      throw new BadRequestException('Tenant not found');
    }

    // Validate tier quota
    const quota = TIER_QUOTAS[tenant.tier];
    const currentCurrencyCount = config.currencies.supported.length;

    if (quota.maxCurrencies !== -1 && currentCurrencyCount >= quota.maxCurrencies) {
      throw new BadRequestException(
        `${tenant.tier} tier allows maximum ${quota.maxCurrencies} currencies. Upgrade to add more.`,
      );
    }

    // Check if currency already exists
    if (config.currencies.supported.includes(currency)) {
      throw new BadRequestException(`Currency ${currency} is already supported`);
    }

    // Validate currency code format
    if (!/^[A-Z]{3,4}$/.test(currency)) {
      throw new BadRequestException(
        'Invalid currency code. Must be 3-4 uppercase letters (e.g., USD, BTC)',
      );
    }

    // Update supported currencies
    const supported = [...config.currencies.supported, currency];

    // Update rates
    const rates = (config.currencies as any).rates || {};
    if (rate !== undefined) {
      rates[currency] = rate;
    } else {
      // Default rate of 1:1 if not specified
      rates[currency] = 1.0;
    }

    // Update display formats
    const displayFormats = (config.currencies as any).displayFormats || {};
    displayFormats[currency] = displayFormat || DEFAULT_CURRENCY_FORMATS[currency] || {
      symbol: currency,
      symbolPosition: 'before',
      decimalSeparator: '.',
      thousandsSeparator: ',',
      decimalPlaces: 2,
    };

    // Update config
    await this.tenantConfigService.updateConfig(tenantId, {
      currencies: {
        ...config.currencies,
        supported,
        rates,
        displayFormats,
      } as any,
    });

    this.logger.log(`Currency ${currency} added to tenant ${tenantId}`);

    return {
      default: config.currencies.default,
      supported,
      rates,
      displayFormats,
    };
  }

  /**
   * Remove currency from tenant
   */
  async removeCurrency(tenantId: string, currency: string): Promise<CurrencyConfig> {
    const config = await this.tenantConfigService.getConfig(tenantId);

    // Cannot remove default currency
    if (config.currencies.default === currency) {
      throw new BadRequestException(
        'Cannot remove default currency. Change default currency first.',
      );
    }

    // Check if currency exists
    if (!config.currencies.supported.includes(currency)) {
      throw new BadRequestException(`Currency ${currency} is not supported`);
    }

    // Remove currency
    const supported = config.currencies.supported.filter((c) => c !== currency);
    const rates = { ...(config.currencies as any).rates };
    delete rates[currency];

    const displayFormats = { ...(config.currencies as any).displayFormats };
    delete displayFormats[currency];

    // Update config
    await this.tenantConfigService.updateConfig(tenantId, {
      currencies: {
        ...config.currencies,
        supported,
        rates,
        displayFormats,
      } as any,
    });

    this.logger.log(`Currency ${currency} removed from tenant ${tenantId}`);

    return {
      default: config.currencies.default,
      supported,
      rates,
      displayFormats,
    };
  }

  /**
   * Update exchange rate for a currency
   */
  async updateExchangeRate(
    tenantId: string,
    currency: string,
    rate: number,
  ): Promise<void> {
    const config = await this.tenantConfigService.getConfig(tenantId);

    // Validate currency is supported
    if (!config.currencies.supported.includes(currency)) {
      throw new BadRequestException(`Currency ${currency} is not supported`);
    }

    // Validate rate
    if (rate <= 0) {
      throw new BadRequestException('Exchange rate must be greater than 0');
    }

    const rates = { ...(config.currencies as any).rates, [currency]: rate };

    await this.tenantConfigService.updateConfig(tenantId, {
      currencies: {
        ...config.currencies,
        rates,
      } as any,
    });

    this.logger.log(`Exchange rate updated for ${currency}: ${rate} (tenant ${tenantId})`);
  }

  /**
   * Update display format for a currency
   */
  async updateDisplayFormat(
    tenantId: string,
    currency: string,
    format: CurrencyDisplayFormat,
  ): Promise<void> {
    const config = await this.tenantConfigService.getConfig(tenantId);

    // Validate currency is supported
    if (!config.currencies.supported.includes(currency)) {
      throw new BadRequestException(`Currency ${currency} is not supported`);
    }

    const displayFormats = {
      ...(config.currencies as any).displayFormats,
      [currency]: format,
    };

    await this.tenantConfigService.updateConfig(tenantId, {
      currencies: {
        ...config.currencies,
        displayFormats,
      } as any,
    });

    this.logger.log(`Display format updated for ${currency} (tenant ${tenantId})`);
  }

  /**
   * Convert amount from one currency to another
   */
  async convertCurrency(
    tenantId: string,
    amount: number,
    fromCurrency: string,
    toCurrency: string,
  ): Promise<number> {
    if (fromCurrency === toCurrency) {
      return amount;
    }

    const config = await this.getCurrencyConfig(tenantId);

    // Validate currencies are supported
    if (!config.supported.includes(fromCurrency)) {
      throw new BadRequestException(`Currency ${fromCurrency} is not supported`);
    }
    if (!config.supported.includes(toCurrency)) {
      throw new BadRequestException(`Currency ${toCurrency} is not supported`);
    }

    const fromRate = config.rates[fromCurrency] || 1;
    const toRate = config.rates[toCurrency] || 1;

    // Convert: amount in fromCurrency -> default currency -> toCurrency
    const inDefaultCurrency = amount / fromRate;
    const converted = inDefaultCurrency * toRate;

    return converted;
  }

  /**
   * Format amount for display
   */
  formatAmount(
    amount: number,
    currency: string,
    format?: CurrencyDisplayFormat,
  ): string {
    const displayFormat = format || DEFAULT_CURRENCY_FORMATS[currency] || {
      symbol: currency,
      symbolPosition: 'before',
      decimalSeparator: '.',
      thousandsSeparator: ',',
      decimalPlaces: 2,
    };

    // Round to decimal places
    const rounded = amount.toFixed(displayFormat.decimalPlaces);

    // Split into integer and decimal parts
    const [integerPart, decimalPart] = rounded.split('.');

    // Add thousands separators
    const formattedInteger = integerPart.replace(
      /\B(?=(\d{3})+(?!\d))/g,
      displayFormat.thousandsSeparator,
    );

    // Construct formatted amount
    const formattedAmount = decimalPart
      ? `${formattedInteger}${displayFormat.decimalSeparator}${decimalPart}`
      : formattedInteger;

    // Add currency symbol
    return displayFormat.symbolPosition === 'before'
      ? `${displayFormat.symbol}${formattedAmount}`
      : `${formattedAmount}${displayFormat.symbol}`;
  }

  /**
   * Validate currency against tenant's supported list
   */
  async validateCurrency(tenantId: string, currency: string): Promise<boolean> {
    const config = await this.getCurrencyConfig(tenantId);
    return config.supported.includes(currency);
  }

  /**
   * Get default display formats for currencies
   */
  private getDefaultFormats(currencies: string[]): Record<string, CurrencyDisplayFormat> {
    const formats: Record<string, CurrencyDisplayFormat> = {};

    for (const currency of currencies) {
      formats[currency] = DEFAULT_CURRENCY_FORMATS[currency] || {
        symbol: currency,
        symbolPosition: 'before',
        decimalSeparator: '.',
        thousandsSeparator: ',',
        decimalPlaces: 2,
      };
    }

    return formats;
  }
}
