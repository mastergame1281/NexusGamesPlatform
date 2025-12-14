import { Injectable, NotFoundException, BadRequestException, ConflictException, Logger, Inject, Optional, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus, TenantTier } from './entities/tenant.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantConfigService } from './tenant-config.service';
import { ThemeService } from './theme.service';
import { CurrencyService } from './currency.service';
import { TenantDefaultsService } from './services/tenant-defaults.service';
import { TenantProvisioningService } from './services/tenant-provisioning.service';

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

@Injectable()
export class TenantService {
  private readonly logger = new Logger(TenantService.name);

  constructor(
    @InjectRepository(Tenant)
    private tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantConfig)
    private configRepository: Repository<TenantConfig>,
    @InjectRepository(TenantTheme)
    private themeRepository: Repository<TenantTheme>,
    private defaultsService: TenantDefaultsService,
    private provisioningService: TenantProvisioningService,
    @Optional() @Inject(forwardRef(() => TenantConfigService))
    private tenantConfigService?: TenantConfigService,
    @Optional() @Inject(forwardRef(() => ThemeService))
    private themeService?: ThemeService,
    @Optional() @Inject(forwardRef(() => CurrencyService))
    private currencyService?: CurrencyService,
  ) {}

  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    return this.provisioningService.createTenant(createTenantDto);
  }

  async findAll(filters?: {
    status?: TenantStatus;
    tier?: TenantTier;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResult<Tenant>> {
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(100, Math.max(1, filters?.limit || 20)); // Max 100 per page

    const query = this.tenantRepository.createQueryBuilder('tenant');

    // Filter out soft-deleted tenants
    query.andWhere('tenant.deletedAt IS NULL');

    if (filters?.status) {
      query.andWhere('tenant.status = :status', { status: filters.status });
    }

    if (filters?.tier) {
      query.andWhere('tenant.tier = :tier', { tier: filters.tier });
    }

    if (filters?.search) {
      query.andWhere(
        '(tenant.name ILIKE :search OR tenant.slug ILIKE :search OR tenant.ownerEmail ILIKE :search)',
        { search: `%${filters.search}%` }
      );
    }

    query.orderBy('tenant.createdAt', 'DESC');

    // Apply pagination
    const [data, total] = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({
      where: { id },
      relations: ['domains', 'theme', 'config', 'assets'],
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    return tenant;
  }

  async findBySlug(slug: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({
      where: { slug },
      relations: ['theme', 'config'],
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    return tenant;
  }

  async findBySubdomain(subdomain: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({
      where: { subdomain },
      relations: ['theme', 'config'],
    });

    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    return tenant;
  }

  async update(id: string, updateTenantDto: UpdateTenantDto): Promise<Tenant> {
    const tenant = await this.findOne(id);

    // Check for conflicts if updating slug or subdomain
    if (updateTenantDto.slug && updateTenantDto.slug !== tenant.slug) {
      const existing = await this.tenantRepository.findOne({ where: { slug: updateTenantDto.slug } });
      if (existing) {
        throw new ConflictException('Slug already exists');
      }
    }

    if (updateTenantDto.subdomain && updateTenantDto.subdomain !== tenant.subdomain) {
      const existing = await this.tenantRepository.findOne({ where: { subdomain: updateTenantDto.subdomain } });
      if (existing) {
        throw new ConflictException('Subdomain already exists');
      }
    }

    Object.assign(tenant, updateTenantDto);

    return this.tenantRepository.save(tenant);
  }

  async activate(id: string): Promise<Tenant> {
    const tenant = await this.findOne(id);

    if (tenant.isActive) {
      throw new BadRequestException('Tenant is already active');
    }

    tenant.isActive = true;
    tenant.status = TenantStatus.ACTIVE;
    tenant.activatedAt = new Date();

    const savedTenant = await this.tenantRepository.save(tenant);

    await this.provisioningService.emitTenantEvent('tenant.activated', {
      tenantId: savedTenant.id,
      activatedAt: savedTenant.activatedAt?.toISOString(),
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Tenant activated: ${savedTenant.id}`);
    return savedTenant;
  }

  async suspend(id: string, reason?: string): Promise<Tenant> {
    const tenant = await this.findOne(id);

    tenant.status = TenantStatus.SUSPENDED;
    tenant.isActive = false;
    if (reason) {
      tenant.metadata = { ...tenant.metadata, suspensionReason: reason };
    }

    const savedTenant = await this.tenantRepository.save(tenant);

    await this.provisioningService.emitTenantEvent('tenant.suspended', {
      tenantId: savedTenant.id,
      reason: reason || 'No reason provided',
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Tenant suspended: ${savedTenant.id} - Reason: ${reason || 'None'}`);
    return savedTenant;
  }

  async delete(id: string): Promise<void> {
    const tenant = await this.findOne(id);

    tenant.deletedAt = new Date();
    tenant.isActive = false;
    tenant.status = TenantStatus.CANCELLED;

    await this.tenantRepository.save(tenant);

    await this.provisioningService.emitTenantEvent('tenant.deleted', {
      tenantId: tenant.id,
      deletedAt: tenant.deletedAt.toISOString(),
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Tenant deleted: ${tenant.id}`);
  }

  // ==================== CONFIG OPERATIONS (delegates to TenantConfigService) ====================

  async getConfig(tenantId: string): Promise<TenantConfig> {
    if (this.tenantConfigService) {
      return this.tenantConfigService.getConfig(tenantId);
    }
    // Fallback for backward compatibility
    const config = await this.configRepository.findOne({ where: { tenantId } });
    if (!config) {
      throw new NotFoundException('Tenant config not found');
    }
    return config;
  }

  async updateConfig(tenantId: string, updateData: Partial<TenantConfig>): Promise<TenantConfig> {
    if (this.tenantConfigService) {
      return this.tenantConfigService.updateConfig(tenantId, updateData as any);
    }
    // Fallback: direct update
    await this.findOne(tenantId);
    let config = await this.configRepository.findOne({ where: { tenantId } });
    if (!config) {
      config = await this.provisioningService.createDefaultConfig(tenantId);
    }
    Object.assign(config, updateData);
    return this.configRepository.save(config);
  }

  // ==================== BRANDING/THEME OPERATIONS (delegates to ThemeService) ====================

  async getBranding(tenantId: string): Promise<TenantTheme> {
    if (this.themeService) {
      return this.themeService.findByTenantId(tenantId);
    }
    // Fallback for backward compatibility
    const theme = await this.themeRepository.findOne({ where: { tenantId } });
    if (!theme) {
      throw new NotFoundException('Tenant branding not found');
    }
    return theme;
  }

  async updateBranding(tenantId: string, updateData: Partial<TenantTheme>): Promise<TenantTheme> {
    if (this.themeService) {
      return this.themeService.update(tenantId, updateData as any);
    }
    // Fallback: direct update
    const tenant = await this.findOne(tenantId);
    let theme = await this.themeRepository.findOne({ where: { tenantId } });
    if (!theme) {
      theme = await this.provisioningService.createDefaultTheme(tenantId, tenant.name);
    }
    Object.assign(theme, updateData);
    return this.themeRepository.save(theme);
  }

  async updateBrandingLogo(tenantId: string, logoUrl: string): Promise<{ logoUrl: string }> {
    await this.updateBranding(tenantId, { logoUrl });
    return { logoUrl };
  }

  // ==================== CURRENCIES OPERATIONS (delegates to CurrencyService) ====================

  async getCurrencies(tenantId: string): Promise<any[]> {
    if (this.currencyService) {
      const config = await this.currencyService.getCurrencyConfig(tenantId);
      return config.supported.map((code) => ({
        code,
        symbol: config.displayFormats[code]?.symbol || code,
        name: this.defaultsService.getCurrencyName(code),
        exchangeRate: config.rates[code] || 1.0,
        decimalPlaces: config.displayFormats[code]?.decimalPlaces || 2,
        isDefault: code === config.default,
        isActive: true,
      }));
    }
    // Fallback for backward compatibility
    const config = await this.getConfig(tenantId);
    return config.currencies.supported.map((code) => ({
      code,
      symbol: (config.currencies as any).displayFormats?.[code]?.symbol || code,
      name: this.defaultsService.getCurrencyName(code),
      exchangeRate: (config.currencies as any).rates?.[code] || 1.0,
      decimalPlaces: (config.currencies as any).displayFormats?.[code]?.decimalPlaces || 2,
      isDefault: code === config.currencies.default,
      isActive: true,
    }));
  }

  async updateCurrencies(tenantId: string, currencies: any[]): Promise<any[]> {
    // Use config service for updates
    const config = await this.getConfig(tenantId);
    const supported = currencies.filter(c => c.isActive !== false).map(c => c.code);
    const defaultCurrency = currencies.find(c => c.isDefault)?.code || supported[0];
    const rates: Record<string, number> = {};
    const displayFormats: Record<string, any> = {};

    currencies.forEach(c => {
      if (c.exchangeRate) rates[c.code] = c.exchangeRate;
      displayFormats[c.code] = {
        symbol: c.symbol || c.code,
        symbolPosition: 'before',
        decimalSeparator: '.',
        thousandsSeparator: ',',
        decimalPlaces: c.decimalPlaces || 2,
      };
    });

    await this.updateConfig(tenantId, {
      currencies: { ...config.currencies, default: defaultCurrency, supported, rates, displayFormats } as any,
    });

    return this.getCurrencies(tenantId);
  }

  // ==================== TIER & USAGE OPERATIONS ====================

  async upgradeTier(tenantId: string, tier: string): Promise<Tenant> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Validate tier
    const validTiers = Object.values(TenantTier);
    if (!validTiers.includes(tier as TenantTier)) {
      throw new BadRequestException(`Invalid tier. Valid tiers: ${validTiers.join(', ')}`);
    }

    tenant.tier = tier as TenantTier;
    tenant.updatedAt = new Date();

    const savedTenant = await this.tenantRepository.save(tenant);

    await this.provisioningService.emitTenantEvent('tenant.tier.upgraded', {
      tenantId: savedTenant.id,
      oldTier: tenant.tier,
      newTier: tier,
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Tenant tier upgraded: ${savedTenant.id} to ${tier}`);
    return savedTenant;
  }

  async getUsageStats(tenantId: string, period?: string): Promise<any> {
    // Verify tenant exists
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Return usage statistics - can be expanded later with actual metrics
    return {
      tenantId,
      period: period || 'current_month',
      apiCalls: 0,
      activeUsers: 0,
      storageUsed: 0,
      lastUpdated: new Date(),
      limits: {
        maxPlayers: tenant.resourceLimits?.maxPlayers || 1000,
        maxStorageMB: tenant.resourceLimits?.maxStorageMB || 1000,
        maxApiCallsPerDay: tenant.resourceLimits?.maxApiCallsPerDay || 10000,
      },
    };
  }

  async getInvoices(tenantId: string): Promise<any> {
    // Verify tenant exists
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException('Tenant not found');
    }

    // Return invoices - placeholder for billing integration
    return {
      tenantId,
      invoices: [],
      message: 'Billing integration pending',
      totalInvoices: 0,
    };
  }
}
