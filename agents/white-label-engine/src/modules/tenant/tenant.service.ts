import { Injectable, ConflictException, NotFoundException, BadRequestException, Logger, Inject, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { Tenant, TenantStatus, TenantTier } from './entities/tenant.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { ClientKafka } from '@nestjs/microservices';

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
    private dataSource: DataSource,
    @Optional() @Inject('KAFKA_SERVICE')
    private kafkaClient?: ClientKafka,
  ) {}

  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    // Use transaction to ensure atomicity of tenant creation
    return this.dataSource.transaction(async (transactionalEntityManager: EntityManager) => {
      // Check for existing tenant with same slug or subdomain
      const existing = await transactionalEntityManager.findOne(Tenant, {
        where: [
          { slug: createTenantDto.slug },
          { subdomain: createTenantDto.subdomain },
          { ownerEmail: createTenantDto.ownerEmail },
        ],
      });

      if (existing) {
        if (existing.slug === createTenantDto.slug) {
          throw new ConflictException('Slug already exists');
        }
        if (existing.subdomain === createTenantDto.subdomain) {
          throw new ConflictException('Subdomain already exists');
        }
        if (existing.ownerEmail === createTenantDto.ownerEmail) {
          throw new ConflictException('Owner email already has a tenant');
        }
      }

      // Create tenant with default resource limits
      const tenant = transactionalEntityManager.create(Tenant, {
        ...createTenantDto,
        resourceLimits: createTenantDto.resourceLimits || this.getDefaultResourceLimits(createTenantDto.tier || TenantTier.FREE),
        status: TenantStatus.PENDING,
        isActive: false,
      });

      const savedTenant = await transactionalEntityManager.save(tenant);

      // Create default config within transaction
      await this.createDefaultConfigTx(savedTenant.id, transactionalEntityManager);

      // Create default theme within transaction
      await this.createDefaultThemeTx(savedTenant.id, createTenantDto.name, transactionalEntityManager);

      // Emit Kafka event for tenant created
      await this.emitTenantEvent('tenant.created', {
        tenantId: savedTenant.id,
        name: savedTenant.name,
        slug: savedTenant.slug,
        tier: savedTenant.tier,
        timestamp: new Date().toISOString(),
      });

      this.logger.log(`Tenant created: ${savedTenant.id} (${savedTenant.name})`);
      return savedTenant;
    });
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

    // Emit Kafka event for tenant activation
    await this.emitTenantEvent('tenant.activated', {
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

    // Emit Kafka event for tenant suspension
    await this.emitTenantEvent('tenant.suspended', {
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

    // Emit Kafka event for tenant deletion
    await this.emitTenantEvent('tenant.deleted', {
      tenantId: tenant.id,
      deletedAt: tenant.deletedAt.toISOString(),
      timestamp: new Date().toISOString(),
    });

    this.logger.log(`Tenant deleted: ${tenant.id}`);
  }

  // ==================== CONFIG OPERATIONS ====================

  async getConfig(tenantId: string): Promise<TenantConfig> {
    const config = await this.configRepository.findOne({
      where: { tenantId },
    });

    if (!config) {
      throw new NotFoundException('Tenant config not found');
    }

    return config;
  }

  async updateConfig(tenantId: string, updateData: Partial<TenantConfig>): Promise<TenantConfig> {
    // Verify tenant exists
    await this.findOne(tenantId);

    let config = await this.configRepository.findOne({
      where: { tenantId },
    });

    if (!config) {
      // Create default config if doesn't exist
      config = await this.createDefaultConfig(tenantId);
    }

    // Merge updates (deep merge for nested objects)
    if (updateData.featureFlags) {
      config.featureFlags = { ...config.featureFlags, ...updateData.featureFlags };
    }
    if (updateData.pricing) {
      config.pricing = { ...config.pricing, ...updateData.pricing };
    }
    if (updateData.limits) {
      config.limits = { ...config.limits, ...updateData.limits };
    }
    if (updateData.jurisdictions) {
      config.jurisdictions = { ...config.jurisdictions, ...updateData.jurisdictions };
    }
    if (updateData.languages) {
      config.languages = { ...config.languages, ...updateData.languages };
    }
    if (updateData.currencies) {
      config.currencies = { ...config.currencies, ...updateData.currencies };
    }
    if (updateData.paymentMethods) {
      config.paymentMethods = { ...config.paymentMethods, ...updateData.paymentMethods };
    }
    if (updateData.communication) {
      config.communication = { ...config.communication, ...updateData.communication };
    }
    if (updateData.compliance) {
      config.compliance = { ...config.compliance, ...updateData.compliance };
    }
    if (updateData.integrations) {
      config.integrations = { ...config.integrations, ...updateData.integrations };
    }
    if (updateData.products) {
      config.products = updateData.products;
    }
    if (updateData.metadata) {
      config.metadata = { ...config.metadata, ...updateData.metadata };
    }

    return this.configRepository.save(config);
  }

  // ==================== BRANDING/THEME OPERATIONS ====================

  async getBranding(tenantId: string): Promise<TenantTheme> {
    const theme = await this.themeRepository.findOne({
      where: { tenantId },
    });

    if (!theme) {
      throw new NotFoundException('Tenant branding not found');
    }

    return theme;
  }

  async updateBranding(tenantId: string, updateData: Partial<TenantTheme>): Promise<TenantTheme> {
    // Verify tenant exists
    const tenant = await this.findOne(tenantId);

    let theme = await this.themeRepository.findOne({
      where: { tenantId },
    });

    if (!theme) {
      // Create default theme if doesn't exist
      theme = await this.createDefaultTheme(tenantId, tenant.name);
    }

    // Merge updates
    if (updateData.brandName !== undefined) theme.brandName = updateData.brandName;
    if (updateData.tagline !== undefined) theme.tagline = updateData.tagline;
    if (updateData.logoUrl !== undefined) theme.logoUrl = updateData.logoUrl;
    if (updateData.logoDarkUrl !== undefined) theme.logoDarkUrl = updateData.logoDarkUrl;
    if (updateData.faviconUrl !== undefined) theme.faviconUrl = updateData.faviconUrl;
    if (updateData.bannerUrl !== undefined) theme.bannerUrl = updateData.bannerUrl;
    if (updateData.customCss !== undefined) theme.customCss = updateData.customCss;

    if (updateData.colors) {
      theme.colors = { ...theme.colors, ...updateData.colors };
    }
    if (updateData.typography) {
      theme.typography = { ...theme.typography, ...updateData.typography };
    }
    if (updateData.layout) {
      theme.layout = { ...theme.layout, ...updateData.layout };
    }
    if (updateData.emailTemplate) {
      theme.emailTemplate = { ...theme.emailTemplate, ...updateData.emailTemplate };
    }
    if (updateData.smsTemplate) {
      theme.smsTemplate = { ...theme.smsTemplate, ...updateData.smsTemplate };
    }
    if (updateData.seo) {
      theme.seo = { ...theme.seo, ...updateData.seo };
    }
    if (updateData.metadata) {
      theme.metadata = { ...theme.metadata, ...updateData.metadata };
    }

    return this.themeRepository.save(theme);
  }

  async updateBrandingLogo(tenantId: string, logoUrl: string): Promise<{ logoUrl: string }> {
    const theme = await this.getBranding(tenantId);
    theme.logoUrl = logoUrl;
    await this.themeRepository.save(theme);
    return { logoUrl };
  }

  // ==================== CURRENCIES OPERATIONS ====================

  async getCurrencies(tenantId: string): Promise<any[]> {
    const config = await this.getConfig(tenantId);

    // Transform currencies config to expected format
    const currencies = config.currencies.supported.map((code) => {
      const format = config.currencies.displayFormats?.[code] || {
        symbol: code,
        symbolPosition: config.currencies.displayFormat.symbolPosition,
        decimalSeparator: config.currencies.displayFormat.decimalSeparator,
        thousandsSeparator: config.currencies.displayFormat.thousandsSeparator,
        decimalPlaces: 2,
      };

      return {
        code,
        symbol: format.symbol,
        name: this.getCurrencyName(code),
        exchangeRate: config.currencies.rates?.[code] || 1.0,
        decimalPlaces: format.decimalPlaces,
        isDefault: code === config.currencies.default,
        isActive: true,
      };
    });

    return currencies;
  }

  async updateCurrencies(tenantId: string, currencies: any[]): Promise<any[]> {
    const config = await this.getConfig(tenantId);

    // Build updated currencies config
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

    config.currencies = {
      ...config.currencies,
      default: defaultCurrency,
      supported,
      rates,
      displayFormats,
    };

    await this.configRepository.save(config);

    return this.getCurrencies(tenantId);
  }

  private getCurrencyName(code: string): string {
    const names: Record<string, string> = {
      USD: 'US Dollar',
      EUR: 'Euro',
      GBP: 'British Pound',
      JPY: 'Japanese Yen',
      CNY: 'Chinese Yuan',
      INR: 'Indian Rupee',
      BRL: 'Brazilian Real',
      CAD: 'Canadian Dollar',
      AUD: 'Australian Dollar',
      KRW: 'South Korean Won',
    };
    return names[code] || code;
  }

  private getDefaultResourceLimits(tier: TenantTier) {
    const limits = {
      [TenantTier.FREE]: {
        maxPlayers: 100,
        maxApiCallsPerDay: 1000,
        maxStorageMB: 100,
        maxCustomDomains: 0,
        maxAdminUsers: 1,
        features: ['casino', 'kyc'],
      },
      [TenantTier.STARTER]: {
        maxPlayers: 1000,
        maxApiCallsPerDay: 10000,
        maxStorageMB: 1000,
        maxCustomDomains: 1,
        maxAdminUsers: 3,
        features: ['casino', 'sportsbook', 'kyc', 'bonusEngine'],
      },
      [TenantTier.PROFESSIONAL]: {
        maxPlayers: 10000,
        maxApiCallsPerDay: 100000,
        maxStorageMB: 10000,
        maxCustomDomains: 5,
        maxAdminUsers: 10,
        features: ['casino', 'sportsbook', 'kyc', 'bonusEngine', 'affiliates', 'loyalty'],
      },
      [TenantTier.ENTERPRISE]: {
        maxPlayers: -1, // unlimited
        maxApiCallsPerDay: -1,
        maxStorageMB: -1,
        maxCustomDomains: -1,
        maxAdminUsers: -1,
        features: ['casino', 'sportsbook', 'poker', 'kyc', 'bonusEngine', 'affiliates', 'loyalty', 'apiAccess'],
      },
    };

    return limits[tier];
  }

  private async createDefaultConfig(tenantId: string): Promise<TenantConfig> {
    const config = this.configRepository.create({
      tenantId,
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
      products: [],
      pricing: {
        currency: 'USD',
        commissionRate: 0,
        minDeposit: 10,
        maxDeposit: 10000,
        minWithdrawal: 20,
        maxWithdrawal: 10000,
        withdrawalFee: 0,
        depositFee: 0,
      },
      limits: {
        dailyDepositLimit: 1000,
        weeklyDepositLimit: 5000,
        monthlyDepositLimit: 20000,
        dailyWithdrawalLimit: 1000,
        weeklyWithdrawalLimit: 5000,
        monthlyWithdrawalLimit: 20000,
        maxBetAmount: 1000,
        maxWinAmount: 50000,
      },
      jurisdictions: {
        allowed: [],
        blocked: [],
        requiresLicense: [],
        licenses: [],
      },
      languages: {
        default: 'en',
        supported: ['en'],
        fallback: 'en',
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
      paymentMethods: {
        deposits: [],
        withdrawals: [],
      },
      communication: {
        email: {
          fromName: '',
          fromEmail: '',
          replyTo: '',
          smtp: {
            host: '',
            port: 587,
            secure: false,
            user: '',
            password: '',
          },
        },
        sms: {
          provider: '',
          config: {},
        },
        push: {
          enabled: false,
          config: {},
        },
      },
      compliance: {
        kycRequired: true,
        kycThreshold: 2000,
        amlEnabled: true,
        responsibleGaming: {
          selfExclusion: true,
          depositLimits: true,
          sessionLimits: true,
          realityChecks: true,
          coolingOffPeriod: true,
        },
        gdpr: {
          enabled: true,
          dataRetentionDays: 365,
          cookieConsent: true,
        },
      },
      integrations: {
        analytics: {},
        support: {},
        marketing: {},
      },
    });

    return this.configRepository.save(config);
  }

  private async createDefaultTheme(tenantId: string, brandName: string): Promise<TenantTheme> {
    const theme = this.themeRepository.create({
      tenantId,
      brandName,
      tagline: '',
      colors: {
        primary: '#3b82f6',
        primaryHover: '#2563eb',
        secondary: '#8b5cf6',
        accent: '#f59e0b',
        background: '#ffffff',
        surface: '#f3f4f6',
        text: '#111827',
        textSecondary: '#6b7280',
        border: '#e5e7eb',
        success: '#10b981',
        warning: '#f59e0b',
        error: '#ef4444',
        info: '#3b82f6',
      },
      typography: {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontFamilyHeading: 'Inter, system-ui, sans-serif',
        fontSize: {
          base: '16px',
          sm: '14px',
          lg: '18px',
          xl: '20px',
        },
        fontWeight: {
          normal: 400,
          medium: 500,
          bold: 700,
        },
      },
      layout: {
        borderRadius: '8px',
        spacing: '16px',
        containerMaxWidth: '1280px',
        headerHeight: '64px',
        sidebarWidth: '256px',
      },
      emailTemplate: {
        headerColor: '#3b82f6',
        footerColor: '#111827',
        buttonColor: '#3b82f6',
        footerText: '',
        socialLinks: {},
      },
      smsTemplate: {
        senderName: brandName,
        signature: '',
      },
      seo: {
        title: brandName,
        description: '',
        keywords: [],
        ogImage: '',
      },
    });

    return this.themeRepository.save(theme);
  }

  // ==================== TRANSACTION HELPER METHODS ====================

  /**
   * Create default config within a transaction
   */
  private async createDefaultConfigTx(
    tenantId: string,
    entityManager: EntityManager,
  ): Promise<TenantConfig> {
    const config = entityManager.create(TenantConfig, {
      tenantId,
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
      products: [],
      pricing: {
        currency: 'USD',
        commissionRate: 0,
        minDeposit: 10,
        maxDeposit: 10000,
        minWithdrawal: 20,
        maxWithdrawal: 10000,
        withdrawalFee: 0,
        depositFee: 0,
      },
      limits: {
        dailyDepositLimit: 1000,
        weeklyDepositLimit: 5000,
        monthlyDepositLimit: 20000,
        dailyWithdrawalLimit: 1000,
        weeklyWithdrawalLimit: 5000,
        monthlyWithdrawalLimit: 20000,
        maxBetAmount: 1000,
        maxWinAmount: 50000,
      },
      jurisdictions: {
        allowed: [],
        blocked: [],
        requiresLicense: [],
        licenses: [],
      },
      languages: {
        default: 'en',
        supported: ['en'],
        fallback: 'en',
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
      paymentMethods: {
        deposits: [],
        withdrawals: [],
      },
      communication: {
        email: {
          fromName: '',
          fromEmail: '',
          replyTo: '',
          smtp: { host: '', port: 587, secure: false, user: '', password: '' },
        },
        sms: { provider: '', config: {} },
        push: { enabled: false, config: {} },
      },
      compliance: {
        kycRequired: true,
        kycThreshold: 2000,
        amlEnabled: true,
        responsibleGaming: {
          selfExclusion: true,
          depositLimits: true,
          sessionLimits: true,
          realityChecks: true,
          coolingOffPeriod: true,
        },
        gdpr: {
          enabled: true,
          dataRetentionDays: 365,
          cookieConsent: true,
        },
      },
      integrations: {
        analytics: {},
        support: {},
        marketing: {},
      },
    });

    return entityManager.save(config);
  }

  /**
   * Create default theme within a transaction
   */
  private async createDefaultThemeTx(
    tenantId: string,
    brandName: string,
    entityManager: EntityManager,
  ): Promise<TenantTheme> {
    const theme = entityManager.create(TenantTheme, {
      tenantId,
      brandName,
      tagline: '',
      colors: {
        primary: '#3b82f6',
        primaryHover: '#2563eb',
        secondary: '#8b5cf6',
        accent: '#f59e0b',
        background: '#ffffff',
        surface: '#f3f4f6',
        text: '#111827',
        textSecondary: '#6b7280',
        border: '#e5e7eb',
        success: '#10b981',
        warning: '#f59e0b',
        error: '#ef4444',
        info: '#3b82f6',
      },
      typography: {
        fontFamily: 'Inter, system-ui, sans-serif',
        fontFamilyHeading: 'Inter, system-ui, sans-serif',
        fontSize: { base: '16px', sm: '14px', lg: '18px', xl: '20px' },
        fontWeight: { normal: 400, medium: 500, bold: 700 },
      },
      layout: {
        borderRadius: '8px',
        spacing: '16px',
        containerMaxWidth: '1280px',
        headerHeight: '64px',
        sidebarWidth: '256px',
      },
      emailTemplate: {
        headerColor: '#3b82f6',
        footerColor: '#111827',
        buttonColor: '#3b82f6',
        footerText: '',
        socialLinks: {},
      },
      smsTemplate: { senderName: brandName, signature: '' },
      seo: { title: brandName, description: '', keywords: [], ogImage: '' },
    });

    return entityManager.save(theme);
  }

  // ==================== KAFKA EVENT HELPER ====================

  /**
   * Emit tenant lifecycle event to Kafka
   */
  private async emitTenantEvent(topic: string, payload: Record<string, any>): Promise<void> {
    if (!this.kafkaClient) {
      this.logger.debug(`Kafka not configured, skipping event: ${topic}`);
      return;
    }

    try {
      await this.kafkaClient.emit(topic, payload).toPromise();
      this.logger.debug(`Emitted Kafka event: ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to emit Kafka event: ${topic}`, error);
      // Don't throw - event emission failure shouldn't fail the operation
    }
  }
}
