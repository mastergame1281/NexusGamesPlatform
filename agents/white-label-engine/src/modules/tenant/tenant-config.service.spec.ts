import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TenantConfigService, TIER_QUOTAS } from './tenant-config.service';
import { TenantConfig } from './entities/tenant-config.entity';
import { Tenant, TenantTier } from './entities/tenant.entity';
import { KafkaProducerService } from '../../shared/kafka/kafka-producer.service';

describe('TenantConfigService', () => {
  let service: TenantConfigService;
  let configRepository: jest.Mocked<Repository<TenantConfig>>;
  let tenantRepository: jest.Mocked<Repository<Tenant>>;
  let kafkaProducer: jest.Mocked<KafkaProducerService>;

  const mockTenant: Partial<Tenant> = {
    id: 'tenant-123',
    name: 'Test Tenant',
    tier: TenantTier.STARTER,
  };

  const mockConfig: Partial<TenantConfig> = {
    id: 'config-123',
    tenantId: 'tenant-123',
    featureFlags: {
      kyc: true,
      multiCurrency: true,
      bonusEngine: true,
      sportsbook: true,
      casino: true,
      lottery: false,
      poker: false,
      liveDealer: false,
      virtualSports: false,
      affiliates: false,
      loyalty: false,
      tournaments: false,
      socialFeatures: false,
      mobileApp: false,
      apiAccess: false,
    },
    currencies: {
      default: 'USD',
      supported: ['USD'],
      displayFormat: {
        symbolPosition: 'before',
        decimalSeparator: '.',
        thousandsSeparator: ',',
      },
    },
  } as TenantConfig;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantConfigService,
        {
          provide: getRepositoryToken(TenantConfig),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Tenant),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: KafkaProducerService,
          useValue: {
            send: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TenantConfigService>(TenantConfigService);
    configRepository = module.get(getRepositoryToken(TenantConfig));
    tenantRepository = module.get(getRepositoryToken(Tenant));
    kafkaProducer = module.get(KafkaProducerService);
  });

  describe('getConfig', () => {
    it('should return tenant config', async () => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);

      const result = await service.getConfig('tenant-123');

      expect(result).toEqual(mockConfig);
      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { tenantId: 'tenant-123' },
        relations: ['tenant'],
      });
    });

    it('should throw NotFoundException if config not found', async () => {
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.getConfig('tenant-123')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('updateConfig', () => {
    beforeEach(() => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      configRepository.save.mockResolvedValue(mockConfig as TenantConfig);
      kafkaProducer.send.mockResolvedValue(undefined);
    });

    it('should update config successfully', async () => {
      const updateDto = {
        featureFlags: { casino: true },
      };

      const result = await service.updateConfig('tenant-123', updateDto);

      expect(configRepository.save).toHaveBeenCalled();
      expect(kafkaProducer.send).toHaveBeenCalledWith(
        expect.objectContaining({
          topic: 'tenant.config.updated',
        }),
      );
    });

    it('should reject feature not allowed in tier', async () => {
      const updateDto = {
        featureFlags: {
          apiAccess: true, // Not available in STARTER tier
        },
      };

      await expect(
        service.updateConfig('tenant-123', updateDto),
      ).rejects.toThrow(BadRequestException);
    });

    it('should allow all features for ENTERPRISE tier', async () => {
      tenantRepository.findOne.mockResolvedValue({
        ...mockTenant,
        tier: TenantTier.ENTERPRISE,
      } as Tenant);

      const updateDto = {
        featureFlags: {
          apiAccess: true,
          poker: true,
          lottery: true,
        },
      };

      const result = await service.updateConfig('tenant-123', updateDto);

      expect(configRepository.save).toHaveBeenCalled();
    });

    it('should reject exceeding currency limit', async () => {
      const updateDto = {
        currencies: {
          supported: ['USD', 'EUR', 'GBP', 'JPY'], // STARTER allows max 3
        },
      };

      await expect(
        service.updateConfig('tenant-123', updateDto),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('validateFeatureFlags', () => {
    beforeEach(() => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
    });

    it('should validate allowed features', async () => {
      const featureFlags = {
        casino: true,
        sportsbook: true,
      };

      await expect(
        service.validateFeatureFlags('tenant-123', featureFlags),
      ).resolves.not.toThrow();
    });

    it('should reject disallowed features', async () => {
      const featureFlags = {
        lottery: true, // Not in STARTER tier
      };

      await expect(
        service.validateFeatureFlags('tenant-123', featureFlags),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getTierDefaults', () => {
    it('should return correct defaults for FREE tier', () => {
      const defaults = service.getTierDefaults(TenantTier.FREE);

      expect(defaults.featureFlags?.kyc).toBe(true);
      expect(defaults.featureFlags?.casino).toBe(true);
      expect(defaults.featureFlags?.bonusEngine).toBe(false);
    });

    it('should return correct defaults for ENTERPRISE tier', () => {
      const defaults = service.getTierDefaults(TenantTier.ENTERPRISE);

      expect(defaults.featureFlags?.apiAccess).toBe(true);
      expect(defaults.featureFlags?.poker).toBe(true);
    });
  });

  describe('TIER_QUOTAS', () => {
    it('should have correct quotas for each tier', () => {
      expect(TIER_QUOTAS[TenantTier.FREE].maxPlayers).toBe(100);
      expect(TIER_QUOTAS[TenantTier.STARTER].maxPlayers).toBe(1000);
      expect(TIER_QUOTAS[TenantTier.PROFESSIONAL].maxPlayers).toBe(10000);
      expect(TIER_QUOTAS[TenantTier.ENTERPRISE].maxPlayers).toBe(-1);
    });

    it('should have correct currency limits', () => {
      expect(TIER_QUOTAS[TenantTier.FREE].maxCurrencies).toBe(1);
      expect(TIER_QUOTAS[TenantTier.STARTER].maxCurrencies).toBe(3);
      expect(TIER_QUOTAS[TenantTier.PROFESSIONAL].maxCurrencies).toBe(10);
      expect(TIER_QUOTAS[TenantTier.ENTERPRISE].maxCurrencies).toBe(-1);
    });
  });
});
