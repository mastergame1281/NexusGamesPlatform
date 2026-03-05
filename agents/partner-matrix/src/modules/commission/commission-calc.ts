// agents/partner-matrix/src/modules/commission/commission-calc.ts

export interface DeductionConfig {
  platformFeePercentage?: number;
  paymentProcessingPercentage?: number;
  jackpotContributionPercentage?: number;
  providerRoyaltyPercentage?: number;
  taxPercentage?: number;
  licensingFeePercentage?: number;
  depositBonusPercentage?: number;
  bonusDeduction?: boolean;
  chargebackDeduction?: boolean;
  // Legacy flat amounts
  chargebacks?: number;
  bonuses?: number;
  adminFees?: number;
}

export interface DeductionBreakdown {
  platformFee: number;
  processingFee: number;
  jackpotFee: number;
  providerRoyalty: number;
  taxFee: number;
  licensingFee: number;
  depositBonusDeduction: number;
  bonusDeduction: number;
  chargebackDeduction: number;
}

export interface DeductionResult {
  netRevenue: number;
  totalDeductions: number;
  breakdown: DeductionBreakdown;
}

export interface ProductData {
  [product: string]: { bets: number; wins: number; ngr: number };
}

export interface ProductRates {
  [product: string]: number;
}

export interface CustomConfig {
  formula?: 'TURNOVER' | 'NGR';
  rate?: number;
  maxCommission?: number;
  minCommission?: number;
  deductions?: DeductionConfig;
  productRates?: ProductRates;
}

export interface RevShareResult {
  amount: number;
  newCarryover: number;
}

export interface HybridResult {
  revShare: number;
  cpa: number;
  total: number;
}

/**
 * Apply deductions to gross revenue.
 * Only applied when grossRevenue > 0 (industry standard).
 */
export function applyDeductions(
  grossRevenue: number,
  deductions: DeductionConfig,
  bonusAmount: number = 0,
  chargebackAmount: number = 0,
  depositAmount: number = 0,
): DeductionResult {
  const breakdown: DeductionBreakdown = {
    platformFee: 0,
    processingFee: 0,
    jackpotFee: 0,
    providerRoyalty: 0,
    taxFee: 0,
    licensingFee: 0,
    depositBonusDeduction: 0,
    bonusDeduction: 0,
    chargebackDeduction: 0,
  };

  if (grossRevenue <= 0) {
    return { netRevenue: grossRevenue, totalDeductions: 0, breakdown };
  }

  // Percentage-based fees
  breakdown.platformFee = grossRevenue * ((deductions.platformFeePercentage || 0) / 100);
  breakdown.processingFee = grossRevenue * ((deductions.paymentProcessingPercentage || 0) / 100);
  breakdown.jackpotFee = grossRevenue * ((deductions.jackpotContributionPercentage || 0) / 100);
  breakdown.providerRoyalty = grossRevenue * ((deductions.providerRoyaltyPercentage || 0) / 100);
  breakdown.taxFee = grossRevenue * ((deductions.taxPercentage || 0) / 100);
  breakdown.licensingFee = grossRevenue * ((deductions.licensingFeePercentage || 0) / 100);

  // Deposit bonus deduction: percentage of total deposits
  if (deductions.depositBonusPercentage && depositAmount > 0) {
    breakdown.depositBonusDeduction = depositAmount * (deductions.depositBonusPercentage / 100);
  }

  // Conditional deductions
  if (deductions.bonusDeduction && bonusAmount > 0) {
    breakdown.bonusDeduction = bonusAmount;
  }
  if (deductions.chargebackDeduction && chargebackAmount > 0) {
    breakdown.chargebackDeduction = chargebackAmount;
  }

  // Legacy flat amount deductions
  if (typeof deductions.chargebacks === 'number') {
    breakdown.chargebackDeduction += deductions.chargebacks;
  }
  if (typeof deductions.bonuses === 'number') {
    breakdown.bonusDeduction += deductions.bonuses;
  }
  if (typeof deductions.adminFees === 'number') {
    breakdown.platformFee += deductions.adminFees;
  }

  const totalDeductions =
    breakdown.platformFee +
    breakdown.processingFee +
    breakdown.jackpotFee +
    breakdown.providerRoyalty +
    breakdown.taxFee +
    breakdown.licensingFee +
    breakdown.depositBonusDeduction +
    breakdown.bonusDeduction +
    breakdown.chargebackDeduction;

  return {
    netRevenue: grossRevenue - totalDeductions,
    totalDeductions,
    breakdown,
  };
}

/**
 * Calculate product-specific commission using per-product rates.
 */
export function calcProductCommission(products: ProductData, rates: ProductRates): number {
  let total = 0;
  for (const [product, data] of Object.entries(products)) {
    const rate = rates[product];
    if (rate && data.ngr > 0) {
      total += data.ngr * (rate / 100);
    }
  }
  return total;
}

/**
 * Revenue share commission.
 * Applies carryover to commission amount (not revenue base).
 */
export function calcRevShare(
  netRevenue: number,
  rate: number,
  carryover: number,
  negativeCarryover: boolean,
): RevShareResult {
  let amount = netRevenue * (rate / 100);

  if (negativeCarryover) {
    amount += carryover;
  }

  let newCarryover = 0;
  if (amount < 0 && negativeCarryover) {
    newCarryover = amount;
    amount = 0;
  }

  return { amount, newCarryover };
}

/**
 * CPA commission — fixed amount if eligible.
 */
export function calcCPA(cpaAmount: number, isEligible: boolean): number {
  return isEligible ? cpaAmount : 0;
}

/**
 * Hybrid commission — CPA + RevShare combined.
 */
export function calcHybrid(
  netRevenue: number,
  revShareRate: number,
  cpaAmount: number,
  cpaEligible: boolean,
): HybridResult {
  const revShare = netRevenue * (revShareRate / 100);
  const cpa = cpaEligible ? cpaAmount : 0;
  return { revShare, cpa, total: revShare + cpa };
}

/**
 * Turnover-based commission — percentage of total bets.
 */
export function calcTurnover(totalBets: number, rate: number): number {
  return totalBets * (rate / 100);
}

/**
 * Custom deal commission — flexible formula.
 */
export function calcCustom(
  totalBets: number,
  netRevenue: number,
  config: CustomConfig,
): number {
  if (!config.formula || !config.rate) return 0;

  const base = config.formula === 'TURNOVER' ? totalBets : netRevenue;
  let amount = base * (config.rate / 100);

  if (config.maxCommission != null && amount > config.maxCommission) {
    amount = config.maxCommission;
  }
  if (config.minCommission != null && amount < config.minCommission) {
    amount = config.minCommission;
  }

  return amount;
}
