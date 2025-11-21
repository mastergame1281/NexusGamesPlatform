import { Injectable } from '@nestjs/common';
import {
  GSC_CURRENCY_RATIOS,
  INTERNAL_TO_GSC_CURRENCY,
  GSC_TO_INTERNAL_CURRENCY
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
   * Convert from internal amount to GSC amount
   * Example: IDR 1000 internal -> IDR2 1 in GSC
   */
  toGscAmount(amount: number, internalCurrency: string): number {
    const gscCurrency = this.toGscCurrency(internalCurrency);
    const ratio = GSC_CURRENCY_RATIOS[gscCurrency] || 1;
    return amount / ratio;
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
}
