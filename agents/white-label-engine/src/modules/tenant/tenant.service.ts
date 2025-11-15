import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus, TenantTier } from './entities/tenant.entity';
import { TenantConfig } from './entities/tenant-config.entity';
import { TenantTheme } from './entities/tenant-theme.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';

@Injectable()
export class TenantService {
  constructor(
    @InjectRepository(Tenant)
    private tenantRepository: Repository<Tenant>,
    @InjectRepository(TenantConfig)
    private configRepository: Repository<TenantConfig>,
    @InjectRepository(TenantTheme)
    private themeRepository: Repository<TenantTheme>,
  ) {}

  async create(createTenantDto: CreateTenantDto): Promise<Tenant> {
    // Check for existing tenant with same slug or subdomain
    const existing = await this.tenantRepository.findOne({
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
    const tenant = this.tenantRepository.create({
      ...createTenantDto,
      resourceLimits: createTenantDto.resourceLimits || this.getDefaultResourceLimits(createTenantDto.tier || TenantTier.FREE),
      status: TenantStatus.PENDING,
      isActive: false,
    });

    const savedTenant = await this.tenantRepository.save(tenant);

    // Create default config
    await this.createDefaultConfig(savedTenant.id);

    // Create default theme
    await this.createDefaultTheme(savedTenant.id, createTenantDto.name);

    return savedTenant;
  }

  async findAll(filters?: { status?: TenantStatus; tier?: TenantTier; search?: string }): Promise<Tenant[]> {
    const query = this.tenantRepository.createQueryBuilder('tenant');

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

    return query.getMany();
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

    return this.tenantRepository.save(tenant);
  }

  async suspend(id: string, reason?: string): Promise<Tenant> {
    const tenant = await this.findOne(id);

    tenant.status = TenantStatus.SUSPENDED;
    tenant.isActive = false;
    if (reason) {
      tenant.metadata = { ...tenant.metadata, suspensionReason: reason };
    }

    return this.tenantRepository.save(tenant);
  }

  async delete(id: string): Promise<void> {
    const tenant = await this.findOne(id);

    tenant.deletedAt = new Date();
    tenant.isActive = false;
    tenant.status = TenantStatus.CANCELLED;

    await this.tenantRepository.save(tenant);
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
}
