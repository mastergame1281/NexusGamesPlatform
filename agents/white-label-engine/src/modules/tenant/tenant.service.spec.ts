import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { TenantService } from './tenant.service';
import { Tenant, TenantStatus, TenantTier } from './entities/tenant.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';

describe('TenantService', () => {
  let service: TenantService;
  let tenantRepository: jest.Mocked<Repository<Tenant>>;
  let configRepository: jest.Mocked<Repository<TenantConfig>>;
  let themeRepository: jest.Mocked<Repository<TenantTheme>>;

  const mockTenant: Partial<Tenant> = {
    id: 'test-tenant-id',
    name: 'Test Tenant',
    slug: 'test-tenant',
    subdomain: 'test',
    ownerEmail: 'owner@test.com',
    ownerName: 'Test Owner',
    status: TenantStatus.ACTIVE,
    tier: TenantTier.STARTER,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    resourceLimits: {
      maxPlayers: 1000,
      maxApiCallsPerDay: 10000,
      maxStorageMB: 1000,
      maxCustomDomains: 1,
      maxAdminUsers: 3,
      features: ['casino', 'sportsbook', 'kyc', 'bonusEngine'],
    },
    metadata: {},
  };

  const mockConfig: Partial<TenantConfig> = {
    id: 'config-id',
    tenantId: 'test-tenant-id',
    featureFlags: {
      kyc: true,
      multiCurrency: false,
      bonusEngine: false,
      sportsbook: false,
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
  };

  const mockTheme: Partial<TenantTheme> = {
    id: 'theme-id',
    tenantId: 'test-tenant-id',
    brandName: 'Test Tenant',
    colors: {
      primary: '#3b82f6',
      secondary: '#8b5cf6',
    },
  };

  const createMockQueryBuilder = () => ({
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([mockTenant]),
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TenantService,
        {
          provide: getRepositoryToken(Tenant),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            createQueryBuilder: jest.fn().mockReturnValue(createMockQueryBuilder()),
          },
        },
        {
          provide: getRepositoryToken(TenantConfig),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(TenantTheme),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<TenantService>(TenantService);
    tenantRepository = module.get(getRepositoryToken(Tenant));
    configRepository = module.get(getRepositoryToken(TenantConfig));
    themeRepository = module.get(getRepositoryToken(TenantTheme));
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    const createDto: CreateTenantDto = {
      name: 'New Tenant',
      slug: 'new-tenant',
      subdomain: 'new',
      ownerEmail: 'new@test.com',
      ownerName: 'New Owner',
      tier: TenantTier.STARTER,
    };

    it('should create a new tenant successfully', async () => {
      tenantRepository.findOne.mockResolvedValue(null);
      tenantRepository.create.mockReturnValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue(mockTenant as Tenant);
      configRepository.create.mockReturnValue(mockConfig as TenantConfig);
      configRepository.save.mockResolvedValue(mockConfig as TenantConfig);
      themeRepository.create.mockReturnValue(mockTheme as TenantTheme);
      themeRepository.save.mockResolvedValue(mockTheme as TenantTheme);

      const result = await service.create(createDto);

      expect(result).toEqual(mockTenant);
      expect(tenantRepository.findOne).toHaveBeenCalled();
      expect(tenantRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        ...createDto,
        status: TenantStatus.PENDING,
        isActive: false,
      }));
      expect(tenantRepository.save).toHaveBeenCalled();
      expect(configRepository.save).toHaveBeenCalled();
      expect(themeRepository.save).toHaveBeenCalled();
    });

    it('should throw ConflictException when slug already exists', async () => {
      tenantRepository.findOne.mockResolvedValue({ ...mockTenant, slug: createDto.slug } as Tenant);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createDto)).rejects.toThrow('Slug already exists');
    });

    it('should throw ConflictException when subdomain already exists', async () => {
      tenantRepository.findOne.mockResolvedValue({
        ...mockTenant,
        slug: 'different-slug',
        subdomain: createDto.subdomain
      } as Tenant);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createDto)).rejects.toThrow('Subdomain already exists');
    });

    it('should throw ConflictException when owner email already has a tenant', async () => {
      tenantRepository.findOne.mockResolvedValue({
        ...mockTenant,
        slug: 'different-slug',
        subdomain: 'different',
        ownerEmail: createDto.ownerEmail
      } as Tenant);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createDto)).rejects.toThrow('Owner email already has a tenant');
    });

    it('should use default resource limits for FREE tier', async () => {
      const freeDto: CreateTenantDto = { ...createDto, tier: TenantTier.FREE };
      tenantRepository.findOne.mockResolvedValue(null);
      tenantRepository.create.mockReturnValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue(mockTenant as Tenant);
      configRepository.create.mockReturnValue(mockConfig as TenantConfig);
      configRepository.save.mockResolvedValue(mockConfig as TenantConfig);
      themeRepository.create.mockReturnValue(mockTheme as TenantTheme);
      themeRepository.save.mockResolvedValue(mockTheme as TenantTheme);

      await service.create(freeDto);

      expect(tenantRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        resourceLimits: expect.objectContaining({
          maxPlayers: 100,
          maxApiCallsPerDay: 1000,
        }),
      }));
    });

    it('should use default resource limits for ENTERPRISE tier', async () => {
      const enterpriseDto: CreateTenantDto = { ...createDto, tier: TenantTier.ENTERPRISE };
      tenantRepository.findOne.mockResolvedValue(null);
      tenantRepository.create.mockReturnValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue(mockTenant as Tenant);
      configRepository.create.mockReturnValue(mockConfig as TenantConfig);
      configRepository.save.mockResolvedValue(mockConfig as TenantConfig);
      themeRepository.create.mockReturnValue(mockTheme as TenantTheme);
      themeRepository.save.mockResolvedValue(mockTheme as TenantTheme);

      await service.create(enterpriseDto);

      expect(tenantRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        resourceLimits: expect.objectContaining({
          maxPlayers: -1, // unlimited
          maxApiCallsPerDay: -1,
        }),
      }));
    });

    it('should use custom resource limits when provided', async () => {
      const customLimits = {
        maxPlayers: 500,
        maxApiCallsPerDay: 5000,
        maxStorageMB: 500,
        maxCustomDomains: 2,
        maxAdminUsers: 5,
        features: ['casino'],
      };
      const dtoWithLimits: CreateTenantDto = { ...createDto, resourceLimits: customLimits };
      tenantRepository.findOne.mockResolvedValue(null);
      tenantRepository.create.mockReturnValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue(mockTenant as Tenant);
      configRepository.create.mockReturnValue(mockConfig as TenantConfig);
      configRepository.save.mockResolvedValue(mockConfig as TenantConfig);
      themeRepository.create.mockReturnValue(mockTheme as TenantTheme);
      themeRepository.save.mockResolvedValue(mockTheme as TenantTheme);

      await service.create(dtoWithLimits);

      expect(tenantRepository.create).toHaveBeenCalledWith(expect.objectContaining({
        resourceLimits: customLimits,
      }));
    });
  });

  describe('findAll', () => {
    it('should return all tenants without filters', async () => {
      const result = await service.findAll();

      expect(result).toEqual([mockTenant]);
      expect(tenantRepository.createQueryBuilder).toHaveBeenCalledWith('tenant');
    });

    it('should filter by status', async () => {
      const queryBuilder = createMockQueryBuilder();
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ status: TenantStatus.ACTIVE });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('tenant.status = :status', { status: TenantStatus.ACTIVE });
    });

    it('should filter by tier', async () => {
      const queryBuilder = createMockQueryBuilder();
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ tier: TenantTier.ENTERPRISE });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('tenant.tier = :tier', { tier: TenantTier.ENTERPRISE });
    });

    it('should filter by search term', async () => {
      const queryBuilder = createMockQueryBuilder();
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ search: 'test' });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(tenant.name ILIKE :search OR tenant.slug ILIKE :search OR tenant.ownerEmail ILIKE :search)',
        { search: '%test%' }
      );
    });

    it('should apply multiple filters', async () => {
      const queryBuilder = createMockQueryBuilder();
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ status: TenantStatus.ACTIVE, tier: TenantTier.STARTER, search: 'test' });

      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(3);
    });
  });

  describe('findOne', () => {
    it('should return tenant with relations', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);

      const result = await service.findOne('test-tenant-id');

      expect(result).toEqual(mockTenant);
      expect(tenantRepository.findOne).toHaveBeenCalledWith({
        where: { id: 'test-tenant-id' },
        relations: ['domains', 'theme', 'config', 'assets'],
      });
    });

    it('should throw NotFoundException when tenant not found', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.findOne('nonexistent-id')).rejects.toThrow(NotFoundException);
      await expect(service.findOne('nonexistent-id')).rejects.toThrow('Tenant not found');
    });
  });

  describe('findBySlug', () => {
    it('should return tenant by slug with relations', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);

      const result = await service.findBySlug('test-tenant');

      expect(result).toEqual(mockTenant);
      expect(tenantRepository.findOne).toHaveBeenCalledWith({
        where: { slug: 'test-tenant' },
        relations: ['theme', 'config'],
      });
    });

    it('should throw NotFoundException when slug not found', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.findBySlug('nonexistent-slug')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findBySubdomain', () => {
    it('should return tenant by subdomain with relations', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);

      const result = await service.findBySubdomain('test');

      expect(result).toEqual(mockTenant);
      expect(tenantRepository.findOne).toHaveBeenCalledWith({
        where: { subdomain: 'test' },
        relations: ['theme', 'config'],
      });
    });

    it('should throw NotFoundException when subdomain not found', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.findBySubdomain('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    const updateDto: UpdateTenantDto = {
      name: 'Updated Tenant',
    };

    it('should update tenant successfully', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue({ ...mockTenant, ...updateDto } as Tenant);

      const result = await service.update('test-tenant-id', updateDto);

      expect(result.name).toBe('Updated Tenant');
      expect(tenantRepository.save).toHaveBeenCalled();
    });

    it('should throw ConflictException when updating to existing slug', async () => {
      tenantRepository.findOne
        .mockResolvedValueOnce(mockTenant as Tenant) // findOne call
        .mockResolvedValueOnce({ id: 'other-tenant', slug: 'new-slug' } as Tenant); // slug check

      await expect(service.update('test-tenant-id', { slug: 'new-slug' })).rejects.toThrow(ConflictException);
      await expect(service.update('test-tenant-id', { slug: 'new-slug' })).rejects.toThrow('Slug already exists');
    });

    it('should throw ConflictException when updating to existing subdomain', async () => {
      tenantRepository.findOne
        .mockResolvedValueOnce(mockTenant as Tenant)
        .mockResolvedValueOnce(null) // slug check passes
        .mockResolvedValueOnce({ id: 'other-tenant', subdomain: 'new-sub' } as Tenant);

      await expect(service.update('test-tenant-id', { subdomain: 'new-sub' })).rejects.toThrow(ConflictException);
    });

    it('should allow updating to same slug/subdomain', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      tenantRepository.save.mockResolvedValue(mockTenant as Tenant);

      // Update with same slug should not throw
      await expect(service.update('test-tenant-id', { slug: 'test-tenant' })).resolves.toBeDefined();
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.update('nonexistent', updateDto)).rejects.toThrow(NotFoundException);
    });
  });

  describe('activate', () => {
    it('should activate a pending tenant', async () => {
      const pendingTenant = { ...mockTenant, isActive: false, status: TenantStatus.PENDING };
      tenantRepository.findOne.mockResolvedValue(pendingTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.activate('test-tenant-id');

      expect(result.isActive).toBe(true);
      expect(result.status).toBe(TenantStatus.ACTIVE);
      expect(result.activatedAt).toBeDefined();
    });

    it('should throw BadRequestException when tenant is already active', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);

      await expect(service.activate('test-tenant-id')).rejects.toThrow(BadRequestException);
      await expect(service.activate('test-tenant-id')).rejects.toThrow('Tenant is already active');
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.activate('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('suspend', () => {
    it('should suspend an active tenant', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.suspend('test-tenant-id');

      expect(result.status).toBe(TenantStatus.SUSPENDED);
      expect(result.isActive).toBe(false);
    });

    it('should suspend with reason and store in metadata', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.suspend('test-tenant-id', 'Payment overdue');

      expect(result.metadata.suspensionReason).toBe('Payment overdue');
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.suspend('nonexistent')).rejects.toThrow(NotFoundException);
    });
  });

  describe('delete', () => {
    it('should soft delete a tenant', async () => {
      tenantRepository.findOne.mockResolvedValue(mockTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      await service.delete('test-tenant-id');

      expect(tenantRepository.save).toHaveBeenCalledWith(expect.objectContaining({
        deletedAt: expect.any(Date),
        isActive: false,
        status: TenantStatus.CANCELLED,
      }));
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.delete('nonexistent')).rejects.toThrow(NotFoundException);
    });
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

      // undefined should not overwrite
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
