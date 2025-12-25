import { Test, TestingModule } from '@nestjs/testing';
import Decimal from 'decimal.js';

describe('Fee Calculation Tests', () => {
  describe('Stripe Fee Calculation', () => {
    const calculateStripeFee = (amount: number): Decimal => {
      // Stripe: 2.9% + $0.30
      return new Decimal(amount).times(0.029).plus(0.30);
    };

    it('should calculate correct fee for $100 transaction', () => {
      const amount = 100;
      const fee = calculateStripeFee(amount);

      expect(fee.toNumber()).toBe(3.20); // 100 * 0.029 + 0.30 = 3.20
    });

    it('should calculate correct fee for $50 transaction', () => {
      const amount = 50;
      const fee = calculateStripeFee(amount);

      expect(fee.toNumber()).toBe(1.75); // 50 * 0.029 + 0.30 = 1.75
    });

    it('should calculate correct fee for $1000 transaction', () => {
      const amount = 1000;
      const fee = calculateStripeFee(amount);

      expect(fee.toNumber()).toBe(29.30); // 1000 * 0.029 + 0.30 = 29.30
    });

    it('should handle small amounts correctly', () => {
      const amount = 1;
      const fee = calculateStripeFee(amount);

      expect(fee.toNumber()).toBe(0.33); // 1 * 0.029 + 0.30 = 0.33
    });

    it('should handle large amounts correctly', () => {
      const amount = 10000;
      const fee = calculateStripeFee(amount);

      expect(fee.toNumber()).toBe(290.30); // 10000 * 0.029 + 0.30 = 290.30
    });
  });

  describe('PayPal Fee Calculation', () => {
    const calculatePayPalFee = (amount: number): Decimal => {
      // PayPal: 3.49% + $0.49 for standard transactions
      return new Decimal(amount).times(0.0349).plus(0.49);
    };

    it('should calculate correct fee for $100 transaction', () => {
      const amount = 100;
      const fee = calculatePayPalFee(amount);

      expect(fee.toNumber()).toBe(3.98); // 100 * 0.0349 + 0.49 = 3.98
    });

    it('should calculate correct fee for $200 transaction', () => {
      const amount = 200;
      const fee = calculatePayPalFee(amount);

      expect(fee.toNumber()).toBe(7.47); // 200 * 0.0349 + 0.49 = 7.47
    });

    it('should calculate correct fee for $500 transaction', () => {
      const amount = 500;
      const fee = calculatePayPalFee(amount);

      expect(fee.toNumber()).toBe(17.94); // 500 * 0.0349 + 0.49 = 17.94
    });

    it('should handle micropayments', () => {
      const amount = 5;
      const fee = calculatePayPalFee(amount);

      expect(fee.toNumber()).toBeCloseTo(0.66, 2); // 5 * 0.0349 + 0.49 = 0.66
    });
  });

  describe('Crypto Fee Calculation', () => {
    const calculateCryptoFee = (amount: number, currency: string): Decimal => {
      // Crypto: Flat 1% fee for all crypto transactions
      return new Decimal(amount).times(0.01);
    };

    it('should calculate correct fee for Bitcoin transaction', () => {
      const amount = 1; // 1 BTC
      const fee = calculateCryptoFee(amount, 'BTC');

      expect(fee.toNumber()).toBe(0.01); // 1 * 0.01 = 0.01 BTC
    });

    it('should calculate correct fee for Ethereum transaction', () => {
      const amount = 10; // 10 ETH
      const fee = calculateCryptoFee(amount, 'ETH');

      expect(fee.toNumber()).toBe(0.1); // 10 * 0.01 = 0.1 ETH
    });

    it('should calculate correct fee for USDT transaction', () => {
      const amount = 1000; // 1000 USDT
      const fee = calculateCryptoFee(amount, 'USDT');

      expect(fee.toNumber()).toBe(10); // 1000 * 0.01 = 10 USDT
    });

    it('should handle fractional crypto amounts', () => {
      const amount = 0.005; // 0.005 BTC
      const fee = calculateCryptoFee(amount, 'BTC');

      expect(fee.toNumber()).toBe(0.00005); // 0.005 * 0.01 = 0.00005 BTC
    });
  });

  describe('Net Amount Calculation', () => {
    it('should calculate net amount after Stripe fee', () => {
      const grossAmount = new Decimal(100);
      const fee = grossAmount.times(0.029).plus(0.30);
      const netAmount = grossAmount.minus(fee);

      expect(netAmount.toNumber()).toBe(96.80); // 100 - 3.20 = 96.80
    });

    it('should calculate net amount after PayPal fee', () => {
      const grossAmount = new Decimal(100);
      const fee = grossAmount.times(0.0349).plus(0.49);
      const netAmount = grossAmount.minus(fee);

      expect(netAmount.toNumber()).toBe(96.02); // 100 - 3.98 = 96.02
    });

    it('should calculate net amount after Crypto fee', () => {
      const grossAmount = new Decimal(1);
      const fee = grossAmount.times(0.01);
      const netAmount = grossAmount.minus(fee);

      expect(netAmount.toNumber()).toBe(0.99); // 1 - 0.01 = 0.99
    });
  });

  describe('Fee Comparison', () => {
    it('should show Stripe is cheaper for small amounts', () => {
      const amount = 10;

      const stripeFee = new Decimal(amount).times(0.029).plus(0.30);
      const paypalFee = new Decimal(amount).times(0.0349).plus(0.49);

      expect(stripeFee.toNumber()).toBeLessThan(paypalFee.toNumber());
    });

    it('should show crypto has lowest fee for large amounts', () => {
      const amount = 10000;

      const stripeFee = new Decimal(amount).times(0.029).plus(0.30);
      const paypalFee = new Decimal(amount).times(0.0349).plus(0.49);
      const cryptoFee = new Decimal(amount).times(0.01);

      expect(cryptoFee.toNumber()).toBeLessThan(stripeFee.toNumber());
      expect(cryptoFee.toNumber()).toBeLessThan(paypalFee.toNumber());
    });
  });

  describe('Withdrawal Fee Calculation', () => {
    const calculateWithdrawalFee = (amount: number, method: string): Decimal => {
      // Withdrawal fees are typically fixed
      const fees: Record<string, number> = {
        bank_transfer: 2.50,
        paypal: 1.00,
        crypto: 0.0005, // Network fee
      };

      return new Decimal(fees[method] || 0);
    };

    it('should calculate bank transfer withdrawal fee', () => {
      const fee = calculateWithdrawalFee(100, 'bank_transfer');
      expect(fee.toNumber()).toBe(2.50);
    });

    it('should calculate PayPal withdrawal fee', () => {
      const fee = calculateWithdrawalFee(50, 'paypal');
      expect(fee.toNumber()).toBe(1.00);
    });

    it('should calculate crypto withdrawal fee', () => {
      const fee = calculateWithdrawalFee(1, 'crypto');
      expect(fee.toNumber()).toBe(0.0005);
    });
  });

  describe('Currency Conversion Fees', () => {
    const calculateConversionFee = (amount: number, fromCurrency: string, toCurrency: string): Decimal => {
      if (fromCurrency === toCurrency) {
        return new Decimal(0);
      }
      // 2% conversion fee
      return new Decimal(amount).times(0.02);
    };

    it('should not charge fee for same currency', () => {
      const fee = calculateConversionFee(100, 'USD', 'USD');
      expect(fee.toNumber()).toBe(0);
    });

    it('should charge 2% for currency conversion', () => {
      const fee = calculateConversionFee(100, 'USD', 'EUR');
      expect(fee.toNumber()).toBe(2.00);
    });

    it('should calculate conversion fee for large amounts', () => {
      const fee = calculateConversionFee(5000, 'GBP', 'USD');
      expect(fee.toNumber()).toBe(100.00);
    });
  });

  describe('Tiered Fee Structure', () => {
    const calculateTieredFee = (amount: number): Decimal => {
      // Tiered pricing: lower % for higher volumes
      let rate = 0.029; // Base rate

      if (amount > 10000) {
        rate = 0.020; // 2% for amounts over $10,000
      } else if (amount > 5000) {
        rate = 0.025; // 2.5% for amounts over $5,000
      }

      return new Decimal(amount).times(rate).plus(0.30);
    };

    it('should use base rate for amounts under $5000', () => {
      const fee = calculateTieredFee(1000);
      expect(fee.toNumber()).toBe(29.30); // 1000 * 0.029 + 0.30
    });

    it('should use reduced rate for amounts over $5000', () => {
      const fee = calculateTieredFee(6000);
      expect(fee.toNumber()).toBe(150.30); // 6000 * 0.025 + 0.30
    });

    it('should use lowest rate for amounts over $10000', () => {
      const fee = calculateTieredFee(15000);
      expect(fee.toNumber()).toBe(300.30); // 15000 * 0.020 + 0.30
    });
  });

  describe('Precision Tests', () => {
    it('should maintain precision with Decimal.js', () => {
      const amount = new Decimal('99.99');
      const fee = amount.times('0.029').plus('0.30');

      // Should not have floating point errors
      expect(fee.toString()).toBe('3.199710'); // Exact calculation
    });

    it('should round fees correctly to 2 decimal places', () => {
      const amount = new Decimal('33.33');
      const fee = amount.times('0.029').plus('0.30');
      const rounded = fee.toDecimalPlaces(2);

      expect(rounded.toNumber()).toBe(1.27); // Rounded to 2 decimals
    });
  });
});
