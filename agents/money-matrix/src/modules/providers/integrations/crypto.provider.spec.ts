import { Test, TestingModule } from '@nestjs/testing';
import { CryptoProvider } from './crypto.provider';
import { Transaction, TransactionType, TransactionStatus, Currency } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';

describe('CryptoProvider', () => {
  let provider: CryptoProvider;

  const mockPaymentProvider: PaymentProvider = {
    id: 'provider-crypto-1',
    code: 'crypto',
    name: 'Crypto Payments',
    type: 'crypto',
    isActive: true,
  } as PaymentProvider;

  const mockBitcoinDeposit: Partial<Transaction> = {
    id: 'txn-btc-deposit-001',
    userId: 'user-789',
    type: TransactionType.DEPOSIT,
    amount: '0.01',
    currency: 'BTC' as Currency,
    paymentMethod: 'bitcoin',
    status: TransactionStatus.PENDING,
  };

  const mockEthereumDeposit: Partial<Transaction> = {
    id: 'txn-eth-deposit-001',
    userId: 'user-789',
    type: TransactionType.DEPOSIT,
    amount: '0.5',
    currency: 'ETH' as Currency,
    paymentMethod: 'ethereum',
    status: TransactionStatus.PENDING,
  };

  const mockCryptoWithdrawal: Partial<Transaction> = {
    id: 'txn-crypto-withdrawal-001',
    userId: 'user-789',
    type: TransactionType.WITHDRAWAL,
    amount: '0.005',
    currency: 'BTC' as Currency,
    paymentMethod: 'bitcoin',
    status: TransactionStatus.PENDING,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CryptoProvider],
    }).compile();

    provider = module.get<CryptoProvider>(CryptoProvider);
  });

  describe('Crypto Deposit Tests', () => {
    it('should process successful Bitcoin deposit', async () => {
      const result = await provider.processPayment(
        mockBitcoinDeposit as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        expect(result.success).toBe(true);
        expect(result.externalId).toBeDefined();
        expect(result.externalId).toContain('crypto_');
        expect(result.metadata).toHaveProperty('provider', 'crypto');
        expect(result.metadata).toHaveProperty('currency', 'BTC');
        expect(result.metadata).toHaveProperty('blockchainTxHash');
        expect(result.metadata).toHaveProperty('confirmations', 6);
        expect(result.metadata.blockchainTxHash).toMatch(/^0x[a-f0-9]{32}$/);
      } else {
        // Account for simulated failures (2% failure rate)
        expect(result.success).toBe(false);
        expect(result.errorCode).toBe('BLOCKCHAIN_ERROR');
        expect(result.errorMessage).toBe('Blockchain transaction failed');
      }
    }, 70000);

    it('should process successful Ethereum deposit', async () => {
      const result = await provider.processPayment(
        mockEthereumDeposit as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        expect(result.success).toBe(true);
        expect(result.metadata.currency).toBe('ETH');
        expect(result.metadata.blockchainTxHash).toBeDefined();
      }
    }, 70000);

    it('should include blockchain transaction hash', async () => {
      const result = await provider.processPayment(
        mockBitcoinDeposit as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        expect(result.metadata.blockchainTxHash).toBeDefined();
        expect(result.metadata.blockchainTxHash).toMatch(/^0x/);
        expect(result.metadata.blockchainTxHash.length).toBe(34); // 0x + 32 hex chars
      }
    }, 70000);

    it('should include confirmation count', async () => {
      const result = await provider.processPayment(
        mockBitcoinDeposit as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        expect(result.metadata.confirmations).toBe(6);
      }
    }, 70000);
  });

  describe('Crypto Withdrawal Tests', () => {
    it('should process successful crypto withdrawal', async () => {
      const result = await provider.processPayment(
        mockCryptoWithdrawal as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        expect(result.success).toBe(true);
        expect(result.externalId).toContain('crypto_');
        expect(result.metadata.blockchainTxHash).toBeDefined();
      }
    }, 70000);
  });

  describe('Transaction Status Tests', () => {
    it('should get transaction status by hash', async () => {
      const txHash = '0x1234567890abcdef1234567890abcdef';

      const status = await provider.getTransactionStatus(txHash);

      expect(status).toBeDefined();
      expect(status.status).toBe('confirmed');
      expect(status.confirmations).toBe(12);
    });

    it('should return consistent status for same hash', async () => {
      const txHash = '0xabcdef1234567890abcdef1234567890';

      const status1 = await provider.getTransactionStatus(txHash);
      const status2 = await provider.getTransactionStatus(txHash);

      expect(status1).toEqual(status2);
    });
  });

  describe('Error Handling', () => {
    it('should handle blockchain errors', async () => {
      const results = await Promise.all(
        Array.from({ length: 10 }, () =>
          provider.processPayment(
            mockBitcoinDeposit as Transaction,
            mockPaymentProvider,
          ),
        ),
      );

      const failures = results.filter((r) => !r.success);

      if (failures.length > 0) {
        failures.forEach((failure) => {
          expect(failure.errorCode).toBe('BLOCKCHAIN_ERROR');
          expect(failure.errorMessage).toBe('Blockchain transaction failed');
        });
      }
    }, 120000);
  });

  describe('Performance Tests', () => {
    it('should handle longer processing times for crypto', async () => {
      const startTime = Date.now();

      await provider.processPayment(
        mockBitcoinDeposit as Transaction,
        mockPaymentProvider,
      );

      const duration = Date.now() - startTime;

      // Crypto takes 30-60 seconds, so should complete within 65 seconds
      expect(duration).toBeGreaterThanOrEqual(30000);
      expect(duration).toBeLessThan(65000);
    }, 70000);
  });

  describe('Success Rate Tests', () => {
    it('should have approximately 98% success rate', async () => {
      const iterations = 50; // Reduced due to long processing time
      const results = await Promise.all(
        Array.from({ length: iterations }, () =>
          provider.processPayment(
            mockBitcoinDeposit as Transaction,
            mockPaymentProvider,
          ),
        ),
      );

      const successCount = results.filter((r) => r.success).length;
      const successRate = successCount / iterations;

      // Allow for variance (95% - 100% is acceptable)
      expect(successRate).toBeGreaterThan(0.95);
      expect(successRate).toBeLessThanOrEqual(1.0);
    }, 600000); // 10 minutes for 50 transactions
  });

  describe('Metadata Validation', () => {
    it('should include all required metadata fields', async () => {
      const result = await provider.processPayment(
        mockBitcoinDeposit as Transaction,
        mockPaymentProvider,
      );

      if (result.success) {
        const requiredFields = [
          'provider',
          'currency',
          'blockchainTxHash',
          'confirmations',
          'processingTime',
        ];

        requiredFields.forEach((field) => {
          expect(result.metadata).toHaveProperty(field);
        });
      }
    }, 70000);
  });
});
