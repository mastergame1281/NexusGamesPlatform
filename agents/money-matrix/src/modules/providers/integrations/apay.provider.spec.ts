import { Test, TestingModule } from '@nestjs/testing';
import { HttpService } from '@nestjs/axios';
import { of, throwError } from 'rxjs';
import { AxiosResponse, AxiosError } from 'axios';
import { APayProvider } from './apay.provider';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import { Transaction, TransactionType, Currency } from '@modules/transactions/entities/transaction.entity';
import { PaymentProvider } from '../entities/provider.entity';

describe('APayProvider', () => {
  let provider: APayProvider;
  let httpService: jest.Mocked<HttpService>;
  let circuitBreaker: jest.Mocked<CircuitBreakerService>;

  const mockConfig = {
    apiKey: 'test-api-key',
    projectId: 'test-project-id',
    baseUrl: 'https://api.test.a-pay.one',
    returnUrl: 'https://callback.test.com/payment/complete',
    webhookSecret: 'test-webhook-secret',
  };

  const mockHttpService = {
    post: jest.fn(),
    get: jest.fn(),
  };

  const mockCircuitBreaker = {
    execute: jest.fn((name, fn) => fn()),
    getState: jest.fn().mockReturnValue('CLOSED'),
    reset: jest.fn(),
  };

  const mockTransaction: Partial<Transaction> = {
    id: 'txn-123',
    userId: 'player-456',
    amount: '100.00',
    currency: Currency.BDT,
    type: TransactionType.DEPOSIT,
    paymentDetails: {},
  };

  const mockProvider: Partial<PaymentProvider> = {
    id: 'provider-789',
    code: 'apay',
    name: 'A-Pay',
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: APayProvider,
          useFactory: (http: HttpService, cb: CircuitBreakerService) => {
            return new APayProvider(mockConfig, http, cb);
          },
          inject: [HttpService, CircuitBreakerService],
        },
        {
          provide: HttpService,
          useValue: mockHttpService,
        },
        {
          provide: CircuitBreakerService,
          useValue: mockCircuitBreaker,
        },
      ],
    }).compile();

    provider = module.get<APayProvider>(APayProvider);
    httpService = module.get(HttpService);
    circuitBreaker = module.get(CircuitBreakerService);

    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(provider).toBeDefined();
    });

    it('should be instance of APayProvider', () => {
      expect(provider).toBeInstanceOf(APayProvider);
    });
  });

  describe('processDeposit', () => {
    it('should successfully create payment page', async () => {
      const mockResponse: AxiosResponse = {
        data: {
          success: true,
          order_id: 'apay-order-123',
          payment_page_url: 'https://pay.a-pay.one/page/123',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.post.mockReturnValue(of(mockResponse));

      const result = await provider.processDeposit(
        mockTransaction as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(true);
      expect(result.externalId).toBe('apay-order-123');
      expect(result.redirectUrl).toBe('https://pay.a-pay.one/page/123');
      expect(result.metadata?.provider).toBe('apay');
    });

    it('should include payment system when specified', async () => {
      const txnWithPaymentSystem = {
        ...mockTransaction,
        paymentDetails: { paymentSystem: 'bkash' },
      };

      const mockResponse: AxiosResponse = {
        data: {
          success: true,
          order_id: 'apay-order-456',
          payment_page_url: 'https://pay.a-pay.one/page/456',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.post.mockReturnValue(of(mockResponse));

      await provider.processDeposit(
        txnWithPaymentSystem as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(mockHttpService.post).toHaveBeenCalledWith(
        expect.stringContaining('/Remotes/create-payment-page'),
        expect.objectContaining({
          payment_system: 'bkash',
        }),
        expect.any(Object),
      );
    });

    it('should handle API error response', async () => {
      const mockResponse: AxiosResponse = {
        data: {
          success: false,
          code: 400,
          message: 'Invalid currency',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.post.mockReturnValue(of(mockResponse));

      const result = await provider.processDeposit(
        mockTransaction as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('400');
      expect(result.errorMessage).toBe('Invalid currency');
    });

    it('should handle network timeout', async () => {
      const timeoutError = {
        code: 'ECONNABORTED',
        message: 'timeout of 30000ms exceeded',
      };

      mockHttpService.post.mockReturnValue(throwError(() => timeoutError));

      const result = await provider.processDeposit(
        mockTransaction as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('TIMEOUT');
    });
  });

  describe('processWithdrawal', () => {
    const withdrawalTxn: Partial<Transaction> = {
      ...mockTransaction,
      type: TransactionType.WITHDRAWAL,
      paymentDetails: {
        paymentSystem: 'bkash',
        data: { account_number: '01712345678' },
      },
    };

    it('should successfully create withdrawal', async () => {
      const mockResponse: AxiosResponse = {
        data: {
          success: true,
          order_id: 'apay-wd-123',
          status: 'Pending',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.post.mockReturnValue(of(mockResponse));

      const result = await provider.processWithdrawal(
        withdrawalTxn as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(true);
      expect(result.externalId).toBe('apay-wd-123');
      expect(result.status).toBe('Pending');
    });

    it('should reject withdrawal without payment system', async () => {
      const txnNoPaymentSystem = {
        ...mockTransaction,
        type: TransactionType.WITHDRAWAL,
        paymentDetails: { data: { account_number: '01712345678' } },
      };

      const result = await provider.processWithdrawal(
        txnNoPaymentSystem as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('MISSING_PAYMENT_SYSTEM');
    });

    it('should reject withdrawal without account data', async () => {
      const txnNoData = {
        ...mockTransaction,
        type: TransactionType.WITHDRAWAL,
        paymentDetails: { paymentSystem: 'bkash' },
      };

      const result = await provider.processWithdrawal(
        txnNoData as Transaction,
        mockProvider as PaymentProvider,
      );

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe('MISSING_ACCOUNT_DATA');
    });
  });

  describe('checkPaymentStatus', () => {
    it('should return payment status successfully', async () => {
      const mockResponse: AxiosResponse = {
        data: {
          success: true,
          order_id: 'apay-order-123',
          status: 'Success',
          amount: 100,
          currency: 'BDT',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.get.mockReturnValue(of(mockResponse));

      const result = await provider.checkPaymentStatus('apay-order-123');

      expect(result.success).toBe(true);
      expect(result.status).toBe('Success');
      expect(result.data?.amount).toBe(100);
    });

    it('should handle status check failure', async () => {
      const mockResponse: AxiosResponse = {
        data: {
          success: false,
          message: 'Order not found',
        },
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as any,
      };

      mockHttpService.get.mockReturnValue(of(mockResponse));

      const result = await provider.checkPaymentStatus('invalid-order');

      expect(result.success).toBe(false);
      expect(result.errorMessage).toBe('Order not found');
    });
  });

  describe('verifyWebhook', () => {
    it('should return true for valid payload with required fields', () => {
      const payload = {
        order_id: 'apay-123',
        status: 'Success',
        custom_transaction_id: 'DEP_txn-456',
      };

      expect(provider.verifyWebhook(payload)).toBe(true);
    });

    it('should return false for null payload', () => {
      expect(provider.verifyWebhook(null)).toBe(false);
    });

    it('should return false for payload without required fields', () => {
      const payload = { random_field: 'value' };

      expect(provider.verifyWebhook(payload)).toBe(false);
    });
  });

  describe('getProviderStatus', () => {
    it('should return healthy when circuit is closed', async () => {
      mockCircuitBreaker.getState.mockReturnValue('CLOSED');

      const status = await provider.getProviderStatus();

      expect(status.healthy).toBe(true);
      expect(status.lastCheck).toBeInstanceOf(Date);
    });

    it('should return unhealthy when circuit is open', async () => {
      mockCircuitBreaker.getState.mockReturnValue('OPEN');

      const status = await provider.getProviderStatus();

      expect(status.healthy).toBe(false);
      expect(status.errorMessage).toBe('Circuit breaker is open');
    });
  });

  describe('circuit breaker', () => {
    it('should return circuit state', () => {
      mockCircuitBreaker.getState.mockReturnValue('HALF_OPEN');

      expect(provider.getCircuitState()).toBe('HALF_OPEN');
    });

    it('should reset circuit breaker', () => {
      provider.resetCircuit();

      expect(mockCircuitBreaker.reset).toHaveBeenCalledWith('apay');
    });
  });
});
