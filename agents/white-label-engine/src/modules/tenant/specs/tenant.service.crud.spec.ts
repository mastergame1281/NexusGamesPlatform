import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { TenantService } from '../tenant.service';
import { Tenant, TenantStatus, TenantTier } from '../entities/tenant.entity';
import { TenantConfig } from '../entities/tenant-config.entity';
import { TenantTheme } from '../entities/tenant-theme.entity';
import { UpdateTenantDto } from '../dto/update-tenant.dto';
import {
  createMockTenant,
  createMockConfig,
  createMockTheme,
  createMockQueryBuilder,
  setupTestModule,
} from './tenant.test-utils';

describe('TenantService - CRUD Operations', () => {
  let service: TenantService;
  let tenantRepository: jest.Mocked<Repository<Tenant>>;
  let configRepository: jest.Mocked<Repository<TenantConfig>>;
  let themeRepository: jest.Mocked<Repository<TenantTheme>>;

  const mockTenant = createMockTenant();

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

  describe('findAll', () => {
    it('should return all tenants without filters', async () => {
      const result = await service.findAll();

      expect(result).toEqual([mockTenant]);
      expect(tenantRepository.createQueryBuilder).toHaveBeenCalledWith('tenant');
    });

    it('should filter by status', async () => {
      const queryBuilder = createMockQueryBuilder([mockTenant]);
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ status: TenantStatus.ACTIVE });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('tenant.status = :status', { status: TenantStatus.ACTIVE });
    });

    it('should filter by tier', async () => {
      const queryBuilder = createMockQueryBuilder([mockTenant]);
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ tier: TenantTier.ENTERPRISE });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith('tenant.tier = :tier', { tier: TenantTier.ENTERPRISE });
    });

    it('should filter by search term', async () => {
      const queryBuilder = createMockQueryBuilder([mockTenant]);
      tenantRepository.createQueryBuilder.mockReturnValue(queryBuilder as any);

      await service.findAll({ search: 'test' });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(tenant.name ILIKE :search OR tenant.slug ILIKE :search OR tenant.ownerEmail ILIKE :search)',
        { search: '%test%' }
      );
    });

    it('should apply multiple filters', async () => {
      const queryBuilder = createMockQueryBuilder([mockTenant]);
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
        .mockResolvedValueOnce(mockTenant as Tenant)
        .mockResolvedValueOnce({ id: 'other-tenant', slug: 'new-slug' } as Tenant);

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

      await expect(service.update('test-tenant-id', { slug: 'test-tenant' })).resolves.toBeDefined();
    });

    it('should throw NotFoundException when tenant does not exist', async () => {
      tenantRepository.findOne.mockResolvedValue(null);

      await expect(service.update('nonexistent', updateDto)).rejects.toThrow(NotFoundException);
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
});
