// agents/partner-matrix/src/modules/commission/commission-calc.spec.ts

import {
  applyDeductions,
  calcRevShare,
  calcCPA,
  calcHybrid,
  calcTurnover,
  calcCustom,
  calcProductCommission,
} from './commission-calc';

describe('CommissionCalc', () => {
  describe('applyDeductions', () => {
    it('should return zero deductions when grossRevenue <= 0', () => {
      const result = applyDeductions(-100, { platformFeePercentage: 10 });
      expect(result.netRevenue).toBe(-100);
      expect(result.totalDeductions).toBe(0);
    });

    it('should apply percentage-based fees', () => {
      const result = applyDeductions(1000, {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2,
      });
      expect(result.netRevenue).toBe(930); // 1000 - 50 - 20
      expect(result.totalDeductions).toBe(70);
      expect(result.breakdown.platformFee).toBe(50);
      expect(result.breakdown.processingFee).toBe(20);
    });

    it('should apply bonus deduction when enabled', () => {
      const result = applyDeductions(1000, { bonusDeduction: true }, 100);
      expect(result.netRevenue).toBe(900);
      expect(result.breakdown.bonusDeduction).toBe(100);
    });

    it('should not apply bonus deduction when disabled', () => {
      const result = applyDeductions(1000, { bonusDeduction: false }, 100);
      expect(result.netRevenue).toBe(1000);
    });

    it('should apply all iGaming deductions', () => {
      const result = applyDeductions(10000, {
        platformFeePercentage: 5,
        paymentProcessingPercentage: 2,
        jackpotContributionPercentage: 1,
        providerRoyaltyPercentage: 3,
        taxPercentage: 10,
        licensingFeePercentage: 1,
      });
      // Total = 5+2+1+3+10+1 = 22%
      expect(result.totalDeductions).toBe(2200);
      expect(result.netRevenue).toBe(7800);
    });

    it('should handle legacy flat deductions', () => {
      const result = applyDeductions(1000, {
        chargebacks: 50,
        bonuses: 30,
        adminFees: 20,
      });
      expect(result.totalDeductions).toBe(100);
      expect(result.netRevenue).toBe(900);
    });
  });

  describe('calcRevShare', () => {
    it('should calculate basic rev share', () => {
      const result = calcRevShare(1000, 30, 0, false);
      expect(result.amount).toBe(300);
      expect(result.newCarryover).toBe(0);
    });

    it('should apply positive carryover', () => {
      const result = calcRevShare(1000, 30, -100, true);
      // 300 + (-100) = 200
      expect(result.amount).toBe(200);
      expect(result.newCarryover).toBe(0);
    });

    it('should create negative carryover when commission goes negative', () => {
      const result = calcRevShare(100, 30, -500, true);
      // 30 + (-500) = -470
      expect(result.amount).toBe(0);
      expect(result.newCarryover).toBe(-470);
    });

    it('should ignore carryover when negativeCarryover is false', () => {
      const result = calcRevShare(1000, 30, -500, false);
      expect(result.amount).toBe(300);
      expect(result.newCarryover).toBe(0);
    });

    it('should handle zero revenue', () => {
      const result = calcRevShare(0, 30, 0, true);
      expect(result.amount).toBe(0);
    });

    it('should handle negative revenue without carryover enabled', () => {
      const result = calcRevShare(-500, 30, 0, false);
      expect(result.amount).toBe(-150);
      expect(result.newCarryover).toBe(0);
    });
  });

  describe('calcCPA', () => {
    it('should return amount when eligible', () => {
      expect(calcCPA(50, true)).toBe(50);
    });

    it('should return 0 when not eligible', () => {
      expect(calcCPA(50, false)).toBe(0);
    });
  });

  describe('calcHybrid', () => {
    it('should combine revshare and CPA', () => {
      const result = calcHybrid(1000, 30, 50, true);
      expect(result.revShare).toBe(300);
      expect(result.cpa).toBe(50);
      expect(result.total).toBe(350);
    });

    it('should skip CPA when not eligible', () => {
      const result = calcHybrid(1000, 30, 50, false);
      expect(result.cpa).toBe(0);
      expect(result.total).toBe(300);
    });
  });

  describe('calcTurnover', () => {
    it('should calculate turnover commission', () => {
      expect(calcTurnover(50000, 2)).toBe(1000);
    });

    it('should return 0 for zero bets', () => {
      expect(calcTurnover(0, 2)).toBe(0);
    });
  });

  describe('calcCustom', () => {
    it('should calculate NGR-based custom deal', () => {
      expect(calcCustom(10000, 1000, { formula: 'NGR', rate: 25 })).toBe(250);
    });

    it('should calculate turnover-based custom deal', () => {
      expect(calcCustom(10000, 1000, { formula: 'TURNOVER', rate: 2 })).toBe(200);
    });

    it('should apply max cap', () => {
      expect(calcCustom(100000, 10000, { formula: 'NGR', rate: 50, maxCommission: 1000 })).toBe(1000);
    });

    it('should apply min floor', () => {
      expect(calcCustom(100, 10, { formula: 'NGR', rate: 5, minCommission: 100 })).toBe(100);
    });

    it('should return 0 when no config', () => {
      expect(calcCustom(10000, 1000, {})).toBe(0);
    });
  });

  describe('calcProductCommission', () => {
    it('should calculate per-product commissions', () => {
      const products = {
        casino: { bets: 5000, wins: 4000, ngr: 1000 },
        sports: { bets: 3000, wins: 2500, ngr: 500 },
      };
      const rates = { casino: 30, sports: 25 };
      // casino: 1000*0.30=300, sports: 500*0.25=125
      expect(calcProductCommission(products, rates)).toBe(425);
    });

    it('should skip products with zero or negative NGR', () => {
      const products = {
        casino: { bets: 5000, wins: 6000, ngr: -1000 },
        sports: { bets: 3000, wins: 2500, ngr: 500 },
      };
      const rates = { casino: 30, sports: 25 };
      expect(calcProductCommission(products, rates)).toBe(125);
    });

    it('should skip products without rates', () => {
      const products = {
        casino: { bets: 5000, wins: 4000, ngr: 1000 },
        poker: { bets: 1000, wins: 800, ngr: 200 },
      };
      const rates = { casino: 30 };
      expect(calcProductCommission(products, rates)).toBe(300);
    });
  });
});
