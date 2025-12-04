import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException } from '@nestjs/common';
import { CurrencyService } from './currency.service';
import { TenantConfig } from './entities/tenant-config.entity';
import { Tenant, TenantTier } from './entities/tenant.entity';
import { TenantConfigService } from './tenant-config.service';

describe('CurrencyService', () => {
  let service: CurrencyService;
  let configService: jest.Mocked<TenantConfigService>;
  let tenantRepository: jest.Mocked<Repository<Tenant>>;

  const mockConfig: Partial<TenantConfig> = {
    id: 'config-123',
    tenantId: 'tenant-123',
    currencies: {
      default: 'USD',
      supported: ['USD', 'EUR'],
      displayFormat: {
        symbolPosition: 'before',
        decimalSeparator: '.',
        thousandsSeparator: ',',
      },
      rates: {
        USD: 1.0,
        EUR: 0.92,
      },
      displayFormats: {
        USD: {
          symbol: '$',
          symbolPosition: 'before',
          decimalSeparator: '.',
          thousandsSeparator: ',',
          decimalPlaces: 2,
        },
        EUR: {
          symbol: '€',
          symbolPosition: 'before',
          decimalSeparator: '.',
          thousandsSeparator: ',',
          decimalPlaces: 2,
        },
      },
    },
  } as TenantConfig;

  const mockTenant: Partial<Tenant> = {
    id: 'tenant-123',
    tier: TenantTier.PROFESSIONAL,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CurrencyService,
        {
          provide: getRepositoryToken(TenantConfig),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Tenant),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: TenantConfigService,
          useValue: {
            getConfig: jest.fn(),
            updateConfig: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<CurrencyService>(CurrencyService);
    configService = module.get(TenantConfigService);
    tenantRepository = module.get(getRepositoryToken(Tenant));
  });

  describe('getCurrencyConfig', () => {
    it('should return currency configuration', async () => {
      configService.getConfig.mockResolvedValue(mockConfig as TenantConfig);

      const result = await service.getCurrencyConfig('tenant-123');

      expect(result.default).toBe('USD');
      expect(result.supported).toContain('USD');
      expect(result.supported).toContain('EUR');
      expect(result.rates?.USD).toBe(1.0);
    });
  });

  describe('addCurrency', () => {
    beforeEach(() => {
      configService.getConfig.mockResolvedValue(mockConfig as TenantConfig);
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      configService.updateConfig.mockResolvedValue(mockConfig as TenantConfig);
    });

    it('should add currency successfully', async () => {
      const result = await service.addCurrency('tenant-123', 'GBP', 0.79);

      expect(configService.updateConfig).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          currencies: expect.objectContaining({
            supported: expect.arrayContaining(['USD', 'EUR', 'GBP']),
          }),
        }),
      );
    });

    it('should reject adding existing currency', async () => {
      await expect(
        service.addCurrency('tenant-123', 'USD', 1.0),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject invalid currency code', async () => {
      await expect(
        service.addCurrency('tenant-123', 'us', 1.0),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.addCurrency('tenant-123', 'USDDD', 1.0),
      ).rejects.toThrow(BadRequestException);
    });

    it('should enforce tier currency limit', async () => {
      // Mock FREE tier with 1 currency limit
      tenantRepository.findOne.mockResolvedValue({
        ...mockTenant,
        tier: TenantTier.FREE,
      } as Tenant);

      await expect(
        service.addCurrency('tenant-123', 'GBP', 0.79),
      ).rejects.toThrow(BadRequestException);
    });

    it('should use default rate if not specified', async () => {
      await service.addCurrency('tenant-123', 'GBP');

      expect(configService.updateConfig).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          currencies: expect.objectContaining({
            rates: expect.objectContaining({
              GBP: 1.0,
            }),
          }),
        }),
      );
    });
  });

  describe('removeCurrency', () => {
    beforeEach(() => {
      configService.getConfig.mockResolvedValue(mockConfig as TenantConfig);
      configService.updateConfig.mockResolvedValue(mockConfig as TenantConfig);
    });

    it('should remove currency successfully', async () => {
      await service.removeCurrency('tenant-123', 'EUR');

      expect(configService.updateConfig).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          currencies: expect.objectContaining({
            supported: ['USD'],
          }),
        }),
      );
    });

    it('should reject removing default currency', async () => {
      await expect(
        service.removeCurrency('tenant-123', 'USD'),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject removing non-existent currency', async () => {
      await expect(
        service.removeCurrency('tenant-123', 'GBP'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('updateExchangeRate', () => {
    beforeEach(() => {
      configService.getConfig.mockResolvedValue(mockConfig as TenantConfig);
      configService.updateConfig.mockResolvedValue(mockConfig as TenantConfig);
    });

    it('should update exchange rate successfully', async () => {
      await service.updateExchangeRate('tenant-123', 'EUR', 0.95);

      expect(configService.updateConfig).toHaveBeenCalledWith(
        'tenant-123',
        expect.objectContaining({
          currencies: expect.objectContaining({
            rates: expect.objectContaining({
              EUR: 0.95,
            }),
          }),
        }),
      );
    });

    it('should reject invalid rate', async () => {
      await expect(
        service.updateExchangeRate('tenant-123', 'EUR', -1),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.updateExchangeRate('tenant-123', 'EUR', 0),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject unsupported currency', async () => {
      await expect(
        service.updateExchangeRate('tenant-123', 'GBP', 0.79),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('convertCurrency', () => {
    beforeEach(() => {
      configService.getConfig.mockResolvedValue({
        ...mockConfig,
        currencies: {
          ...mockConfig.currencies,
          rates: {
            USD: 1.0,
            EUR: 0.92,
            GBP: 0.79,
          },
        },
      } as TenantConfig);
    });

    it('should convert currency correctly', async () => {
      const result = await service.convertCurrency(
        'tenant-123',
        100,
        'USD',
        'EUR',
      );

      expect(result).toBeCloseTo(92, 1);
    });

    it('should return same amount for same currency', async () => {
      const result = await service.convertCurrency(
        'tenant-123',
        100,
        'USD',
        'USD',
      );

      expect(result).toBe(100);
    });

    it('should convert between non-default currencies', async () => {
      const result = await service.convertCurrency(
        'tenant-123',
        100,
        'EUR',
        'GBP',
      );

      // 100 EUR -> USD (100 / 0.92) -> GBP (result * 0.79)
      const expected = (100 / 0.92) * 0.79;
      expect(result).toBeCloseTo(expected, 1);
    });

    it('should reject unsupported currency', async () => {
      await expect(
        service.convertCurrency('tenant-123', 100, 'JPY', 'USD'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('formatAmount', () => {
    it('should format USD correctly', () => {
      const result = service.formatAmount(1234.56, 'USD');

      expect(result).toBe('$1,234.56');
    });

    it('should format EUR correctly', () => {
      const result = service.formatAmount(1234.56, 'EUR');

      expect(result).toBe('€1,234.56');
    });

    it('should format JPY correctly (no decimal places)', () => {
      const result = service.formatAmount(1234.56, 'JPY');

      expect(result).toBe('¥1,235');
    });

    it('should use custom display format', () => {
      const customFormat = {
        symbol: 'Ł',
        symbolPosition: 'after' as const,
        decimalSeparator: ',',
        thousandsSeparator: ' ',
        decimalPlaces: 2,
      };

      const result = service.formatAmount(1234.56, 'PLN', customFormat);

      expect(result).toBe('1 234,56Ł');
    });
  });

  describe('validateCurrency', () => {
    beforeEach(() => {
      configService.getConfig.mockResolvedValue(mockConfig as TenantConfig);
    });

    it('should return true for supported currency', async () => {
      const result = await service.validateCurrency('tenant-123', 'USD');

      expect(result).toBe(true);
    });

    it('should return false for unsupported currency', async () => {
      const result = await service.validateCurrency('tenant-123', 'JPY');

      expect(result).toBe(false);
    });
  });
});
