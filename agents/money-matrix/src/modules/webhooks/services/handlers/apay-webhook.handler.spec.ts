import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { APayWebhookHandler } from './apay-webhook.handler';
import { WebhookHelperService } from '../webhook-helper.service';
import { APayProjectMapping } from '@modules/providers/entities/apay-project-mapping.entity';
import { WebhookLog, WebhookStatus } from '../../entities/webhook-log.entity';
import { TransactionStatus } from '@modules/transactions/entities/transaction.entity';

describe('APayWebhookHandler', () => {
  let handler: APayWebhookHandler;
  let helper: jest.Mocked<WebhookHelperService>;
  let projectMappingRepo: jest.Mocked<Repository<APayProjectMapping>>;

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

  const mockProjectMappingRepo = {
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        APayWebhookHandler,
        {
          provide: WebhookHelperService,
          useValue: mockHelper,
        },
        {
          provide: getRepositoryToken(APayProjectMapping),
          useValue: mockProjectMappingRepo,
        },
      ],
    }).compile();

    handler = module.get<APayWebhookHandler>(APayWebhookHandler);
    helper = module.get(WebhookHelperService);
    projectMappingRepo = module.get(getRepositoryToken(APayProjectMapping));

    jest.clearAllMocks();
  });

  describe('initialization', () => {
    it('should be defined', () => {
      expect(handler).toBeDefined();
    });
  });

  describe('process', () => {
    const createWebhookLog = (payload: any): WebhookLog => ({
      id: 'webhook-123',
      providerCode: 'apay',
      eventType: 'payment.callback',
      payload,
      status: WebhookStatus.RECEIVED,
      receivedAt: new Date(),
    } as WebhookLog);

    describe('deposit success', () => {
      const successPayload = {
        order_id: 'apay-order-123',
        custom_transaction_id: 'DEP_txn-456',
        custom_user_id: 'player-789',
        project_id: 'project-abc',
        amount: 100,
        currency: 'BDT',
        payment_system: 'bkash',
        status: 'Success',
        message: 'Payment completed',
      };

      beforeEach(() => {
        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });
      });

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
        expect(mockHelper.updateTransactionStatus).toHaveBeenCalledWith(
          'txn-456',
          TransactionStatus.SUCCESS,
        );
        expect(mockHelper.creditWalletAfterDeposit).toHaveBeenCalled();
        expect(mockHelper.emitSuccessEvent).toHaveBeenCalled();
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
        expect(mockHelper.updateTransactionStatus).not.toHaveBeenCalled();
      });
    });

    describe('deposit failed', () => {
      const failedPayload = {
        order_id: 'apay-order-123',
        custom_transaction_id: 'DEP_txn-456',
        project_id: 'project-abc',
        status: 'Failed',
        message: 'Insufficient funds',
        payment_system: 'bkash',
      };

      beforeEach(() => {
        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });
      });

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
        expect(mockHelper.updateTransactionStatus).toHaveBeenCalledWith(
          'txn-456',
          TransactionStatus.FAILED,
        );
        expect(mockHelper.emitFailedEvent).toHaveBeenCalled();
      });
    });

    describe('withdrawal success', () => {
      const withdrawalSuccessPayload = {
        order_id: 'apay-wd-123',
        custom_transaction_id: 'WD_txn-789',
        project_id: 'project-abc',
        status: 'Success',
        amount: 50,
        currency: 'BDT',
        payment_system: 'bkash',
      };

      beforeEach(() => {
        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });
      });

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
        order_id: 'apay-wd-123',
        custom_transaction_id: 'WD_txn-789',
        project_id: 'project-abc',
        status: 'Failed',
        message: 'Invalid account',
        payment_system: 'bkash',
      };

      beforeEach(() => {
        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });
      });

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
        expect(mockHelper.releaseFundsForWithdrawal).toHaveBeenCalledWith(
          'wallet-123',
          50,
        );
      });
    });

    describe('unknown project', () => {
      it('should return success but not process for unknown project', async () => {
        const payload = {
          order_id: 'apay-123',
          custom_transaction_id: 'DEP_txn-456',
          project_id: 'unknown-project',
          status: 'Success',
        };

        mockProjectMappingRepo.findOne.mockResolvedValue(null);

        const result = await handler.process(createWebhookLog(payload));

        expect(result.success).toBe(true);
        expect(result.action).toBe('unknown_project');
        expect(mockHelper.updateTransactionStatus).not.toHaveBeenCalled();
      });
    });

    describe('pending status', () => {
      it('should acknowledge pending status without processing', async () => {
        const payload = {
          order_id: 'apay-123',
          custom_transaction_id: 'DEP_txn-456',
          project_id: 'project-abc',
          status: 'Pending',
        };

        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });

        const result = await handler.process(createWebhookLog(payload));

        expect(result.success).toBe(true);
        expect(result.action).toBe('pending');
        expect(mockHelper.updateTransactionStatus).not.toHaveBeenCalled();
      });
    });

    describe('invalid transaction ID', () => {
      it('should fail for invalid custom_transaction_id format', async () => {
        const payload = {
          order_id: 'apay-123',
          custom_transaction_id: 'invalid-format',
          project_id: 'project-abc',
          status: 'Success',
        };

        mockProjectMappingRepo.findOne.mockResolvedValue({
          projectId: 'project-abc',
          tenantId: 'tenant-123',
        });

        const result = await handler.process(createWebhookLog(payload));

        expect(result.success).toBe(false);
        expect(result.error).toContain('Could not extract transactionId');
      });
    });
  });
});
