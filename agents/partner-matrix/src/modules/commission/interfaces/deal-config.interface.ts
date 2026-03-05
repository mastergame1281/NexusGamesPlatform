/**
 * DealConfig interface - represents the effective deal configuration
 * Used for both tier-based deals and custom override deals
 */
export interface DealConfig {
  dealType: 'REVENUE_SHARE' | 'CPA' | 'HYBRID' | 'TURNOVER';
  revSharePercentage?: number;
  turnoverPercentage?: number;
  cpaAmount?: number;
  cpaQualifyingDeposit?: number;
  hybridConfig?: HybridConfig;
  currency: string;
  calculationPeriod: 'DAILY' | 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY';
  negativeCarryover: boolean;
  highRollerExclusion?: boolean;
  highRollerThreshold?: number;
  productRates?: ProductRates;
  deductions?: Deductions;
  minPayoutAmount?: number;
  baseCurrency?: string;
  fxConversionTiming?: 'PER_TRANSACTION' | 'PERIOD_END';
}

export interface HybridConfig {
  cpaEnabled?: boolean;
  cpaAmount?: number;
  revSharePercentage?: number;
  cpaTrigger?: 'REGISTRATION' | 'FTD';
}

export interface ProductRates {
  [productCode: string]: number;
}

export interface Deductions {
  adminFee?: number;
  paymentProcessingFee?: number;
  chargebacks?: boolean;
  bonuses?: boolean;
  platformFeePercentage?: number;
  paymentProcessingPercentage?: number;
  depositBonusPercentage?: number;
  bonusDeduction?: boolean;
  chargebackDeduction?: boolean;
  jackpotContributionPercentage?: number;
  providerRoyaltyPercentage?: number;
  taxPercentage?: number;
  licensingFeePercentage?: number;
  [key: string]: number | boolean | undefined;
}

/**
 * Response for getEffectiveDeal - includes source information
 */
export interface EffectiveDealResponse {
  deal: DealConfig;
  source: 'custom' | 'tier';
  sourceId: string; // dealId or tierId
  sourceName: string; // deal name or tier name
}
