import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantService } from '../tenant.service';
import { Tenant, TenantStatus, TenantTier } from '../entities/tenant.entity';
import { TenantConfig } from '../entities/tenant-config.entity';
import { TenantTheme } from '../entities/tenant-theme.entity';

/**
 * Create mock tenant for testing
 */
export function createMockTenant(overrides: Partial<Tenant> = {}): Partial<Tenant> {
  return {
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
    ...overrides,
  };
}

/**
 * Create mock tenant config for testing
 */
export function createMockConfig(overrides: Partial<TenantConfig> = {}): Partial<TenantConfig> {
  return {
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
    ...overrides,
  };
}

/**
 * Create mock tenant theme for testing
 */
export function createMockTheme(overrides: Partial<TenantTheme> = {}): Partial<TenantTheme> {
  return {
    id: 'theme-id',
    tenantId: 'test-tenant-id',
    brandName: 'Test Tenant',
    colors: {
      primary: '#3b82f6',
      primaryHover: '#2563eb',
      secondary: '#8b5cf6',
      accent: '#ec4899',
      background: '#ffffff',
      surface: '#f9fafb',
      text: '#1f2937',
      textSecondary: '#6b7280',
      border: '#e5e7eb',
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
      info: '#3b82f6',
    },
    ...overrides,
  };
}

/**
 * Create mock query builder for repository
 */
export function createMockQueryBuilder(mockData: any[] = []) {
  return {
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue(mockData),
  };
}

/**
 * Setup test module with all dependencies mocked
 */
export async function setupTestModule() {
  const mockTenant = createMockTenant();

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
          createQueryBuilder: jest.fn().mockReturnValue(createMockQueryBuilder([mockTenant])),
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

  return {
    service: module.get<TenantService>(TenantService),
    tenantRepo: module.get(getRepositoryToken(Tenant)) as jest.Mocked<Repository<Tenant>>,
    configRepo: module.get(getRepositoryToken(TenantConfig)) as jest.Mocked<Repository<TenantConfig>>,
    themeRepo: module.get(getRepositoryToken(TenantTheme)) as jest.Mocked<Repository<TenantTheme>>,
  };
}
