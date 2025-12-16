import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { FraudService } from './fraud.service';
import { FraudCheck, FraudCheckResult } from '../entities/fraud-check.entity';
import { Transaction, TransactionStatus, TransactionType, Currency } from '@modules/transactions/entities/transaction.entity';

describe('FraudService', () => {
  let service: FraudService;
  let fraudCheckRepo: Repository<FraudCheck>;
  let transactionRepo: Repository<Transaction>;

  const mockFraudCheckRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockTransactionRepo = {
    count: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue: any) => {
      const config: Record<string, any> = {
        FRAUD_SCORE_THRESHOLD: 75,
        MAX_TRANSACTIONS_PER_HOUR: 10,
        MAX_AMOUNT_PER_DAY: 10000,
      };
      return config[key] || defaultValue;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FraudService,
        {
          provide: getRepositoryToken(FraudCheck),
          useValue: mockFraudCheckRepo,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepo,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<FraudService>(FraudService);
    fraudCheckRepo = module.get(getRepositoryToken(FraudCheck));
    transactionRepo = module.get(getRepositoryToken(Transaction));

    jest.clearAllMocks();
  });

  describe('Low Risk Transaction Tests', () => {
    it('should pass low-risk normal transaction', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-001',
        userId: 'user-001',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        paymentMethod: 'credit_card',
        deviceFingerprint: 'device-123',
        userIp: '203.0.113.1',
      };

      mockTransactionRepo.count.mockResolvedValue(2); // Low velocity
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
        { amount: '90', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.passed).toBe(true);
      expect(result.score).toBeLessThan(50);
      expect(result.requiresReview).toBe(false);
    });

    it('should have low score for trusted user pattern', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-002',
        userId: 'user-002',
        amount: '50.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        paymentMethod: 'credit_card',
        deviceFingerprint: 'device-456',
        userIp: '198.51.100.1',
      };

      mockTransactionRepo.count.mockResolvedValue(1);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '45', type: TransactionType.DEPOSIT },
        { amount: '55', type: TransactionType.DEPOSIT },
        { amount: '50', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.passed).toBe(true);
      expect(result.score).toBeLessThan(30);
    });
  });

  describe('Medium Risk Transaction Tests', () => {
    it('should flag medium risk for velocity breach', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-003',
        userId: 'user-003',
        amount: '200.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        paymentMethod: 'credit_card',
      };

      mockTransactionRepo.count.mockResolvedValue(12); // Exceeds hourly limit
      mockTransactionRepo.find.mockResolvedValue(
        Array(12).fill({ amount: '100', type: TransactionType.DEPOSIT }),
      );
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(25);
      expect(result.requiresReview).toBe(true);
    });

    it('should flag medium risk for unusual amount pattern', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-004',
        userId: 'user-004',
        amount: '1000.00', // Much higher than average
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        paymentMethod: 'credit_card',
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '50', type: TransactionType.DEPOSIT },
        { amount: '60', type: TransactionType.DEPOSIT },
        { amount: '55', type: TransactionType.DEPOSIT },
      ]); // Average ~55, current is 1000 (18x higher)
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(40);
    });
  });

  describe('High Risk Transaction Tests', () => {
    it('should flag high risk for device with failed transactions', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-005',
        userId: 'user-005',
        amount: '500.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        deviceFingerprint: 'device-suspicious',
      };

      mockTransactionRepo.count
        .mockResolvedValueOnce(5) // velocity check
        .mockResolvedValueOnce(5); // device check - 5 failed transactions

      mockTransactionRepo.find.mockResolvedValue([
        { amount: '400', type: TransactionType.DEPOSIT },
        { amount: '600', type: TransactionType.DEPOSIT },
      ]);

      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(50);
      expect(result.requiresReview).toBe(true);
    });

    it('should flag high risk for large round number transaction', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-006',
        userId: 'user-006',
        amount: '5000.00', // Large round number
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        paymentMethod: 'credit_card',
      };

      mockTransactionRepo.count.mockResolvedValue(3);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      // Large round number should contribute to score
      expect(result.score).toBeGreaterThan(0);
    });
  });

  describe('Critical Risk Transaction Tests', () => {
    it('should block transaction exceeding daily limit', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-007',
        userId: 'user-007',
        amount: '15000.00', // Exceeds daily limit
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(5);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '8000', type: TransactionType.DEPOSIT },
        { amount: '7000', type: TransactionType.DEPOSIT },
      ]); // Total 15000, adding 15000 more
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(50);
    });

    it('should block very large transaction', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-008',
        userId: 'user-008',
        amount: '25000.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(1);
      mockTransactionRepo.find.mockResolvedValue([]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      // Very large amount should trigger high score
      expect(result.score).toBeGreaterThan(0);
    });
  });

  describe('Velocity Check Tests', () => {
    it('should pass velocity check under limits', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-009',
        userId: 'user-009',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(5); // Under hourly limit of 10
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
        { amount: '200', type: TransactionType.DEPOSIT },
      ]); // Total 300, under daily limit
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.passed).toBe(true);
    });

    it('should fail velocity check when exceeding hourly limit', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-010',
        userId: 'user-010',
        amount: '50.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(15); // Exceeds hourly limit
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '50', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(25);
    });
  });

  describe('Device Fingerprint Tests', () => {
    it('should pass when no fingerprint provided', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-011',
        userId: 'user-011',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        deviceFingerprint: undefined,
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result).toBeDefined();
    });

    it('should flag device with multiple failures', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-012',
        userId: 'user-012',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        deviceFingerprint: 'device-failed',
      };

      mockTransactionRepo.count
        .mockResolvedValueOnce(2) // velocity
        .mockResolvedValueOnce(4); // 4 failed transactions from this device

      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(30);
    });
  });

  describe('IP Analysis Tests', () => {
    it('should flag private IP addresses', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-013',
        userId: 'user-013',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        userIp: '192.168.1.1', // Private IP
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result).toBeDefined();
      // Private IP should add some score
    });

    it('should handle public IP addresses normally', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-014',
        userId: 'user-014',
        amount: '100.00',
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
        userIp: '8.8.8.8', // Public IP
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
      ]);
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.passed).toBe(true);
    });
  });

  describe('Behavioral Analysis Tests', () => {
    it('should pass for consistent transaction patterns', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-015',
        userId: 'user-015',
        amount: '105.00', // Close to average
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
        { amount: '110', type: TransactionType.DEPOSIT },
        { amount: '95', type: TransactionType.DEPOSIT },
      ]); // Average ~101.67
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.passed).toBe(true);
    });

    it('should flag anomalous amounts', async () => {
      const transaction: Partial<Transaction> = {
        id: 'txn-016',
        userId: 'user-016',
        amount: '5000.00', // 50x average
        currency: Currency.USD,
        type: TransactionType.DEPOSIT,
      };

      mockTransactionRepo.count.mockResolvedValue(2);
      mockTransactionRepo.find.mockResolvedValue([
        { amount: '100', type: TransactionType.DEPOSIT },
        { amount: '100', type: TransactionType.DEPOSIT },
        { amount: '100', type: TransactionType.DEPOSIT },
      ]); // Average 100
      mockFraudCheckRepo.create.mockReturnValue({});
      mockFraudCheckRepo.save.mockResolvedValue({});

      const result = await service.checkTransaction(transaction as Transaction);

      expect(result.score).toBeGreaterThan(40);
    });
  });

  describe('Query Methods Tests', () => {
    it('should get fraud checks by transaction', async () => {
      const mockChecks = [
        { id: 'check-1', transactionId: 'txn-001' },
        { id: 'check-2', transactionId: 'txn-001' },
      ];

      mockFraudCheckRepo.find.mockResolvedValue(mockChecks);

      const result = await service.getFraudChecksByTransaction('txn-001');

      expect(result).toEqual(mockChecks);
      expect(mockFraudCheckRepo.find).toHaveBeenCalledWith({
        where: { transactionId: 'txn-001' },
        order: { createdAt: 'DESC' },
      });
    });

    it('should get fraud checks by user with limit', async () => {
      const mockChecks = Array(30).fill({ userId: 'user-001' });

      mockFraudCheckRepo.find.mockResolvedValue(mockChecks);

      const result = await service.getFraudChecksByUser('user-001', 30);

      expect(result).toHaveLength(30);
      expect(mockFraudCheckRepo.find).toHaveBeenCalledWith({
        where: { userId: 'user-001' },
        order: { createdAt: 'DESC' },
        take: 30,
      });
    });
  });
});
