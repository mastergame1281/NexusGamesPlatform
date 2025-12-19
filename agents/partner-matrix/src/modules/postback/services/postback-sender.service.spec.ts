import { Test, TestingModule } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { HttpService } from '@nestjs/axios';
import { PostbackSenderService } from './postback-sender.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { PostbackEvent, PostbackConfig } from '../entities/postback-config.entity';
import { of } from 'rxjs';

describe('PostbackSenderService', () => {
  let service: PostbackSenderService;
  let prisma: PrismaService;
  let httpService: HttpService;
  let mockQueue: any;

  const mockTenantId = 'tenant-123';
  const mockAffiliateId = 'affiliate-123';

  const mockPostbackConfig: PostbackConfig = {
    url: 'https://partner.com/postback?event={event}&player={player_id}&amount={amount}',
    method: 'GET',
    enabled: true,
    events: [PostbackEvent.REGISTRATION, PostbackEvent.FIRST_DEPOSIT, PostbackEvent.DEPOSIT],
    parameters: {},
    securityConfig: {
      type: 'signature',
      secret: 'test-secret-key',
    },
    retryConfig: {
      maxAttempts: 3,
      backoffMultiplier: 2,
      initialDelay: 60000,
      maxDelay: 3600000,
    },
  };

  beforeEach(async () => {
    mockQueue = {
      add: jest.fn().mockResolvedValue({}),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PostbackSenderService,
        {
          provide: PrismaService,
          useValue: {
            affiliate: {
              findFirst: jest.fn(),
            },
            postbackLog: {
              create: jest.fn(),
              findMany: jest.fn(),
              count: jest.fn(),
              findFirst: jest.fn(),
              groupBy: jest.fn(),
            },
          },
        },
        {
          provide: HttpService,
          useValue: {
            axiosRef: {
              get: jest.fn(),
              post: jest.fn(),
            },
            get: jest.fn(),
            post: jest.fn(),
          },
        },
        {
          provide: getQueueToken('postback'),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get<PostbackSenderService>(PostbackSenderService);
    prisma = module.get<PrismaService>(PrismaService);
    httpService = module.get<HttpService>(HttpService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('queuePostback', () => {
    it('should queue postback for enabled affiliate', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: { postbackConfig: mockPostbackConfig },
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);

      await service.queuePostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        {
          playerId: 'player-123',
          clickId: 'click-123',
        },
      );

      expect(mockQueue.add).toHaveBeenCalledWith(
        'send',
        expect.objectContaining({
          tenantId: mockTenantId,
          affiliateId: mockAffiliateId,
          config: mockPostbackConfig,
          attempt: 0,
        }),
        expect.any(Object),
      );
    });

    it('should not queue if postback not enabled', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: {
          postbackConfig: { ...mockPostbackConfig, enabled: false },
        },
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);

      await service.queuePostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        { playerId: 'player-123' },
      );

      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should not queue if event not configured', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: {
          postbackConfig: {
            ...mockPostbackConfig,
            events: [PostbackEvent.REGISTRATION],
          },
        },
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);

      await service.queuePostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.DEPOSIT,
        { playerId: 'player-123' },
      );

      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should not queue if affiliate not found', async () => {
      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);

      await service.queuePostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        { playerId: 'player-123' },
      );

      expect(mockQueue.add).not.toHaveBeenCalled();
    });
  });

  describe('processPostback', () => {
    const mockJob = {
      tenantId: mockTenantId,
      affiliateId: mockAffiliateId,
      config: mockPostbackConfig,
      data: {
        affiliateId: mockAffiliateId,
        affiliateCode: 'AFF123',
        playerId: 'player-123',
        event: PostbackEvent.REGISTRATION,
        timestamp: new Date(),
      },
      attempt: 0,
    };

    it('should send GET request successfully', async () => {
      const mockResponse = {
        status: 200,
        data: 'OK',
      };

      jest.spyOn(httpService, 'get').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      const result = await service.processPostback(mockJob);

      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
      expect(prisma.postbackLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            status: 'SUCCESS',
            statusCode: 200,
          }),
        }),
      );
    });

    it('should handle failed request and schedule retry', async () => {
      const mockError = new Error('Network error');

      jest.spyOn(httpService, 'get').mockImplementation(() => {
        throw mockError;
      });
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      const result = await service.processPostback(mockJob);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Network error');
      expect(mockQueue.add).toHaveBeenCalledWith(
        'send',
        expect.objectContaining({
          attempt: 1,
        }),
        expect.objectContaining({
          delay: expect.any(Number),
        }),
      );
    });

    it('should not retry after max attempts', async () => {
      const mockError = new Error('Network error');
      const jobWithMaxAttempts = { ...mockJob, attempt: 2 };

      jest.spyOn(httpService, 'get').mockImplementation(() => {
        throw mockError;
      });
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      // Clear any previous queue calls
      mockQueue.add.mockClear();

      await service.processPostback(jobWithMaxAttempts);

      // Should not schedule another retry
      expect(mockQueue.add).not.toHaveBeenCalled();
    });

    it('should send POST request with body', async () => {
      const postConfig = { ...mockPostbackConfig, method: 'POST' as const };
      const postJob = { ...mockJob, config: postConfig };

      const mockResponse = {
        status: 200,
        data: { success: true },
      };

      jest.spyOn(httpService, 'post').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      const result = await service.processPostback(postJob);

      expect(result.success).toBe(true);
      expect(httpService.post).toHaveBeenCalled();
    });
  });

  describe('getPostbackLogs', () => {
    it('should get logs with filters', async () => {
      const mockLogs = [
        {
          id: '1',
          event: PostbackEvent.REGISTRATION,
          status: 'SUCCESS',
          createdAt: new Date(),
        },
      ];

      jest.spyOn(prisma.postbackLog, 'findMany').mockResolvedValue(mockLogs as any);

      const result = await service.getPostbackLogs(mockTenantId, mockAffiliateId, {
        event: PostbackEvent.REGISTRATION,
        status: 'SUCCESS',
        limit: 50,
      });

      expect(result).toEqual(mockLogs);
      expect(prisma.postbackLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: mockTenantId,
            affiliateId: mockAffiliateId,
            event: PostbackEvent.REGISTRATION,
            status: 'SUCCESS',
          }),
          take: 50,
        }),
      );
    });
  });

  describe('getPostbackStats', () => {
    it('should return postback statistics', async () => {
      jest.spyOn(prisma.postbackLog, 'count')
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(80) // success
        .mockResolvedValueOnce(15) // failed
        .mockResolvedValueOnce(5); // pending

      jest.spyOn(prisma.postbackLog, 'groupBy').mockResolvedValue([
        { event: PostbackEvent.REGISTRATION, _count: { event: 30 } },
        { event: PostbackEvent.DEPOSIT, _count: { event: 70 } },
      ] as any);

      jest.spyOn(prisma.postbackLog, 'findFirst')
        .mockResolvedValueOnce({ createdAt: new Date() } as any)
        .mockResolvedValueOnce({ createdAt: new Date() } as any);

      const result = await service.getPostbackStats(mockTenantId, mockAffiliateId);

      expect(result.total).toBe(100);
      expect(result.success).toBe(80);
      expect(result.failed).toBe(15);
      expect(result.successRate).toBe(80);
      expect(result.eventBreakdown).toBeDefined();
    });
  });

  describe('testPostback', () => {
    it('should send test postback', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: { postbackConfig: mockPostbackConfig },
      };

      const mockResponse = {
        status: 200,
        data: 'OK',
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(httpService, 'get').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      const result = await service.testPostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
      );

      expect(result.success).toBe(true);
      expect(result.statusCode).toBe(200);
    });

    it('should throw error if affiliate not found', async () => {
      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(null);

      await expect(
        service.testPostback(mockTenantId, mockAffiliateId, PostbackEvent.REGISTRATION),
      ).rejects.toThrow('Affiliate not found');
    });

    it('should throw error if config not found', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: {},
      };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);

      await expect(
        service.testPostback(mockTenantId, mockAffiliateId, PostbackEvent.REGISTRATION),
      ).rejects.toThrow('Postback config not found');
    });
  });

  describe('URL building', () => {
    it('should replace macros correctly', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: { postbackConfig: mockPostbackConfig },
      };

      const mockResponse = { status: 200, data: 'OK' };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(httpService, 'get').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      await service.testPostback(
        mockTenantId,
        mockAffiliateId,
        PostbackEvent.REGISTRATION,
        {
          playerId: 'player-123',
          amount: 100,
        },
      );

      // Verify URL was called with replaced macros
      expect(httpService.get).toHaveBeenCalledWith(
        expect.stringContaining('event=registration'),
        expect.any(Object),
      );
      expect(httpService.get).toHaveBeenCalledWith(
        expect.stringContaining('player=player-123'),
        expect.any(Object),
      );
      expect(httpService.get).toHaveBeenCalledWith(
        expect.stringContaining('amount=100'),
        expect.any(Object),
      );
    });
  });

  describe('Security', () => {
    it('should add signature header for signature type', async () => {
      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: { postbackConfig: mockPostbackConfig },
      };

      const mockResponse = { status: 200, data: 'OK' };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(httpService, 'get').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      await service.testPostback(mockTenantId, mockAffiliateId, PostbackEvent.REGISTRATION);

      expect(httpService.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            'X-Postback-Signature': expect.any(String),
          }),
        }),
      );
    });

    it('should add bearer token for token type', async () => {
      const tokenConfig = {
        ...mockPostbackConfig,
        securityConfig: {
          type: 'token' as const,
          token: 'test-bearer-token',
        },
      };

      const mockAffiliate = {
        id: mockAffiliateId,
        code: 'AFF123',
        metadata: { postbackConfig: tokenConfig },
      };

      const mockResponse = { status: 200, data: 'OK' };

      jest.spyOn(prisma.affiliate, 'findFirst').mockResolvedValue(mockAffiliate as any);
      jest.spyOn(httpService, 'get').mockReturnValue(of(mockResponse) as any);
      jest.spyOn(prisma.postbackLog, 'create').mockResolvedValue({} as any);

      await service.testPostback(mockTenantId, mockAffiliateId, PostbackEvent.REGISTRATION);

      expect(httpService.get).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer test-bearer-token',
          }),
        }),
      );
    });
  });
});
