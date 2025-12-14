import { Test, TestingModule } from '@nestjs/testing';
import { ConversionEventListener } from './conversion-event.listener';
import { PostbackSenderService } from '../services/postback-sender.service';
import { PostbackEvent } from '../entities/postback-config.entity';

describe('ConversionEventListener', () => {
  let listener: ConversionEventListener;
  let postbackSender: PostbackSenderService;

  const mockTenantId = 'tenant-123';
  const mockAffiliateId = 'affiliate-123';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConversionEventListener,
        {
          provide: PostbackSenderService,
          useValue: {
            queuePostback: jest.fn(),
          },
        },
      ],
    }).compile();

    listener = module.get<ConversionEventListener>(ConversionEventListener);
    postbackSender = module.get<PostbackSenderService>(PostbackSenderService);
  });

  it('should be defined', () => {
    expect(listener).toBeDefined();
  });

  describe('handleRegistration', () => {
    it('should queue registration postback', async () => {
      const payload = {
        tenantId: mockTenantId,
        affiliateId: mockAffiliateId,
        playerId: 'player-123',
        clickId: 'click-123',
      };

      await listener.handleRegistration(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        {
          playerId: 'player-123',
          clickId: 'click-123',
        },
      );
    });

    it('should handle errors gracefully', async () => {
      const payload = {
        tenantId: mockTenantId,
        affiliateId: mockAffiliateId,
        playerId: 'player-123',
      };

      jest.spyOn(postbackSender, 'queuePostback').mockRejectedValue(new Error('Queue error'));

      // Should not throw
      await expect(listener.handleRegistration(payload)).resolves.not.toThrow();
    });
  });

  describe('handleDeposit', () => {
    it('should queue FTD postback for first deposit', async () => {
      const now = new Date();
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 100,
        currency: 'USD',
        transactionId: 'txn-123',
        isFirstDeposit: true,
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
          firstDepositDate: now,
        },
        timestamp: now,
      };

      await listener.handleDeposit(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.FIRST_DEPOSIT,
        expect.objectContaining({
          playerId: 'player-123',
          amount: 100,
          currency: 'USD',
        }),
      );
    });

    it('should queue regular deposit postback', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 50,
        currency: 'USD',
        transactionId: 'txn-123',
        isFirstDeposit: false,
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
        },
      };

      await listener.handleDeposit(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.DEPOSIT,
        expect.objectContaining({
          playerId: 'player-123',
          amount: 50,
        }),
      );
    });

    it('should queue qualifying deposit postback when threshold met', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 100,
        currency: 'USD',
        transactionId: 'txn-123',
        qualifyingAmount: 50,
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
        },
      };

      await listener.handleDeposit(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.QUALIFYING_DEPOSIT,
        expect.objectContaining({
          playerId: 'player-123',
          amount: 100,
        }),
      );
    });

    it('should not queue qualifying deposit if threshold not met', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 30,
        currency: 'USD',
        transactionId: 'txn-123',
        qualifyingAmount: 50,
        attribution: {
          affiliateId: mockAffiliateId,
        },
      };

      await listener.handleDeposit(payload);

      // Should only call for regular deposit, not qualifying
      expect(postbackSender.queuePostback).toHaveBeenCalledTimes(1);
      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.DEPOSIT,
        expect.any(Object),
      );
    });
  });

  describe('handleWithdrawal', () => {
    it('should queue withdrawal postback', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 200,
        currency: 'USD',
        transactionId: 'txn-123',
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
        },
      };

      await listener.handleWithdrawal(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.WITHDRAWAL,
        expect.objectContaining({
          playerId: 'player-123',
          amount: 200,
        }),
      );
    });

    it('should not queue if no attribution', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 200,
        currency: 'USD',
      };

      await listener.handleWithdrawal(payload);

      expect(postbackSender.queuePostback).not.toHaveBeenCalled();
    });
  });

  describe('handleConversion', () => {
    it('should queue conversion postback', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        amount: 150,
        currency: 'USD',
        transactionId: 'txn-123',
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
        },
        metadata: { custom: 'data' },
      };

      await listener.handleConversion(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.CONVERSION,
        expect.objectContaining({
          playerId: 'player-123',
          amount: 150,
          metadata: { custom: 'data' },
        }),
      );
    });
  });

  describe('Kafka event handlers', () => {
    it('should handle Kafka deposit event', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        affiliateId: mockAffiliateId,
        amount: 100,
        currency: 'USD',
        transactionId: 'txn-123',
        isFirstDeposit: true,
        attribution: {
          affiliateId: mockAffiliateId,
          clickId: 'click-123',
        },
      };

      await listener.handleKafkaDeposit(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalled();
    });

    it('should handle Kafka registration event', async () => {
      const payload = {
        tenantId: mockTenantId,
        playerId: 'player-123',
        affiliateId: mockAffiliateId,
        clickId: 'click-123',
      };

      await listener.handleKafkaRegistration(payload);

      expect(postbackSender.queuePostback).toHaveBeenCalledWith(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        expect.objectContaining({
          playerId: 'player-123',
        }),
      );
    });
  });
});
