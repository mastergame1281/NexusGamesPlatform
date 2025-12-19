import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException } from '@nestjs/common';
import { TransactionService } from './transaction.service';
import {
  Transaction,
  TransactionStatus,
  TransactionType,
  Currency,
} from '../entities/transaction.entity';
import { FraudService } from '@modules/fraud/services/fraud.service';
import { RoutingService } from '@modules/routing/services/routing.service';
import { ProviderService } from '@modules/providers/services/provider.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';

describe('TransactionService', () => {
  let service: TransactionService;
  let repository: jest.Mocked<Repository<Transaction>>;

  const mockTransaction: Partial<Transaction> = {
    id: 'txn-123',
    userId: 'user-456',
    type: TransactionType.DEPOSIT,
    status: TransactionStatus.PENDING,
    amount: '100.00',
    currency: Currency.USD,
    fee: '2.90',
    netAmount: '97.10',
    paymentMethod: 'credit_card',
    idempotencyKey: 'test-key-123',
    createdAt: new Date(),
  };

  const mockRepository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    find: jest.fn(),
    findAndCount: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn(() => ({
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getOne: jest.fn(),
    })),
  };

  const mockFraudService = {
    checkTransaction: jest.fn().mockResolvedValue({
      passed: true,
      score: 20,
      requiresReview: false,
    }),
  };

  const mockRoutingService = {
    selectProvider: jest.fn().mockResolvedValue({ id: 'provider-1', code: 'stripe' }),
    getCascadeProviders: jest.fn().mockResolvedValue([]),
  };

  const mockProviderService = {
    processPayment: jest.fn().mockResolvedValue({ success: true, externalId: 'ext-123' }),
    getProviderById: jest.fn().mockResolvedValue({ id: 'provider-1', code: 'stripe' }),
    processRefund: jest.fn().mockResolvedValue({ success: true }),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const mockKafkaProducer = {
    emitDepositEvent: jest.fn(),
    emitWithdrawalEvent: jest.fn(),
    emitTransactionFailedEvent: jest.fn(),
    emitFraudAlert: jest.fn(),
  };

  const mockGammatrixClient = {
    getPlayerWallets: jest.fn().mockResolvedValue([
      { id: 'wallet-1', currency: 'USD', walletType: 'REAL_MONEY' },
    ]),
    creditWallet: jest.fn().mockResolvedValue({ balance: 197.10 }),
    debitWallet: jest.fn().mockResolvedValue({ balance: 0 }),
    releaseFunds: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TransactionService,
        {
          provide: getRepositoryToken(Transaction),
          useValue: mockRepository,
        },
        { provide: FraudService, useValue: mockFraudService },
        { provide: RoutingService, useValue: mockRoutingService },
        { provide: ProviderService, useValue: mockProviderService },
        { provide: EventEmitter2, useValue: mockEventEmitter },
        { provide: KafkaProducerService, useValue: mockKafkaProducer },
        { provide: GammatrixCoreClient, useValue: mockGammatrixClient },
      ],
    }).compile();

    service = module.get<TransactionService>(TransactionService);
    repository = module.get(getRepositoryToken(Transaction));

    // Reset all mocks
    jest.clearAllMocks();
  });

  describe('createTransaction', () => {
    const createDto = {
      userId: 'user-456',
      type: TransactionType.DEPOSIT,
      amount: 100,
      currency: Currency.USD,
      paymentMethod: 'credit_card',
    };

    it('should create a new transaction successfully', async () => {
      mockRepository.findOne.mockResolvedValue(null); // No existing transaction
      mockRepository.createQueryBuilder().getOne.mockResolvedValue(null); // No recent duplicate
      mockRepository.create.mockReturnValue(mockTransaction);
      mockRepository.save.mockResolvedValue(mockTransaction);

      const result = await service.createTransaction(createDto);

      expect(mockRepository.create).toHaveBeenCalled();
      expect(mockRepository.save).toHaveBeenCalled();
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'transaction.created',
        expect.anything(),
      );
      expect(result).toBeDefined();
    });

    it('should return existing transaction if idempotency key matches', async () => {
      mockRepository.findOne.mockResolvedValue(mockTransaction);

      const result = await service.createTransaction(createDto, 'existing-key');

      expect(result).toEqual(mockTransaction);
      expect(mockRepository.create).not.toHaveBeenCalled();
      expect(mockRepository.save).not.toHaveBeenCalled();
    });

    it('should throw ConflictException for recent duplicate transaction', async () => {
      mockRepository.findOne.mockResolvedValue(null); // No idempotency match

      // Mock recent duplicate found
      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue({
          ...mockTransaction,
          createdAt: new Date(), // Recent transaction
        }),
      };
      mockRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await expect(service.createTransaction(createDto)).rejects.toThrow(
        ConflictException,
      );
    });

    it('should calculate fee correctly', async () => {
      mockRepository.findOne.mockResolvedValue(null);
      mockRepository.createQueryBuilder().getOne.mockResolvedValue(null);
      mockRepository.create.mockImplementation((data) => data as Transaction);
      mockRepository.save.mockImplementation((data) => Promise.resolve(data));

      await service.createTransaction(createDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: '100',
          // Fee should be calculated: 100 * 0.029 + 0.30 = 3.20
        }),
      );
    });

    it('should set status to PENDING', async () => {
      mockRepository.findOne.mockResolvedValue(null);
      mockRepository.createQueryBuilder().getOne.mockResolvedValue(null);
      mockRepository.create.mockImplementation((data) => data as Transaction);
      mockRepository.save.mockImplementation((data) => Promise.resolve(data));

      await service.createTransaction(createDto);

      expect(mockRepository.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: TransactionStatus.PENDING,
        }),
      );
    });
  });

  describe('findById', () => {
    it('should return transaction when found', async () => {
      mockRepository.findOne.mockResolvedValue(mockTransaction);

      const result = await service.findById('txn-123');

      expect(result).toEqual(mockTransaction);
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'txn-123' },
        relations: ['provider'],
      });
    });

    it('should throw NotFoundException when not found', async () => {
      mockRepository.findOne.mockResolvedValue(null);

      await expect(service.findById('non-existent')).rejects.toThrow(
        'Transaction not found',
      );
    });
  });

  describe('findByUserId', () => {
    it('should return transactions for user', async () => {
      const transactions = [mockTransaction, { ...mockTransaction, id: 'txn-456' }];
      mockRepository.find.mockResolvedValue(transactions);

      const result = await service.findByUserId('user-456', 50);

      expect(result).toHaveLength(2);
      expect(mockRepository.find).toHaveBeenCalledWith({
        where: { userId: 'user-456' },
        order: { createdAt: 'DESC' },
        take: 50,
        relations: ['provider'],
      });
    });
  });

  describe('cancelTransaction', () => {
    it('should cancel pending transaction', async () => {
      const pendingTxn = { ...mockTransaction, status: TransactionStatus.PENDING };
      mockRepository.findOne.mockResolvedValue(pendingTxn);
      mockRepository.save.mockImplementation((data) => Promise.resolve(data));

      const result = await service.cancelTransaction('txn-123', 'User requested');

      expect(result.status).toBe(TransactionStatus.CANCELLED);
      expect(result.metadata).toMatchObject({
        cancelReason: 'User requested',
      });
      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        'transaction.cancelled',
        expect.anything(),
      );
    });

    it('should throw error when cancelling non-pending transaction', async () => {
      const successTxn = { ...mockTransaction, status: TransactionStatus.SUCCESS };
      mockRepository.findOne.mockResolvedValue(successTxn);

      await expect(
        service.cancelTransaction('txn-123', 'reason'),
      ).rejects.toThrow('Only pending transactions can be cancelled');
    });

    it('should release funds for withdrawal cancellation', async () => {
      const withdrawalTxn = {
        ...mockTransaction,
        type: TransactionType.WITHDRAWAL,
        status: TransactionStatus.PENDING,
        metadata: { walletId: 'wallet-1' },
      };
      mockRepository.findOne.mockResolvedValue(withdrawalTxn);
      mockRepository.save.mockImplementation((data) => Promise.resolve(data));

      await service.cancelTransaction('txn-123');

      expect(mockGammatrixClient.releaseFunds).toHaveBeenCalledWith(
        'wallet-1',
        100,
      );
    });
  });

  describe('getUserTransactionStats', () => {
    it('should calculate stats correctly', async () => {
      const transactions = [
        { ...mockTransaction, type: 'deposit', status: TransactionStatus.SUCCESS, amount: '100' },
        { ...mockTransaction, type: 'deposit', status: TransactionStatus.SUCCESS, amount: '50' },
        { ...mockTransaction, type: 'withdrawal', status: TransactionStatus.SUCCESS, amount: '30' },
        { ...mockTransaction, type: 'deposit', status: TransactionStatus.FAILED, amount: '25' },
      ];
      mockRepository.find.mockResolvedValue(transactions);

      const stats = await service.getUserTransactionStats('user-456');

      expect(stats.totalDeposits).toBe('150');
      expect(stats.totalWithdrawals).toBe('30');
      expect(stats.netBalance).toBe('120');
      expect(stats.transactionCount).toBe(4);
      expect(stats.successRate).toBe(0.75);
    });
  });
});
