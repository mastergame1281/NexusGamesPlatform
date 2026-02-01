import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { WebhookHelperService } from './webhook-helper.service';
import { WebhookLog } from '../entities/webhook-log.entity';
import { TransactionService } from '@modules/transactions/services/transaction.service';
import { GammatrixCoreClient } from '@clients/gammatrix-core.client';
import { BonusEngineClient, ClaimBonusResponse } from '@clients/bonus-engine.client';

describe('WebhookHelperService', () => {
  let service: WebhookHelperService;
  let bonusEngineClient: jest.Mocked<BonusEngineClient>;
  let eventEmitter: jest.Mocked<EventEmitter2>;

  const mockWebhookLogRepo = {
    save: jest.fn(),
    findOne: jest.fn(),
  };

  const mockTransactionService = {
    findById: jest.fn(),
    updateStatus: jest.fn(),
  };

  const mockGammatrixClient = {
    getPlayerWallets: jest.fn(),
    creditWallet: jest.fn(),
    commitReservedFunds: jest.fn(),
    releaseFunds: jest.fn(),
  };

  const mockBonusEngineClient = {
    claimBonusForDeposit: jest.fn(),
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhookHelperService,
        {
          provide: getRepositoryToken(WebhookLog),
          useValue: mockWebhookLogRepo,
        },
        {
          provide: TransactionService,
          useValue: mockTransactionService,
        },
        {
          provide: GammatrixCoreClient,
          useValue: mockGammatrixClient,
        },
        {
          provide: BonusEngineClient,
          useValue: mockBonusEngineClient,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
      ],
    }).compile();

    service = module.get<WebhookHelperService>(WebhookHelperService);
    bonusEngineClient = module.get(BonusEngineClient);
    eventEmitter = module.get(EventEmitter2);
  });

  describe('claimBonusAfterDeposit', () => {
    const mockTransaction = {
      id: 'txn-123',
      userId: 'player-456',
      amount: '100.00',
      tenantId: 'tenant-789',
      metadata: {
        bonusPromoType: 'DEPOSIT_BONUS',
      },
    };

    const mockSuccessResponse: ClaimBonusResponse = {
      success: true,
      playerBonusId: 'pb-001',
      bonusId: 'bonus-001',
      bonusName: 'First Deposit Bonus',
      bonusAmount: 50,
    };

    it('should claim bonus when bonusPromoType is in transaction metadata', async () => {
      mockBonusEngineClient.claimBonusForDeposit.mockResolvedValue(mockSuccessResponse);

      const result = await service.claimBonusAfterDeposit(mockTransaction);

      expect(result).toEqual(mockSuccessResponse);
      expect(bonusEngineClient.claimBonusForDeposit).toHaveBeenCalledWith(
        {
          playerId: 'player-456',
          bonusType: 'DEPOSIT_BONUS',
          depositAmount: 100,
          transactionId: 'txn-123',
        },
        'tenant-789',
      );
    });

    it('should return null when no bonusPromoType in metadata', async () => {
      const transactionWithoutBonus = {
        id: 'txn-123',
        userId: 'player-456',
        amount: '100.00',
        tenantId: 'tenant-789',
        metadata: {},
      };

      const result = await service.claimBonusAfterDeposit(transactionWithoutBonus);

      expect(result).toBeNull();
      expect(bonusEngineClient.claimBonusForDeposit).not.toHaveBeenCalled();
    });

    it('should return null when tenantId is missing', async () => {
      const transactionWithoutTenant = {
        id: 'txn-123',
        userId: 'player-456',
        amount: '100.00',
        metadata: {
          bonusPromoType: 'DEPOSIT_BONUS',
        },
      };

      const result = await service.claimBonusAfterDeposit(transactionWithoutTenant);

      expect(result).toBeNull();
      expect(bonusEngineClient.claimBonusForDeposit).not.toHaveBeenCalled();
    });

    it('should emit deposit.bonus.claimed event on success', async () => {
      mockBonusEngineClient.claimBonusForDeposit.mockResolvedValue(mockSuccessResponse);

      await service.claimBonusAfterDeposit(mockTransaction);

      expect(eventEmitter.emit).toHaveBeenCalledWith('deposit.bonus.claimed', {
        transactionId: 'txn-123',
        playerId: 'player-456',
        bonusId: 'bonus-001',
        bonusName: 'First Deposit Bonus',
        bonusAmount: 50,
        depositAmount: '100.00',
        tenantId: 'tenant-789',
      });
    });

    it('should not emit event when bonus claim fails', async () => {
      const failResponse: ClaimBonusResponse = {
        success: false,
        error: 'No active bonus found',
      };
      mockBonusEngineClient.claimBonusForDeposit.mockResolvedValue(failResponse);

      const result = await service.claimBonusAfterDeposit(mockTransaction);

      expect(result).toEqual(failResponse);
      expect(eventEmitter.emit).not.toHaveBeenCalled();
    });

    it('should use tenantId from metadata when not on transaction root', async () => {
      const transactionWithMetadataTenant = {
        id: 'txn-123',
        userId: 'player-456',
        amount: '100.00',
        metadata: {
          bonusPromoType: 'DEPOSIT_BONUS',
          tenantId: 'metadata-tenant-123',
        },
      };

      mockBonusEngineClient.claimBonusForDeposit.mockResolvedValue(mockSuccessResponse);

      await service.claimBonusAfterDeposit(transactionWithMetadataTenant);

      expect(bonusEngineClient.claimBonusForDeposit).toHaveBeenCalledWith(
        expect.any(Object),
        'metadata-tenant-123',
      );
    });

    it('should return null when metadata is undefined', async () => {
      const transactionWithoutMetadata = {
        id: 'txn-123',
        userId: 'player-456',
        amount: '100.00',
        tenantId: 'tenant-789',
      };

      const result = await service.claimBonusAfterDeposit(transactionWithoutMetadata);

      expect(result).toBeNull();
      expect(bonusEngineClient.claimBonusForDeposit).not.toHaveBeenCalled();
    });
  });
});
