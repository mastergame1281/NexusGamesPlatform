import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { PaymentMethodService } from '@modules/providers/services/payment-method.service';
import { WalletsService } from '@modules/wallets/services/wallets.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import {
  TransactionType,
  TransactionStatus,
  Currency,
} from '@modules/transactions/entities/transaction.entity';
import { PaymentMethodType } from '@modules/providers/entities/payment-method.entity';
import Decimal from 'decimal.js';

describe('PaymentsService', () => {
  let service: PaymentsService;

  const mockPaymentMethod = {
    id: 'pm-123',
    code: 'visa',
    name: 'Visa',
    displayName: 'Visa Credit Card',
    type: PaymentMethodType.CREDIT_CARD,
    supportsDeposit: true,
    supportsWithdrawal: true,
    supportedCurrencies: ['USD', 'EUR', 'GBP'],
    minDeposit: '10.00',
    maxDeposit: '10000.00',
    minWithdrawal: '20.00',
    maxWithdrawal: '5000.00',
    depositFeePercent: '2.5',
    depositFeeFixed: '0.30',
    withdrawalFeePercent: '1.0',
    withdrawalFeeFixed: '1.00',
    depositProcessingTime: 'Instant',
    withdrawalProcessingTime: '1-3 business days',
    requiresKyc: false,
  };

  const mockTransaction = {
    id: 'txn-123',
    userId: 'user-456',
    type: TransactionType.DEPOSIT,
    status: TransactionStatus.SUCCESS,
    amount: '100.00',
    currency: Currency.USD,
    fee: '2.80',
    netAmount: '97.20',
    paymentMethod: 'visa',
    createdAt: new Date(),
    processedAt: new Date(),
    completedAt: new Date(),
  };

  const mockWallet = {
    id: 'wallet-123',
    playerId: 'user-456',
    currency: 'USD',
    walletType: 'REAL_MONEY',
    balance: 500,
    availableBalance: 500,
    reservedBalance: 0,
  };

  const mockTransactionService = {
    createTransaction: jest.fn(),
    processTransaction: jest.fn(),
    findById: jest.fn(),
  };

  const mockPaymentMethodService = {
    findById: jest.fn(),
    validateAmount: jest.fn(),
    calculateFee: jest.fn(),
  };

  const mockWalletsService = {
    getPlayerWalletByCurrency: jest.fn(),
    checkBalance: jest.fn(),
    reserveFunds: jest.fn(),
  };

  const mockKafkaProducer = {
    emitDepositEvent: jest.fn(),
    emitWithdrawalEvent: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: TransactionService, useValue: mockTransactionService },
        { provide: PaymentMethodService, useValue: mockPaymentMethodService },
        { provide: WalletsService, useValue: mockWalletsService },
        { provide: KafkaProducerService, useValue: mockKafkaProducer },
      ],
    }).compile();

    service = module.get<PaymentsService>(PaymentsService);

    // Reset mocks
    jest.clearAllMocks();

    // Default mock implementations
    mockPaymentMethodService.findById.mockResolvedValue(mockPaymentMethod);
    mockPaymentMethodService.validateAmount.mockReturnValue({ valid: true });
    mockPaymentMethodService.calculateFee.mockReturnValue({
      feePercent: new Decimal('2.5'),
      feeFixed: new Decimal('0.30'),
      totalFee: new Decimal('2.80'),
      netAmount: new Decimal('97.20'),
    });
    mockWalletsService.getPlayerWalletByCurrency.mockResolvedValue(mockWallet);
    mockWalletsService.checkBalance.mockResolvedValue({
      sufficient: true,
      available: 500,
    });
    mockTransactionService.createTransaction.mockResolvedValue(mockTransaction);
    mockTransactionService.processTransaction.mockResolvedValue(mockTransaction);
    mockTransactionService.findById.mockResolvedValue(mockTransaction);
  });

  describe('initiateDeposit', () => {
    const depositDto = {
      amount: 100,
      currency: Currency.USD,
      paymentMethodId: 'pm-123',
    };

    it('should initiate deposit successfully', async () => {
      const result = await service.initiateDeposit(
        'user-456',
        'tenant-1',
        depositDto,
        '192.168.1.1',
        'Mozilla/5.0',
      );

      expect(result.transactionId).toBe('txn-123');
      expect(result.status).toBe(TransactionStatus.SUCCESS);
      expect(mockPaymentMethodService.findById).toHaveBeenCalledWith('pm-123');
      expect(mockTransactionService.createTransaction).toHaveBeenCalled();
      expect(mockTransactionService.processTransaction).toHaveBeenCalled();
    });

    it('should reject if payment method does not support deposits', async () => {
      mockPaymentMethodService.findById.mockResolvedValue({
        ...mockPaymentMethod,
        supportsDeposit: false,
      });

      await expect(
        service.initiateDeposit('user-456', 'tenant-1', depositDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if currency not supported', async () => {
      mockPaymentMethodService.findById.mockResolvedValue({
        ...mockPaymentMethod,
        supportedCurrencies: ['EUR', 'GBP'],
      });

      await expect(
        service.initiateDeposit('user-456', 'tenant-1', depositDto),
      ).rejects.toThrow('Currency USD not supported');
    });

    it('should reject if amount validation fails', async () => {
      mockPaymentMethodService.validateAmount.mockReturnValue({
        valid: false,
        error: 'Amount below minimum',
      });

      await expect(
        service.initiateDeposit('user-456', 'tenant-1', depositDto),
      ).rejects.toThrow('Amount below minimum');
    });

    it('should resolve wallet if not provided', async () => {
      await service.initiateDeposit('user-456', 'tenant-1', depositDto);

      expect(mockWalletsService.getPlayerWalletByCurrency).toHaveBeenCalledWith(
        'user-456',
        Currency.USD,
      );
    });
  });

  describe('initiateWithdrawal', () => {
    const withdrawalDto = {
      amount: 100,
      currency: Currency.USD,
      paymentMethodId: 'pm-123',
      withdrawalDetails: {
        bankName: 'Test Bank',
        accountNumber: '1234567890',
      },
    };

    it('should initiate withdrawal successfully', async () => {
      const result = await service.initiateWithdrawal(
        'user-456',
        'tenant-1',
        withdrawalDto,
      );

      expect(result.transactionId).toBeDefined();
      expect(mockWalletsService.checkBalance).toHaveBeenCalled();
      expect(mockWalletsService.reserveFunds).toHaveBeenCalled();
      expect(mockTransactionService.createTransaction).toHaveBeenCalled();
    });

    it('should reject if payment method does not support withdrawals', async () => {
      mockPaymentMethodService.findById.mockResolvedValue({
        ...mockPaymentMethod,
        supportsWithdrawal: false,
      });

      await expect(
        service.initiateWithdrawal('user-456', 'tenant-1', withdrawalDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject if insufficient balance', async () => {
      mockWalletsService.checkBalance.mockResolvedValue({
        sufficient: false,
        available: 50,
      });

      await expect(
        service.initiateWithdrawal('user-456', 'tenant-1', withdrawalDto),
      ).rejects.toThrow('Insufficient balance');
    });

    it('should reserve funds before creating transaction', async () => {
      await service.initiateWithdrawal('user-456', 'tenant-1', withdrawalDto);

      // reserveFunds should be called before createTransaction
      const reserveCall = mockWalletsService.reserveFunds.mock.invocationCallOrder[0];
      const createCall = mockTransactionService.createTransaction.mock.invocationCallOrder[0];

      expect(reserveCall).toBeLessThan(createCall);
    });
  });

  describe('getDepositSummary', () => {
    it('should return deposit summary with fees', async () => {
      const result = await service.getDepositSummary(
        'user-456',
        100,
        'USD',
        'pm-123',
      );

      expect(result.amount).toBe(100);
      expect(result.currency).toBe('USD');
      expect(result.fee.total).toBe('2.80');
      expect(result.netAmount).toBe('97.20');
      expect(result.isValid).toBe(true);
    });

    it('should return validation error if amount invalid', async () => {
      mockPaymentMethodService.validateAmount.mockReturnValue({
        valid: false,
        error: 'Amount exceeds maximum',
      });

      const result = await service.getDepositSummary(
        'user-456',
        20000,
        'USD',
        'pm-123',
      );

      expect(result.isValid).toBe(false);
      expect(result.validationError).toBe('Amount exceeds maximum');
    });
  });

  describe('getWithdrawalSummary', () => {
    it('should return withdrawal summary with balance check', async () => {
      const result = await service.getWithdrawalSummary(
        'user-456',
        100,
        'USD',
        'pm-123',
      );

      expect(result.amount).toBe(100);
      expect(result.isValid).toBe(true);
    });

    it('should show insufficient balance error', async () => {
      mockWalletsService.checkBalance.mockResolvedValue({
        sufficient: false,
        available: 50,
      });

      const result = await service.getWithdrawalSummary(
        'user-456',
        100,
        'USD',
        'pm-123',
      );

      expect(result.isValid).toBe(false);
      expect(result.validationError).toContain('Insufficient balance');
    });
  });

  describe('getPaymentStatus', () => {
    it('should return payment status for owner', async () => {
      const result = await service.getPaymentStatus('txn-123', 'user-456');

      expect(result.transactionId).toBe('txn-123');
      expect(result.status).toBe(TransactionStatus.SUCCESS);
    });

    it('should throw ForbiddenException for non-owner', async () => {
      await expect(
        service.getPaymentStatus('txn-123', 'other-user'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should include action details for authorized transactions', async () => {
      mockTransactionService.findById.mockResolvedValue({
        ...mockTransaction,
        status: TransactionStatus.AUTHORIZED,
        metadata: {
          actionType: 'redirect',
          redirectUrl: 'https://provider.com/pay',
        },
      });

      const result = await service.getPaymentStatus('txn-123', 'user-456');

      expect(result.requiresAction).toBe(true);
      expect(result.actionType).toBe('redirect');
      expect(result.redirectUrl).toBe('https://provider.com/pay');
    });
  });
});
