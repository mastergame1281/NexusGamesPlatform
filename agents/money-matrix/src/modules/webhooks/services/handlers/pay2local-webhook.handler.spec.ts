import { Test, TestingModule } from '@nestjs/testing';
import { Pay2LocalWebhookHandler } from './pay2local-webhook.handler';
import { WebhookHelperService } from '../webhook-helper.service';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';

describe('Pay2LocalWebhookHandler', () => {
  let handler: Pay2LocalWebhookHandler;
  let helper: jest.Mocked<WebhookHelperService>;

  const mockHelper = {
    getTransaction: jest.fn(),
    isAlreadyProcessed: jest.fn(),
    updateTransactionStatus: jest.fn(),
    saveTransaction: jest.fn(),
    creditWalletAfterDeposit: jest.fn(),
    claimBonusAfterDeposit: jest.fn().mockResolvedValue(null),
    debitWalletAfterWithdrawal: jest.fn(),
    releaseFundsForWithdrawal: jest.fn(),
    emitSuccessEvent: jest.fn(),
    emitFailedEvent: jest.fn(),
    updateWebhookLog: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Pay2LocalWebhookHandler,
        {
          provide: WebhookHelperService,
          useValue: mockHelper,
        },
      ],
    }).compile();

    handler = module.get<Pay2LocalWebhookHandler>(Pay2LocalWebhookHandler);
    helper = module.get(WebhookHelperService);

    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(handler).toBeDefined();
    });
  });

  describe('process', () => {
    const createWebhookLog = (payload: any): WebhookLog =>
      ({
        id: 'webhook-123',
        providerCode: 'pay2local',
        eventType: 'payment.callback',
        payload,
        status: WebhookStatus.RECEIVED,
        receivedAt: new Date(),
      }) as WebhookLog;

    describe('deposit success', () => {
      const successPayload = {
        merchant_payment_id: 'TXN_txn-456',
        requested_amount: 100,
        currency: 'BDT',
        request_type: 'Deposit',
        bank_type: 'Bkash',
        request_status: 'Success',
        request_id: 'pay2local-ext-123',
        service_type: 'p2p_agent',
        timestamp: '2024-01-15T10:30:00Z',
      };

      it('should process successful deposit', async () => {
        const webhookLog = createWebhookLog(successPayload);
        const mockTransaction = {
          id: 'txn-456',
          type: 'deposit',
          status: TransactionStatus.PENDING,
          externalTransactionId: null,
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);
        mockHelper.isAlreadyProcessed.mockReturnValue(false);

        const result = await handler.process(webhookLog);

        expect(result.success).toBe(true);
        expect(result.action).toBe('completed');
        expect(result.transactionId).toBe('txn-456');
        expect(mockTransaction.status).toBe(TransactionStatus.SUCCESS);
        expect(mockHelper.saveTransaction).toHaveBeenCalled();
        expect(mockHelper.creditWalletAfterDeposit).toHaveBeenCalled();
        expect(mockHelper.emitSuccessEvent).toHaveBeenCalled();
      });

      it('should call claimBonusAfterDeposit for successful deposit', async () => {
        const webhookLog = createWebhookLog(successPayload);
        const mockTransaction = {
          id: 'txn-456',
          type: 'deposit',
          status: TransactionStatus.PENDING,
          externalTransactionId: null,
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);
        mockHelper.isAlreadyProcessed.mockReturnValue(false);

        await handler.process(webhookLog);

        expect(mockHelper.claimBonusAfterDeposit).toHaveBeenCalledWith(mockTransaction);
      });

      it('should skip already processed transactions', async () => {
        const webhookLog = createWebhookLog(successPayload);
        const mockTransaction = {
          id: 'txn-456',
          status: TransactionStatus.SUCCESS,
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);
        mockHelper.isAlreadyProcessed.mockReturnValue(true);

        const result = await handler.process(webhookLog);

        expect(result.success).toBe(true);
        expect(result.action).toBe('already_processed');
        expect(mockHelper.saveTransaction).not.toHaveBeenCalled();
      });
    });

    describe('deposit failed', () => {
      const failedPayload = {
        merchant_payment_id: 'TXN_txn-456',
        requested_amount: 100,
        currency: 'BDT',
        request_type: 'Deposit',
        bank_type: 'Bkash',
        request_status: 'Failed',
        message: 'Insufficient funds',
        service_type: 'p2p_agent',
      };

      it('should process failed deposit', async () => {
        const webhookLog = createWebhookLog(failedPayload);
        const mockTransaction = {
          id: 'txn-456',
          type: 'deposit',
          status: TransactionStatus.PENDING,
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);

        const result = await handler.process(webhookLog);

        expect(result.success).toBe(true);
        expect(result.action).toBe('marked_failed');
        expect(mockHelper.updateTransactionStatus).toHaveBeenCalledWith('txn-456', TransactionStatus.FAILED);
        expect(mockHelper.emitFailedEvent).toHaveBeenCalled();
      });
    });

    describe('withdrawal success', () => {
      const withdrawalSuccessPayload = {
        merchant_payment_id: 'WD_txn-789',
        requested_amount: 50,
        currency: 'BDT',
        request_type: 'Withdraw',
        bank_type: 'Bkash',
        request_status: 'Success',
        request_id: 'pay2local-wd-123',
        service_type: 'p2p_agent',
      };

      it('should process successful withdrawal with fund debit', async () => {
        const webhookLog = createWebhookLog(withdrawalSuccessPayload);
        const mockTransaction = {
          id: 'txn-789',
          type: 'withdrawal',
          status: TransactionStatus.PENDING,
          metadata: { fundsReserved: true, walletId: 'wallet-123' },
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);
        mockHelper.isAlreadyProcessed.mockReturnValue(false);

        const result = await handler.process(webhookLog);

        expect(result.success).toBe(true);
        expect(result.action).toBe('completed');
        expect(mockHelper.debitWalletAfterWithdrawal).toHaveBeenCalled();
      });
    });

    describe('withdrawal failed', () => {
      const withdrawalFailedPayload = {
        merchant_payment_id: 'WD_txn-789',
        requested_amount: 50,
        currency: 'BDT',
        request_type: 'Withdraw',
        bank_type: 'Bkash',
        request_status: 'Rejected',
        message: 'Invalid account',
        service_type: 'p2p_agent',
      };

      it('should release funds for failed withdrawal', async () => {
        const webhookLog = createWebhookLog(withdrawalFailedPayload);
        const mockTransaction = {
          id: 'txn-789',
          type: 'withdrawal',
          status: TransactionStatus.PENDING,
          amount: '50.00',
          metadata: { fundsReserved: true, walletId: 'wallet-123' },
        };

        mockHelper.getTransaction.mockResolvedValue(mockTransaction);

        const result = await handler.process(webhookLog);

        expect(result.success).toBe(true);
        expect(result.action).toBe('marked_failed');
        expect(mockHelper.releaseFundsForWithdrawal).toHaveBeenCalledWith('wallet-123', 50);
      });
    });

    describe('pending status', () => {
      it('should acknowledge pending status without processing', async () => {
        const payload = {
          merchant_payment_id: 'TXN_txn-456',
          requested_amount: 100,
          currency: 'BDT',
          request_type: 'Deposit',
          bank_type: 'Bkash',
          request_status: 'Pending',
          service_type: 'p2p_agent',
        };

        const result = await handler.process(createWebhookLog(payload));

        expect(result.success).toBe(true);
        expect(result.action).toBe('pending');
        expect(result.transactionId).toBe('txn-456');
        expect(mockHelper.updateTransactionStatus).not.toHaveBeenCalled();
      });
    });

    describe('invalid transaction ID format', () => {
      it('should fail for invalid merchant_payment_id format', async () => {
        const payload = {
          merchant_payment_id: 'invalid-format',
          requested_amount: 100,
          currency: 'BDT',
          request_type: 'Deposit',
          bank_type: 'Bkash',
          request_status: 'Success',
          service_type: 'p2p_agent',
        };

        const result = await handler.process(createWebhookLog(payload));

        expect(result.success).toBe(false);
        expect(result.error).toContain('Could not extract transactionId');
      });
    });
  });
});
