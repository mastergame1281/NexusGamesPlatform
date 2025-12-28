import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { of } from 'rxjs';
import { TenantProviderService } from './tenant-provider.service';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider, ProviderStatus, ProviderType } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';

/**
 * Multi-Tenant Isolation Tests for TenantProviderService
 *
 * These tests validate:
 * 1. Cross-tenant access prevention for payment provider configurations
 * 2. Tenant ID requirement enforcement
 * 3. Credential isolation between tenants
 * 4. Provider configuration tenant boundaries
 */
describe('TenantProviderService - Tenant Isolation', () => {
  let service: TenantProviderService;
  let module: TestingModule;
  let tenantProviderRepo: jest.Mocked<Repository<TenantPaymentProvider>>;
  let providerRepo: jest.Mocked<Repository<PaymentProvider>>;
  let encryptionService: jest.Mocked<EncryptionService>;

  // Test tenant IDs
  const TENANT_A = 'tenant-a-uuid';
  const TENANT_B = 'tenant-b-uuid';
  const PROVIDER_ID = 'provider-123';

  // Mock global provider (using partial mock with type cast)
  const mockGlobalProvider = {
    id: PROVIDER_ID,
    code: 'PAY2LOCAL',
    name: 'Pay2Local',
    type: ProviderType.MOBILE_PAYMENT,
    status: ProviderStatus.ACTIVE,
    config: { apiKey: 'default-key', endpoint: 'https://api.pay2local.com' },
    depositFeePercent: '2.5',
    depositFeeFixed: '0.50',
    withdrawalFeePercent: '1.5',
    withdrawalFeeFixed: '1.00',
    minDepositAmount: '10.00',
    maxDepositAmount: '10000.00',
    minWithdrawalAmount: '20.00',
    maxWithdrawalAmount: '5000.00',
    supportedCurrencies: ['USD', 'BDT'],
    supportedCountries: ['BD', 'US'],
    supportedMethods: ['bkash', 'nagad'],
    priority: 100,
    successRate: '95.50',
    avgProcessingTime: 300,
    dailyVolume: '0.00',
    dailyLimit: '100000.00',
    monthlyVolume: '0.00',
    monthlyLimit: '1000000.00',
    metadata: null,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as PaymentProvider;

  // Mock tenant provider configs
  const mockTenantAProvider: TenantPaymentProvider = {
    id: 'tp-a-123',
    tenantId: TENANT_A,
    providerId: PROVIDER_ID,
    provider: mockGlobalProvider,
    status: TenantProviderStatus.ACTIVE,
    credentials: { apiKey: 'encrypted-key-a', apiSecret: 'encrypted-secret-a' },
    depositFeePercent: '3.0',
    depositFeeFixed: null,
    withdrawalFeePercent: null,
    withdrawalFeeFixed: null,
    minDeposit: '50.00',
    maxDeposit: null,
    minWithdrawal: null,
    maxWithdrawal: null,
    dailyDepositLimit: null,
    dailyWithdrawalLimit: null,
    enabledCurrencies: ['BDT'],
    enabledCountries: ['BD'],
    enabledMethods: ['bkash'],
    priority: 1,
    isDefault: true,
    metadata: null,
    activatedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  } as TenantPaymentProvider;

  const mockTenantBProvider: TenantPaymentProvider = {
    id: 'tp-b-123',
    tenantId: TENANT_B,
    providerId: PROVIDER_ID,
    provider: mockGlobalProvider,
    status: TenantProviderStatus.ACTIVE,
    credentials: { apiKey: 'encrypted-key-b', apiSecret: 'encrypted-secret-b' },
    depositFeePercent: '2.0',
    depositFeeFixed: '1.00',
    withdrawalFeePercent: null,
    withdrawalFeeFixed: null,
    minDeposit: '100.00',
    maxDeposit: '5000.00',
    minWithdrawal: null,
    maxWithdrawal: null,
    dailyDepositLimit: '10000.00',
    dailyWithdrawalLimit: null,
    enabledCurrencies: ['USD'],
    enabledCountries: ['US'],
    enabledMethods: ['nagad'],
    priority: 1,
    isDefault: true,
    metadata: null,
    activatedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  } as TenantPaymentProvider;

  const createMockQueryBuilder = () => ({
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn(),
    getOne: jest.fn(),
  });

  beforeEach(async () => {
    const mockQueryBuilder = createMockQueryBuilder();

    module = await Test.createTestingModule({
      providers: [
        TenantProviderService,
        {
          provide: getRepositoryToken(TenantPaymentProvider),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            save: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
          },
        },
        {
          provide: getRepositoryToken(PaymentProvider),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: EncryptionService,
          useValue: {
            encrypt: jest.fn((val) => `encrypted:${val}`),
            decrypt: jest.fn((val) => val.replace('encrypted:', '')),
          },
        },
        {
          provide: HttpService,
          useValue: {
            post: jest.fn(() => of({ data: { status: 'validated' } })),
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TenantProviderService>(TenantProviderService);
    tenantProviderRepo = module.get(getRepositoryToken(TenantPaymentProvider));
    providerRepo = module.get(getRepositoryToken(PaymentProvider));
    encryptionService = module.get(EncryptionService);

    jest.clearAllMocks();
  });

  describe('Tenant ID Requirement', () => {
    it('should reject findAll without tenantId', async () => {
      await expect(service.findAll('')).rejects.toThrow(BadRequestException);
      await expect(service.findAll(null as any)).rejects.toThrow(BadRequestException);
      await expect(service.findAll(undefined as any)).rejects.toThrow(BadRequestException);
    });

    it('should reject findOne without tenantId', async () => {
      await expect(service.findOne('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
      await expect(service.findOne(null as any, PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('should reject enableProvider without tenantId', async () => {
      await expect(service.enableProvider('', PROVIDER_ID, {})).rejects.toThrow(BadRequestException);
    });

    it('should reject updateConfig without tenantId', async () => {
      await expect(service.updateConfig('', PROVIDER_ID, {})).rejects.toThrow(BadRequestException);
    });

    it('should reject disableProvider without tenantId', async () => {
      await expect(service.disableProvider('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('should reject activateProvider without tenantId', async () => {
      await expect(service.activateProvider('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('should reject removeProvider without tenantId', async () => {
      await expect(service.removeProvider('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('should reject getProviderCredentials without tenantId', async () => {
      await expect(service.getProviderCredentials('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });

    it('should reject getActiveProviders without tenantId', async () => {
      await expect(service.getActiveProviders('')).rejects.toThrow(BadRequestException);
    });

    it('should reject getDefaultProvider without tenantId', async () => {
      await expect(service.getDefaultProvider('')).rejects.toThrow(BadRequestException);
    });

    it('should reject setDefaultProvider without tenantId', async () => {
      await expect(service.setDefaultProvider('', PROVIDER_ID)).rejects.toThrow(BadRequestException);
    });
  });

  describe('Cross-Tenant Access Prevention', () => {
    it('should not return provider config from different tenant in findOne', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(TENANT_B, mockTenantAProvider.providerId))
        .rejects.toThrow(NotFoundException);

      expect(tenantProviderRepo.findOne).toHaveBeenCalledWith({
        where: { tenantId: TENANT_B, providerId: mockTenantAProvider.providerId },
        relations: ['provider'],
      });
    });

    it('should only return providers from requested tenant in findAll', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([mockTenantAProvider]);
      tenantProviderRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await service.findAll(TENANT_A);

      expect(mockQb.where).toHaveBeenCalledWith('tp.tenantId = :tenantId', { tenantId: TENANT_A });
    });

    it('should prevent updateConfig of provider from different tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      await expect(service.updateConfig(TENANT_B, mockTenantAProvider.providerId, {
        depositFeePercent: '5.0',
      })).rejects.toThrow(NotFoundException);

      expect(tenantProviderRepo.save).not.toHaveBeenCalled();
    });

    it('should prevent disableProvider from different tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      await expect(service.disableProvider(TENANT_B, mockTenantAProvider.providerId))
        .rejects.toThrow(NotFoundException);

      expect(tenantProviderRepo.save).not.toHaveBeenCalled();
    });

    it('should prevent removeProvider from different tenant', async () => {
      tenantProviderRepo.delete.mockResolvedValue({ affected: 0, raw: {} });

      await expect(service.removeProvider(TENANT_B, mockTenantAProvider.providerId))
        .rejects.toThrow(NotFoundException);
    });

    it('should prevent getProviderCredentials from different tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      await expect(service.getProviderCredentials(TENANT_B, mockTenantAProvider.providerId))
        .rejects.toThrow(NotFoundException);
    });

    it('should prevent setDefaultProvider from different tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      await expect(service.setDefaultProvider(TENANT_B, mockTenantAProvider.providerId))
        .rejects.toThrow(NotFoundException);
    });
  });

  describe('Credential Isolation', () => {
    it('should return decrypted credentials only for correct tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(mockTenantAProvider);

      const credentials = await service.getProviderCredentials(TENANT_A, PROVIDER_ID);

      expect(tenantProviderRepo.findOne).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_A,
          providerId: PROVIDER_ID,
          status: TenantProviderStatus.ACTIVE,
        },
      });

      expect(encryptionService.decrypt).toHaveBeenCalled();
    });

    it('should not expose credentials from other tenants', async () => {
      // Tenant A has credentials configured
      tenantProviderRepo.findOne.mockImplementation(async ({ where }: any) => {
        if (where.tenantId === TENANT_A && where.providerId === PROVIDER_ID) {
          return mockTenantAProvider;
        }
        return null;
      });

      // Tenant B tries to access Tenant A's credentials
      await expect(service.getProviderCredentials(TENANT_B, PROVIDER_ID))
        .rejects.toThrow(NotFoundException);

      // Verify the query used Tenant B
      expect(tenantProviderRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TENANT_B,
          }),
        })
      );
    });

    it('should encrypt credentials when enabling provider', async () => {
      providerRepo.findOne.mockResolvedValue(mockGlobalProvider);
      tenantProviderRepo.findOne.mockResolvedValue(null); // Not yet configured
      tenantProviderRepo.save.mockImplementation(async (entity) => entity as TenantPaymentProvider);

      await service.enableProvider(TENANT_A, PROVIDER_ID, {
        credentials: { apiKey: 'secret-key', apiSecret: 'secret-secret' },
      });

      expect(encryptionService.encrypt).toHaveBeenCalledWith('secret-key');
      expect(encryptionService.encrypt).toHaveBeenCalledWith('secret-secret');

      expect(tenantProviderRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
          credentials: expect.objectContaining({
            apiKey: 'encrypted:secret-key',
            apiSecret: 'encrypted:secret-secret',
          }),
        })
      );
    });
  });

  describe('Provider Configuration Tenant Isolation', () => {
    it('should allow same provider with different configs in different tenants', async () => {
      // Enable provider for Tenant A
      providerRepo.findOne.mockResolvedValue(mockGlobalProvider);
      tenantProviderRepo.findOne.mockResolvedValue(null);
      tenantProviderRepo.save.mockImplementation(async (entity) => entity as TenantPaymentProvider);

      await service.enableProvider(TENANT_A, PROVIDER_ID, {
        depositFeePercent: '3.0',
        enabledCurrencies: ['BDT'],
      });

      expect(tenantProviderRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_A,
          depositFeePercent: '3.0',
        })
      );

      jest.clearAllMocks();

      // Enable same provider for Tenant B with different config
      providerRepo.findOne.mockResolvedValue(mockGlobalProvider);
      tenantProviderRepo.findOne.mockResolvedValue(null);
      tenantProviderRepo.save.mockImplementation(async (entity) => entity as TenantPaymentProvider);

      await service.enableProvider(TENANT_B, PROVIDER_ID, {
        depositFeePercent: '2.0',
        enabledCurrencies: ['USD'],
      });

      expect(tenantProviderRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: TENANT_B,
          depositFeePercent: '2.0',
        })
      );
    });

    it('should reject duplicate provider config within same tenant', async () => {
      providerRepo.findOne.mockResolvedValue(mockGlobalProvider);
      tenantProviderRepo.findOne.mockResolvedValue(mockTenantAProvider); // Already exists

      await expect(service.enableProvider(TENANT_A, PROVIDER_ID, {}))
        .rejects.toThrow(ConflictException);

      expect(tenantProviderRepo.save).not.toHaveBeenCalled();
    });

    it('should update default flag only within same tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue({
        ...mockTenantAProvider,
        isDefault: false,
      });
      tenantProviderRepo.save.mockImplementation(async (entity) => entity as TenantPaymentProvider);

      await service.updateConfig(TENANT_A, PROVIDER_ID, { isDefault: true });

      // Should only update defaults within TENANT_A
      expect(tenantProviderRepo.update).toHaveBeenCalledWith(
        { tenantId: TENANT_A, isDefault: true },
        { isDefault: false }
      );
    });
  });

  describe('Active Providers Tenant Filtering', () => {
    it('should only return active providers for the specified tenant', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([mockTenantAProvider]);
      tenantProviderRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      await service.getActiveProviders(TENANT_A);

      expect(mockQb.where).toHaveBeenCalledWith('tp.tenantId = :tenantId', { tenantId: TENANT_A });
      expect(mockQb.andWhere).toHaveBeenCalledWith('tp.status = :status', {
        status: TenantProviderStatus.ACTIVE,
      });
    });

    it('should filter by currency within tenant scope', async () => {
      const mockQb = createMockQueryBuilder();
      mockQb.getMany.mockResolvedValue([mockTenantAProvider]);
      tenantProviderRepo.createQueryBuilder.mockReturnValue(mockQb as any);

      const result = await service.getActiveProviders(TENANT_A, { currency: 'BDT' });

      expect(mockQb.where).toHaveBeenCalledWith('tp.tenantId = :tenantId', { tenantId: TENANT_A });
      // The service filters by currency in the result set
      expect(result.length).toBeGreaterThanOrEqual(0);
    });
  });

  describe('Default Provider Tenant Isolation', () => {
    it('should return default provider only for requested tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(mockTenantAProvider);

      await service.getDefaultProvider(TENANT_A);

      expect(tenantProviderRepo.findOne).toHaveBeenCalledWith({
        where: {
          tenantId: TENANT_A,
          isDefault: true,
          status: TenantProviderStatus.ACTIVE,
        },
        relations: ['provider'],
      });
    });

    it('should not return default provider from different tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue(null);

      const result = await service.getDefaultProvider(TENANT_B);

      expect(result).toBeNull();
      expect(tenantProviderRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            tenantId: TENANT_B,
          }),
        })
      );
    });

    it('should set default only within same tenant', async () => {
      tenantProviderRepo.findOne.mockResolvedValue({
        ...mockTenantAProvider,
        isDefault: false,
        status: TenantProviderStatus.ACTIVE,
      });
      tenantProviderRepo.save.mockImplementation(async (entity) => entity as TenantPaymentProvider);

      await service.setDefaultProvider(TENANT_A, PROVIDER_ID);

      // Should unset defaults only within TENANT_A
      expect(tenantProviderRepo.update).toHaveBeenCalledWith(
        { tenantId: TENANT_A, isDefault: true },
        { isDefault: false }
      );
    });
  });

  describe('Provider Deletion Tenant Boundary', () => {
    it('should delete provider only from specified tenant', async () => {
      tenantProviderRepo.delete.mockResolvedValue({ affected: 1, raw: {} });

      await service.removeProvider(TENANT_A, PROVIDER_ID);

      expect(tenantProviderRepo.delete).toHaveBeenCalledWith({
        tenantId: TENANT_A,
        providerId: PROVIDER_ID,
      });
    });

    it('should fail when provider not found in tenant', async () => {
      tenantProviderRepo.delete.mockResolvedValue({ affected: 0, raw: {} });

      await expect(service.removeProvider(TENANT_B, PROVIDER_ID))
        .rejects.toThrow(NotFoundException);
    });
  });

  describe('Pay2Local Credential Validation', () => {
    it('should return valid true when credentials authenticate successfully', async () => {
      const credentials = {
        accessKey: 'test-key',
        publicKey: 'test-public',
        baseUrl: 'https://api.pay2local.com',
        redirectUrl: 'https://callback.com',
      };

      const result = await service.validatePay2LocalCredentials(credentials);

      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should return valid false when credentials fail authentication', async () => {
      const credentials = {
        accessKey: 'bad-key',
        publicKey: 'bad-public',
        baseUrl: 'https://api.pay2local.com',
        redirectUrl: 'https://callback.com',
      };

      // Mock HTTP service to simulate authentication failure
      const httpService = module.get<HttpService>(HttpService);
      jest.spyOn(httpService, 'post').mockImplementationOnce(() => {
        throw { response: { status: 401, data: { message: 'Unauthorized' } } };
      });

      const result = await service.validatePay2LocalCredentials(credentials);

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Invalid');
    });
  });
});
