import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { TenantService } from '../tenant.service';
import { Tenant, TenantStatus, TenantTier } from '../entities/tenant.entity';
import { TenantConfig } from '../entities/tenant-config.entity';
import { TenantTheme } from '../entities/tenant-theme.entity';
import {
  createMockTenant,
  createMockConfig,
  createMockTheme,
  setupTestModule,
} from './tenant.test-utils';

describe('TenantService - Configuration Operations', () => {
  let service: TenantService;
  let tenantRepository: jest.Mocked<Repository<Tenant>>;
  let configRepository: jest.Mocked<Repository<TenantConfig>>;
  let themeRepository: jest.Mocked<Repository<TenantTheme>>;

  const mockTenant = createMockTenant();
  const mockConfig = createMockConfig();
  const mockTheme = createMockTheme();

  beforeEach(async () => {
    const { service: svc, tenantRepo, configRepo, themeRepo } = await setupTestModule();
    service = svc;
    tenantRepository = tenantRepo;
    configRepository = configRepo;
    themeRepository = themeRepo;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getConfig', () => {
    it('should return tenant config', async () => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);

      const result = await service.getConfig('test-tenant-id');

      expect(result).toEqual(mockConfig);
      expect(configRepository.findOne).toHaveBeenCalledWith({
        where: { tenantId: 'test-tenant-id' },
      });
    });

    it('should throw NotFoundException when config not found', async () => {
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.getConfig('test-tenant-id')).rejects.toThrow(NotFoundException);
      await expect(service.getConfig('test-tenant-id')).rejects.toThrow('Tenant config not found');
    });
  });

  describe('updateConfig', () => {
    it('should update existing config with deep merge', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);
      configRepository.save.mockImplementation(async (config) => config as TenantConfig);

      const updateData = {
        featureFlags: { bonusEngine: true },
        pricing: { minDeposit: 5 },
      };

      const result = await service.updateConfig('test-tenant-id', updateData);

      expect(result.featureFlags.bonusEngine).toBe(true);
      expect(result.featureFlags.kyc).toBe(true); // Preserved from original
    });

    it('should create default config if not exists', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      configRepository.findOne.mockResolvedValue(null);
      configRepository.create.mockReturnValue(mockConfig as TenantConfig);
      configRepository.save.mockImplementation(async (config) => config as TenantConfig);

      await service.updateConfig('test-tenant-id', { featureFlags: { bonusEngine: true } });

      expect(configRepository.create).toHaveBeenCalled();
      expect(configRepository.save).toHaveBeenCalledTimes(2); // Once for create, once for update
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.updateConfig('nonexistent', {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('getBranding', () => {
    it('should return tenant theme/branding', async () => {
      themeRepository.findOne.mockResolvedValue(mockTheme as TenantTheme);

      const result = await service.getBranding('test-tenant-id');

      expect(result).toEqual(mockTheme);
    });

    it('should throw NotFoundException when branding not found', async () => {
      themeRepository.findOne.mockResolvedValue(null);

      await expect(service.getBranding('test-tenant-id')).rejects.toThrow(NotFoundException);
      await expect(service.getBranding('test-tenant-id')).rejects.toThrow('Tenant branding not found');
    });
  });

  describe('updateBranding', () => {
    it('should update branding with deep merge for nested objects', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      themeRepository.findOne.mockResolvedValue(mockTheme as TenantTheme);
      themeRepository.save.mockImplementation(async (theme) => theme as TenantTheme);

      const updateData = {
        brandName: 'New Brand',
        colors: { primary: '#ff0000' },
      };

      const result = await service.updateBranding('test-tenant-id', updateData);

      expect(result.brandName).toBe('New Brand');
      expect(result.colors.primary).toBe('#ff0000');
      expect(result.colors.secondary).toBe('#8b5cf6'); // Preserved
    });

    it('should create default theme if not exists', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      themeRepository.findOne.mockResolvedValue(null);
      themeRepository.create.mockReturnValue(mockTheme as TenantTheme);
      themeRepository.save.mockImplementation(async (theme) => theme as TenantTheme);

      await service.updateBranding('test-tenant-id', { brandName: 'New Brand' });

      expect(themeRepository.create).toHaveBeenCalled();
    });

    it('should handle undefined values correctly', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      themeRepository.findOne.mockResolvedValue({ ...mockTheme, tagline: 'Original' } as TenantTheme);
      themeRepository.save.mockImplementation(async (theme) => theme as TenantTheme);

      await service.updateBranding('test-tenant-id', { tagline: undefined });

      expect(themeRepository.save).toHaveBeenCalled();
    });
  });

  describe('updateBrandingLogo', () => {
    it('should update logo URL', async () => {
      themeRepository.findOne.mockResolvedValue(mockTheme as TenantTheme);
      themeRepository.save.mockImplementation(async (theme) => theme as TenantTheme);

      const result = await service.updateBrandingLogo('test-tenant-id', 'https://example.com/logo.png');

      expect(result.logoUrl).toBe('https://example.com/logo.png');
    });

    it('should throw NotFoundException when branding not found', async () => {
      themeRepository.findOne.mockResolvedValue(null);

      await expect(service.updateBrandingLogo('test-tenant-id', 'logo.png')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getCurrencies', () => {
    it('should return transformed currencies list', async () => {
      configRepository.findOne.mockResolvedValue({
        ...mockConfig,
        currencies: {
          default: 'USD',
          supported: ['USD', 'EUR'],
          displayFormat: {
            symbolPosition: 'before',
            decimalSeparator: '.',
            thousandsSeparator: ',',
          },
          rates: { USD: 1, EUR: 0.85 },
          displayFormats: {
            USD: { symbol: '$', decimalPlaces: 2 },
            EUR: { symbol: '€', decimalPlaces: 2 },
          },
        },
      } as TenantConfig);

      const result = await service.getCurrencies('test-tenant-id');

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual(expect.objectContaining({
        code: 'USD',
        isDefault: true,
        exchangeRate: 1,
      }));
      expect(result[1]).toEqual(expect.objectContaining({
        code: 'EUR',
        isDefault: false,
        exchangeRate: 0.85,
      }));
    });

    it('should throw NotFoundException when config not found', async () => {
      configRepository.findOne.mockResolvedValue(null);

      await expect(service.getCurrencies('test-tenant-id')).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateCurrencies', () => {
    it('should update currencies configuration', async () => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);
      configRepository.save.mockImplementation(async (config) => config as TenantConfig);

      const currencies = [
        { code: 'USD', symbol: '$', isDefault: true, exchangeRate: 1, decimalPlaces: 2 },
        { code: 'EUR', symbol: '€', isDefault: false, exchangeRate: 0.85, decimalPlaces: 2 },
      ];

      await service.updateCurrencies('test-tenant-id', currencies);

      expect(configRepository.save).toHaveBeenCalledWith(expect.objectContaining({
        currencies: expect.objectContaining({
          default: 'USD',
          supported: ['USD', 'EUR'],
        }),
      }));
    });

    it('should use first currency as default if none specified', async () => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);
      configRepository.save.mockImplementation(async (config) => config as TenantConfig);

      const currencies = [
        { code: 'EUR', symbol: '€', exchangeRate: 0.85 },
        { code: 'GBP', symbol: '£', exchangeRate: 0.75 },
      ];

      await service.updateCurrencies('test-tenant-id', currencies);

      expect(configRepository.save).toHaveBeenCalledWith(expect.objectContaining({
        currencies: expect.objectContaining({
          default: 'EUR',
        }),
      }));
    });

    it('should filter out inactive currencies', async () => {
      configRepository.findOne.mockResolvedValue(mockConfig as TenantConfig);
      configRepository.save.mockImplementation(async (config) => config as TenantConfig);

      const currencies = [
        { code: 'USD', symbol: '$', isDefault: true, isActive: true },
        { code: 'EUR', symbol: '€', isActive: false },
      ];

      await service.updateCurrencies('test-tenant-id', currencies);

      expect(configRepository.save).toHaveBeenCalledWith(expect.objectContaining({
        currencies: expect.objectContaining({
          supported: ['USD'],
        }),
      }));
    });
  });
});
