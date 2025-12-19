import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException } from '@nestjs/common';
import { TenantService } from '../tenant.service';
import { Tenant, TenantStatus, TenantTier } from '../entities/tenant.entity';
import { TenantConfig } from '../entities/tenant-config.entity';
import { TenantTheme } from '../entities/tenant-theme.entity';
import { CreateTenantDto } from '../dto/create-tenant.dto';
import {
  createMockTenant,
  createMockConfig,
  createMockTheme,
  createMockQueryBuilder,
  setupTestModule,
} from './tenant.test-utils';

describe('TenantService - Create Operations', () => {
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
        subdomain: createDto.subdomain,
      } as Tenant);

      await expect(service.create(createDto)).rejects.toThrow(ConflictException);
      await expect(service.create(createDto)).rejects.toThrow('Subdomain already exists');
    });

    it('should throw ConflictException when owner email already has a tenant', async () => {
      tenantRepository.findOne.mockResolvedValue({
        ...mockTenant,
        slug: 'different-slug',
        subdomain: 'different',
        ownerEmail: createDto.ownerEmail,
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
});
