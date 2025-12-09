import { Injectable } from '@nestjs/common';
import {
  GSC_CURRENCY_RATIOS,
  INTERNAL_TO_GSC_CURRENCY,
  GSC_TO_INTERNAL_CURRENCY,
  SUPPORTED_CURRENCIES
} from './gsc.config';

/**
 * GSC Currency Service
 *
 * Handles currency conversions between internal amounts and GSC amounts.
 * Some currencies like IDR, VND use 1:1000 ratios in GSC.
 */
@Injectable()
export class GscCurrencyService {
  /**
   * Convert from internal amount to GSC amount based on requested GSC currency
   * Example: IDR 10000 internal with gscCurrency=IDR2 -> 10 in GSC response
   * Example: IDR 10000 internal with gscCurrency=IDR -> 10000 in GSC response
   * GSC expects 4 decimal precision for ratio currencies
   */
  toGscAmount(amount: number, gscCurrency: string): number {
    const ratio = GSC_CURRENCY_RATIOS[gscCurrency] || 1;
    const result = amount / ratio;
    // Round to 4 decimal places for GSC compatibility
    return Math.round(result * 10000) / 10000;
  }

  /**
   * Convert from GSC amount to internal amount
   * Example: IDR2 1 in GSC -> IDR 1000 internal
   */
  fromGscAmount(amount: number, gscCurrency: string): number {
    const ratio = GSC_CURRENCY_RATIOS[gscCurrency] || 1;
    return amount * ratio;
  }

  /**
   * Get GSC currency code from internal currency
   */
  toGscCurrency(internalCurrency: string): string {
    return INTERNAL_TO_GSC_CURRENCY[internalCurrency] || internalCurrency;
  }

  /**
   * Get internal currency from GSC currency code
   */
  fromGscCurrency(gscCurrency: string): string {
    return GSC_TO_INTERNAL_CURRENCY[gscCurrency] || gscCurrency;
  }

  /**
   * Check if currency uses ratio conversion
   */
  hasRatio(currency: string): boolean {
    const gscCurrency = this.toGscCurrency(currency);
    return gscCurrency in GSC_CURRENCY_RATIOS;
  }

  /**
   * Get the ratio for a currency
   */
  getRatio(currency: string): number {
    const gscCurrency = this.toGscCurrency(currency);
    return GSC_CURRENCY_RATIOS[gscCurrency] || 1;
  }

  /**
   * Check if currency is supported
   */
  isSupportedCurrency(currency: string): boolean {
    return SUPPORTED_CURRENCIES.includes(currency);
  }
}
