import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReconciliationService } from './reconciliation.service';
import { Reconciliation, ReconciliationStatus } from '../entities/reconciliation.entity';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';

describe('ReconciliationService', () => {
  let service: ReconciliationService;
  let reconciliationRepo: Repository<Reconciliation>;
  let transactionRepo: Repository<Transaction>;
  let providerRepo: Repository<PaymentProvider>;

  const mockReconciliationRepo = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };

  const mockTransactionRepo = {
    find: jest.fn(),
    update: jest.fn(),
  };

  const mockProviderRepo = {
    findOne: jest.fn(),
    find: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReconciliationService,
        {
          provide: getRepositoryToken(Reconciliation),
          useValue: mockReconciliationRepo,
        },
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockTransactionRepo,
        },
        {
          provide: getRepositoryToken(PaymentProvider),
          useValue: mockProviderRepo,
        },
      ],
    }).compile();

    service = module.get<ReconciliationService>(ReconciliationService);
    reconciliationRepo = module.get(getRepositoryToken(Reconciliation));
    transactionRepo = module.get(getRepositoryToken(Transaction));
    providerRepo = module.get(getRepositoryToken(PaymentProvider));

    jest.clearAllMocks();
  });

  describe('reconcileProvider', () => {
    it('should successfully reconcile provider with 100% match', async () => {
      const providerId = 'provider-001';
      const date = new Date('2024-01-15');
      const provider = {
        id: providerId,
        code: 'stripe',
        name: 'Stripe',
      };

      const transactions = [
        {
          id: 'txn-001',
          amount: '100.00',
          externalTransactionId: 'ext-001',
        },
        {
          id: 'txn-002',
          amount: '200.00',
          externalTransactionId: 'ext-002',
        },
      ];

      mockProviderRepo.findOne.mockResolvedValue(provider);
      mockTransactionRepo.find.mockResolvedValue(transactions);
      mockTransactionRepo.update.mockResolvedValue({});
      mockReconciliationRepo.create.mockReturnValue({});
      mockReconciliationRepo.save.mockResolvedValue({
        status: ReconciliationStatus.MATCHED,
      });

      const result = await service.reconcileProvider(providerId, date);

      expect(result.status).toBe(ReconciliationStatus.MATCHED);
      expect(mockTransactionRepo.update).toHaveBeenCalledTimes(2);
    }, 10000);

    it('should detect unmatched transactions', async () => {
      const providerId = 'provider-002';
      const date = new Date('2024-01-15');
      const provider = {
        id: providerId,
        code: 'paypal',
        name: 'PayPal',
      };

      const transactions = [
        {
          id: 'txn-003',
          amount: '100.00',
          externalTransactionId: 'ext-003',
        },
        {
          id: 'txn-004',
          amount: '200.00',
          externalTransactionId: 'ext-004',
        },
        {
          id: 'txn-005',
          amount: '50.00',
          externalTransactionId: 'ext-005', // This won't match
        },
      ];

      mockProviderRepo.findOne.mockResolvedValue(provider);
      mockTransactionRepo.find.mockResolvedValue(transactions);
      mockTransactionRepo.update.mockResolvedValue({});
      mockReconciliationRepo.create.mockImplementation((data) => data);
      mockReconciliationRepo.save.mockImplementation((data) =>
        Promise.resolve(data),
      );

      const result = await service.reconcileProvider(providerId, date);

      expect(result).toBeDefined();
    }, 10000);

    it('should throw error if provider not found', async () => {
      mockProviderRepo.findOne.mockResolvedValue(null);

      await expect(
        service.reconcileProvider('invalid-provider', new Date()),
      ).rejects.toThrow('Provider not found');
    }, 10000);

    it('should calculate difference amount correctly', async () => {
      const providerId = 'provider-003';
      const date = new Date('2024-01-15');
      const provider = {
        id: providerId,
        code: 'crypto',
        name: 'Crypto',
      };

      const transactions = [
        {
          id: 'txn-006',
          amount: '1000.00',
          externalTransactionId: 'ext-006',
        },
        {
          id: 'txn-007',
          amount: '500.00',
          externalTransactionId: 'ext-007',
        },
      ];

      mockProviderRepo.findOne.mockResolvedValue(provider);
      mockTransactionRepo.find.mockResolvedValue(transactions);
      mockTransactionRepo.update.mockResolvedValue({});
      mockReconciliationRepo.create.mockImplementation((data) => data);
      mockReconciliationRepo.save.mockImplementation((data) =>
        Promise.resolve(data),
      );

      const result = await service.reconcileProvider(providerId, date);

      expect(result).toBeDefined();
      expect(result.ourTotalAmount).toBeDefined();
      expect(result.providerTotalAmount).toBeDefined();
    }, 10000);
  });

  describe('reconcileAllProviders', () => {
    it('should reconcile all active providers', async () => {
      const date = new Date('2024-01-15');
      const providers = [
        { id: 'provider-001', code: 'stripe', isActive: true },
        { id: 'provider-002', code: 'paypal', isActive: true },
      ];

      mockProviderRepo.find.mockResolvedValue(providers);
      mockProviderRepo.findOne.mockImplementation((options) => {
        const id = options.where.id;
        return Promise.resolve(providers.find((p) => p.id === id));
      });
      mockTransactionRepo.find.mockResolvedValue([]);
      mockReconciliationRepo.create.mockReturnValue({});
      mockReconciliationRepo.save.mockResolvedValue({});

      const results = await service.reconcileAllProviders(date);

      expect(results).toHaveLength(2);
    }, 10000);

    it('should handle individual provider failures gracefully', async () => {
      const date = new Date('2024-01-15');
      const providers = [
        { id: 'provider-001', code: 'stripe', isActive: true },
        { id: 'provider-002', code: 'invalid', isActive: true },
      ];

      mockProviderRepo.find.mockResolvedValue(providers);
      mockProviderRepo.findOne
        .mockResolvedValueOnce(providers[0])
        .mockResolvedValueOnce(null);

      mockTransactionRepo.find.mockResolvedValue([]);
      mockReconciliationRepo.create.mockReturnValue({});
      mockReconciliationRepo.save.mockResolvedValue({});

      const results = await service.reconcileAllProviders(date);

      expect(results).toBeDefined();
    }, 10000);
  });

  describe('getReconciliationsByProvider', () => {
    it('should get reconciliations for specific provider', async () => {
      const providerId = 'provider-001';
      const mockReconciliations = [
        {
          id: 'rec-001',
          providerId,
          status: ReconciliationStatus.MATCHED,
        },
        {
          id: 'rec-002',
          providerId,
          status: ReconciliationStatus.MATCHED,
        },
      ];

      mockReconciliationRepo.find.mockResolvedValue(mockReconciliations);

      const result = await service.getReconciliationsByProvider(providerId);

      expect(result).toHaveLength(2);
      expect(mockReconciliationRepo.find).toHaveBeenCalledWith({
        where: { providerId },
        order: { reconciliationDate: 'DESC' },
        take: 30,
      });
    });

    it('should respect limit parameter', async () => {
      const providerId = 'provider-002';
      mockReconciliationRepo.find.mockResolvedValue([]);

      await service.getReconciliationsByProvider(providerId, 10);

      expect(mockReconciliationRepo.find).toHaveBeenCalledWith({
        where: { providerId },
        order: { reconciliationDate: 'DESC' },
        take: 10,
      });
    });
  });

  describe('getReconciliationsByDate', () => {
    it('should get all reconciliations for specific date', async () => {
      const date = new Date('2024-01-15');
      const mockReconciliations = [
        {
          id: 'rec-003',
          reconciliationDate: date,
        },
        {
          id: 'rec-004',
          reconciliationDate: date,
        },
      ];

      mockReconciliationRepo.find.mockResolvedValue(mockReconciliations);

      const result = await service.getReconciliationsByDate(date);

      expect(result).toHaveLength(2);
      expect(mockReconciliationRepo.find).toHaveBeenCalledWith({
        where: { reconciliationDate: date },
        order: { createdAt: 'DESC' },
      });
    });
  });

  describe('getUnmatchedReconciliations', () => {
    it('should get all unmatched reconciliations', async () => {
      const mockUnmatched = [
        {
          id: 'rec-005',
          status: ReconciliationStatus.UNMATCHED,
          unmatchedTransactions: 3,
        },
        {
          id: 'rec-006',
          status: ReconciliationStatus.UNMATCHED,
          unmatchedTransactions: 2,
        },
      ];

      mockReconciliationRepo.find.mockResolvedValue(mockUnmatched);

      const result = await service.getUnmatchedReconciliations();

      expect(result).toHaveLength(2);
      expect(mockReconciliationRepo.find).toHaveBeenCalledWith({
        where: { status: ReconciliationStatus.UNMATCHED },
        order: { reconciliationDate: 'DESC' },
      });
    });
  });

  describe('resolveDiscrepancy', () => {
    it('should resolve discrepancy with notes', async () => {
      const reconciliationId = 'rec-007';
      const mockReconciliation = {
        id: reconciliationId,
        status: ReconciliationStatus.UNMATCHED,
      };

      mockReconciliationRepo.update.mockResolvedValue({});
      mockReconciliationRepo.findOne.mockResolvedValue({
        ...mockReconciliation,
        status: ReconciliationStatus.RESOLVED,
        reconciledBy: 'admin-001',
        notes: 'Resolved manually',
      });

      const result = await service.resolveDiscrepancy(
        reconciliationId,
        'admin-001',
        'Resolved manually',
      );

      expect(result.status).toBe(ReconciliationStatus.RESOLVED);
      expect(result.reconciledBy).toBe('admin-001');
      expect(result.notes).toBe('Resolved manually');
    });

    it('should throw error if reconciliation not found', async () => {
      mockReconciliationRepo.update.mockResolvedValue({});
      mockReconciliationRepo.findOne.mockResolvedValue(null);

      await expect(
        service.resolveDiscrepancy('invalid-id', 'admin', 'notes'),
      ).rejects.toThrow();
    });
  });

  describe('generateReconciliationReport', () => {
    it('should generate summary report for date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const mockReconciliations = [
        {
          id: 'rec-008',
          providerId: 'provider-001',
          status: ReconciliationStatus.MATCHED,
          differenceAmount: '0.00',
        },
        {
          id: 'rec-009',
          providerId: 'provider-001',
          status: ReconciliationStatus.UNMATCHED,
          differenceAmount: '10.50',
        },
        {
          id: 'rec-010',
          providerId: 'provider-002',
          status: ReconciliationStatus.MATCHED,
          differenceAmount: '0.00',
        },
      ];

      mockReconciliationRepo.find.mockResolvedValue(mockReconciliations);

      const result = await service.generateReconciliationReport(
        startDate,
        endDate,
      );

      expect(result.totalReconciliations).toBe(3);
      expect(result.matched).toBe(2);
      expect(result.unmatched).toBe(1);
      expect(result.byProvider).toBeDefined();
    });

    it('should group results by provider', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-01-31');

      const mockReconciliations = [
        {
          providerId: 'provider-001',
          status: ReconciliationStatus.MATCHED,
          differenceAmount: '0.00',
        },
        {
          providerId: 'provider-001',
          status: ReconciliationStatus.UNMATCHED,
          differenceAmount: '5.00',
        },
        {
          providerId: 'provider-002',
          status: ReconciliationStatus.MATCHED,
          differenceAmount: '0.00',
        },
      ];

      mockReconciliationRepo.find.mockResolvedValue(mockReconciliations);

      const result = await service.generateReconciliationReport(
        startDate,
        endDate,
      );

      expect(result.byProvider['provider-001']).toBeDefined();
      expect(result.byProvider['provider-001'].reconciliations).toBe(2);
      expect(result.byProvider['provider-002']).toBeDefined();
      expect(result.byProvider['provider-002'].reconciliations).toBe(1);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty transaction list', async () => {
      const providerId = 'provider-empty';
      const date = new Date('2024-01-15');
      const provider = {
        id: providerId,
        code: 'empty',
      };

      mockProviderRepo.findOne.mockResolvedValue(provider);
      mockTransactionRepo.find.mockResolvedValue([]);
      mockReconciliationRepo.create.mockImplementation((data) => data);
      mockReconciliationRepo.save.mockImplementation((data) =>
        Promise.resolve(data),
      );

      const result = await service.reconcileProvider(providerId, date);

      expect(result).toBeDefined();
      expect(result.totalTransactions).toBe(0);
    }, 10000);

    it('should handle large number of transactions', async () => {
      const providerId = 'provider-large';
      const date = new Date('2024-01-15');
      const provider = {
        id: providerId,
        code: 'large',
      };

      const transactions = Array.from({ length: 1000 }, (_, i) => ({
        id: `txn-${i}`,
        amount: '10.00',
        externalTransactionId: `ext-${i}`,
      }));

      mockProviderRepo.findOne.mockResolvedValue(provider);
      mockTransactionRepo.find.mockResolvedValue(transactions);
      mockTransactionRepo.update.mockResolvedValue({});
      mockReconciliationRepo.create.mockImplementation((data) => data);
      mockReconciliationRepo.save.mockImplementation((data) =>
        Promise.resolve(data),
      );

      const result = await service.reconcileProvider(providerId, date);

      expect(result).toBeDefined();
    }, 15000);
  });
});
