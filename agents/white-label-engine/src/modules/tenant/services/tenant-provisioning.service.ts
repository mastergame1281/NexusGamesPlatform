import { Injectable, ConflictException, Logger, Inject, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { ClientKafka } from '@nestjs/microservices';
import { Tenant, TenantStatus, TenantTier } from '../entities/tenant.entity';
import { TenantConfig } from '../entities/tenant-config.entity';
import { TenantTheme } from '../entities/tenant-theme.entity';
import { TenantDomain, DomainStatus, SslStatus, PortalType } from '../entities/tenant-domain.entity';
import { CreateTenantDto } from '../dto/create-tenant.dto';
import { TenantDefaultsService } from './tenant-defaults.service';

/**
 * Handles tenant provisioning operations including transactional creation
 */
@Injectable()
export class TenantProvisioningService {
  private readonly logger = new Logger(TenantProvisioningService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    private readonly dataSource: DataSource,
    private readonly defaultsService: TenantDefaultsService,
    @Optional() @Inject('KAFKA_SERVICE')
    private readonly kafkaClient?: ClientKafka,
  ) {}

  /**
   * Create a new tenant with all required resources in a transaction
   */
  async createTenant(createTenantDto: CreateTenantDto): Promise<Tenant> {
    try {
      return await this.dataSource.transaction(async (entityManager: EntityManager) => {
        // Check for existing tenant conflicts
        await this.checkForConflicts(createTenantDto, entityManager);

        // Create tenant entity
        const tenant = entityManager.create(Tenant, {
          ...createTenantDto,
          resourceLimits: createTenantDto.resourceLimits ||
            this.defaultsService.getResourceLimits(createTenantDto.tier || TenantTier.FREE),
          status: TenantStatus.PENDING,
          isActive: false,
        });

        const savedTenant = await entityManager.save(tenant);

        // Create default config
        await this.createDefaultConfig(savedTenant.id, entityManager);

        // Create default theme
        await this.createDefaultTheme(savedTenant.id, createTenantDto.name, entityManager);

        // Create default domains (player & affiliate portals)
        await this.createDefaultDomains(savedTenant.id, savedTenant.slug, entityManager);

        // Emit creation event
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
    } catch (error) {
      // Handle database unique constraint violations (race conditions)
      if (error instanceof QueryFailedError) {
        const pgError = error as any;
        // PostgreSQL unique violation error code
        if (pgError.code === '23505') {
          const detail = pgError.detail || '';
          if (detail.includes('slug')) {
            throw new ConflictException('Slug already exists');
          }
          if (detail.includes('subdomain')) {
            throw new ConflictException('Subdomain already exists');
          }
          if (detail.includes('owner_email')) {
            throw new ConflictException('Owner email already has a tenant');
          }
          if (detail.includes('name')) {
            throw new ConflictException('Tenant name already exists');
          }
          // Generic fallback for other unique constraint violations
          throw new ConflictException('A tenant with these details already exists');
        }
      }
      // Re-throw ConflictExceptions as-is
      if (error instanceof ConflictException) {
        throw error;
      }
      // Re-throw other errors
      throw error;
    }
  }

  /**
   * Create default config for a tenant (can be used standalone or in transaction)
   */
  async createDefaultConfig(
    tenantId: string,
    entityManager?: EntityManager,
  ): Promise<TenantConfig> {
    const manager = entityManager || this.dataSource.manager;
    const configData = this.defaultsService.getDefaultConfig(tenantId);
    const config = manager.create(TenantConfig, configData);
    return manager.save(config);
  }

  /**
   * Create default theme for a tenant (can be used standalone or in transaction)
   */
  async createDefaultTheme(
    tenantId: string,
    brandName: string,
    entityManager?: EntityManager,
  ): Promise<TenantTheme> {
    const manager = entityManager || this.dataSource.manager;
    const themeData = this.defaultsService.getDefaultTheme(tenantId, brandName);
    const theme = manager.create(TenantTheme, themeData);
    return manager.save(theme);
  }

  /**
   * Create default domains for player and affiliate portals
   */
  async createDefaultDomains(
    tenantId: string,
    slug: string,
    entityManager?: EntityManager,
  ): Promise<TenantDomain[]> {
    const manager = entityManager || this.dataSource.manager;
    const baseDomain = process.env.BASE_DOMAIN || 'nexusgames.xyz';

    const domains = [
      {
        tenantId,
        domain: `${slug}.${baseDomain}`,
        portalType: PortalType.PLAYER,
        isPrimary: true,
        isSubdomain: true,
        status: DomainStatus.ACTIVE,
        sslStatus: SslStatus.ACTIVE,
        dnsVerified: true,
        dnsRecords: [],
      },
      {
        tenantId,
        domain: `${slug}-affiliate.${baseDomain}`,
        portalType: PortalType.AFFILIATE,
        isPrimary: true,
        isSubdomain: true,
        status: DomainStatus.ACTIVE,
        sslStatus: SslStatus.ACTIVE,
        dnsVerified: true,
        dnsRecords: [],
      },
    ];

    const savedDomains: TenantDomain[] = [];
    for (const domainData of domains) {
      const domain = manager.create(TenantDomain, domainData);
      savedDomains.push(await manager.save(domain));
    }

    this.logger.log(`Created ${savedDomains.length} default domains for tenant ${tenantId}`);
    return savedDomains;
  }

  /**
   * Check for conflicts before creating a tenant
   */
  private async checkForConflicts(
    dto: CreateTenantDto,
    entityManager: EntityManager,
  ): Promise<void> {
    const existing = await entityManager.findOne(Tenant, {
      where: [
        { slug: dto.slug },
        { subdomain: dto.subdomain },
        { ownerEmail: dto.ownerEmail },
      ],
    });

    if (existing) {
      if (existing.slug === dto.slug) {
        throw new ConflictException('Slug already exists');
      }
      if (existing.subdomain === dto.subdomain) {
        throw new ConflictException('Subdomain already exists');
      }
      if (existing.ownerEmail === dto.ownerEmail) {
        throw new ConflictException('Owner email already has a tenant');
      }
    }
  }

  /**
   * Emit tenant lifecycle event to Kafka
   */
  async emitTenantEvent(topic: string, payload: Record<string, any>): Promise<void> {
    if (!this.kafkaClient) {
      this.logger.debug(`Kafka not configured, skipping event: ${topic}`);
      return;
    }

    try {
      await this.kafkaClient.emit(topic, payload).toPromise();
      this.logger.debug(`Emitted Kafka event: ${topic}`);
    } catch (error) {
      this.logger.error(`Failed to emit Kafka event: ${topic}`, error);
    }
  }
}
