import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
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

describe('TenantService - Lifecycle Operations', () => {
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

  describe('activate', () => {
    it('should activate a pending tenant', async () => {
      const pendingTenant = createMockTenant({
        isActive: false,
        status: TenantStatus.PENDING,
      });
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

  describe('reactivate (from suspended)', () => {
    it('should reactivate a suspended tenant', async () => {
      const suspendedTenant = createMockTenant({
        isActive: false,
        status: TenantStatus.SUSPENDED,
        metadata: { suspensionReason: 'Payment overdue' },
      });
      tenantRepository.findOne.mockResolvedValue(suspendedTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.activate('test-tenant-id');

      expect(result.isActive).toBe(true);
      expect(result.status).toBe(TenantStatus.ACTIVE);
    });
  });

  describe('status transitions', () => {
    it('should follow valid status transitions: PENDING -> ACTIVE', async () => {
      const pendingTenant = createMockTenant({
        isActive: false,
        status: TenantStatus.PENDING,
      });
      tenantRepository.findOne.mockResolvedValue(pendingTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.activate('test-tenant-id');

      expect(result.status).toBe(TenantStatus.ACTIVE);
    });

    it('should follow valid status transitions: ACTIVE -> SUSPENDED', async () => {
      const activeTenant = createMockTenant({
        isActive: true,
        status: TenantStatus.ACTIVE,
      });
      tenantRepository.findOne.mockResolvedValue(activeTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      const result = await service.suspend('test-tenant-id');

      expect(result.status).toBe(TenantStatus.SUSPENDED);
    });

    it('should follow valid status transitions: ACTIVE -> CANCELLED', async () => {
      const activeTenant = createMockTenant({
        isActive: true,
        status: TenantStatus.ACTIVE,
      });
      tenantRepository.findOne.mockResolvedValue(activeTenant as Tenant);
      tenantRepository.save.mockImplementation(async (tenant) => tenant as Tenant);

      await service.delete('test-tenant-id');

      expect(tenantRepository.save).toHaveBeenCalledWith(expect.objectContaining({
        status: TenantStatus.CANCELLED,
      }));
    });
  });
});
