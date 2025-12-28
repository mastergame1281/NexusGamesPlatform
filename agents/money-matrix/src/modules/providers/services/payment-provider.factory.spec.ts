import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { PaymentProviderFactory } from './payment-provider.factory';
import { TenantPaymentProvider, TenantProviderStatus } from '../entities/tenant-provider.entity';
import { PaymentProvider } from '../entities/provider.entity';
import { EncryptionService } from '@common/services/encryption.service';
import { CircuitBreakerService } from '@common/resilience/circuit-breaker.service';
import { Pay2LocalProvider } from '../integrations/pay2local.provider';
import {
  ProviderNotConfiguredException,
  ProviderNotActiveException,
} from '../exceptions';

describe('PaymentProviderFactory', () => {
  let factory: PaymentProviderFactory;
  let tenantProviderRepo: Repository<TenantPaymentProvider>;
  let providerRepo: Repository<PaymentProvider>;
  let encryptionService: EncryptionService;
  let httpService: HttpService;
  let circuitBreaker: CircuitBreakerService;

  const mockTenantProviderRepo = {
    findOne: jest.fn(),
    save: jest.fn(),
  };

  const mockProviderRepo = {
    findOne: jest.fn(),
  };

  const mockEncryptionService = {
    decrypt: jest.fn(),
  };

  const mockHttpService = {};

  const mockCircuitBreaker = {
    execute: jest.fn((name, fn) => fn()),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentProviderFactory,
        {
          provide: getRepositoryToken(TenantPaymentProvider),
          useValue: mockTenantProviderRepo,
        },
        {
          provide: getRepositoryToken(PaymentProvider),
          useValue: mockProviderRepo,
        },
        {
          provide: EncryptionService,
          useValue: mockEncryptionService,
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

    factory = module.get<PaymentProviderFactory>(PaymentProviderFactory);
    tenantProviderRepo = module.get(getRepositoryToken(TenantPaymentProvider));
    providerRepo = module.get(getRepositoryToken(PaymentProvider));
    encryptionService = module.get(EncryptionService);
    httpService = module.get(HttpService);
    circuitBreaker = module.get(CircuitBreakerService);

    jest.clearAllMocks();
  });

  describe('createProvider', () => {
    it('should throw ProviderNotConfiguredException when provider not found and autoProvision is true', async () => {
      mockTenantProviderRepo.findOne.mockResolvedValue(null);
      mockProviderRepo.findOne.mockResolvedValue({
        id: 'provider-id',
        code: 'pay2local',
      });

      await expect(
        factory.createProvider('tenant-1', 'pay2local', { autoProvision: true }),
      ).rejects.toThrow(ProviderNotConfiguredException);

      expect(mockTenantProviderRepo.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 'tenant-1',
          providerId: 'provider-id',
          status: TenantProviderStatus.PENDING_SETUP,
        }),
      );
    });

    it('should throw ProviderNotActiveException when provider is not active', async () => {
      mockTenantProviderRepo.findOne.mockResolvedValue({
        id: 'tp-id',
        tenantId: 'tenant-1',
        providerId: 'provider-id',
        status: TenantProviderStatus.INACTIVE,
        provider: { code: 'pay2local' },
      });

      await expect(
        factory.createProvider('tenant-1', 'pay2local'),
      ).rejects.toThrow(ProviderNotActiveException);
    });

    it('should create Pay2LocalProvider with decrypted credentials', async () => {
      const encryptedCreds = {
        accessKey: 'encrypted-access',
        publicKey: 'encrypted-public',
        baseUrl: 'encrypted-url',
        redirectUrl: 'encrypted-redirect',
      };

      mockTenantProviderRepo.findOne.mockResolvedValue({
        id: 'tp-id',
        tenantId: 'tenant-1',
        providerId: 'provider-id',
        status: TenantProviderStatus.ACTIVE,
        credentials: encryptedCreds,
        provider: { code: 'pay2local' },
      });

      mockEncryptionService.decrypt
        .mockReturnValueOnce('decrypted-access')
        .mockReturnValueOnce('decrypted-public')
        .mockReturnValueOnce('https://api.pay2local.com')
        .mockReturnValueOnce('https://callback.example.com');

      const provider = await factory.createProvider<Pay2LocalProvider>(
        'tenant-1',
        'pay2local',
      );

      expect(provider).toBeInstanceOf(Pay2LocalProvider);
      expect(encryptionService.decrypt).toHaveBeenCalledTimes(4);
    });
  });
});
