import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantConfig } from './entities/tenant-config.entity';
import { Tenant, TenantTier } from './entities/tenant.entity';
import { KafkaProducerService } from '../../shared/kafka/kafka-producer.service';

/**
 * Tier-based default quotas for validation
 */
export const TIER_QUOTAS: Record<TenantTier, {
  maxPlayers: number;
  maxCustomDomains: number;
  maxCurrencies: number;
  features: string[];
}> = {
  [TenantTier.FREE]: {
    maxPlayers: 100,
    maxCustomDomains: 0,
    maxCurrencies: 1,
    features: ['kyc', 'casino'],
  },
  [TenantTier.STARTER]: {
    maxPlayers: 1000,
    maxCustomDomains: 1,
    maxCurrencies: 3,
    features: ['kyc', 'casino', 'sportsbook', 'bonusEngine'],
  },
  [TenantTier.PROFESSIONAL]: {
    maxPlayers: 10000,
    maxCustomDomains: 5,
    maxCurrencies: 10,
    features: ['kyc', 'casino', 'sportsbook', 'bonusEngine', 'affiliates', 'loyalty'],
  },
  [TenantTier.ENTERPRISE]: {
    maxPlayers: -1, // unlimited
    maxCustomDomains: -1,
    maxCurrencies: -1,
    features: ['*'], // all features
  },
};

interface UpdateConfigDto {
  featureFlags?: Partial<TenantConfig['featureFlags']>;
  pricing?: Partial<TenantConfig['pricing']>;
  limits?: Partial<TenantConfig['limits']>;
  jurisdictions?: Partial<TenantConfig['jurisdictions']>;
  languages?: Partial<TenantConfig['languages']>;
  currencies?: Partial<TenantConfig['currencies']>;
  paymentMethods?: Partial<TenantConfig['paymentMethods']>;
  communication?: Partial<TenantConfig['communication']>;
  compliance?: Partial<TenantConfig['compliance']>;
  integrations?: Partial<TenantConfig['integrations']>;
  metadata?: Record<string, any>;
}

@Injectable()
export class TenantConfigService {
  private readonly logger = new Logger(TenantConfigService.name);

  constructor(
    @InjectRepository(TenantConfig)
    private readonly configRepository: Repository<TenantConfig>,
    @InjectRepository(Tenant)
    private readonly tenantRepository: Repository<Tenant>,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Get tenant configuration
   */
  async getConfig(tenantId: string): Promise<TenantConfig> {
    const config = await this.configRepository.findOne({
      where: { tenantId },
      relations: ['tenant'],
    });

    if (!config) {
      throw new NotFoundException(`Configuration for tenant ${tenantId} not found`);
    }

    return config;
  }

  /**
   * Update tenant configuration with tier-based validation
   */
  async updateConfig(
    tenantId: string,
    updateDto: UpdateConfigDto,
  ): Promise<TenantConfig> {
    const config = await this.getConfig(tenantId);
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });

    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    // Validate updates against tier quotas
    await this.validateConfigUpdate(tenant.tier, updateDto, config);

    // Apply config inheritance (tier defaults + tenant overrides)
    const mergedConfig = this.applyConfigInheritance(tenant.tier, config, updateDto);

    // Update the config
    Object.assign(config, mergedConfig);
    const updated = await this.configRepository.save(config);

    // Publish Kafka event
    await this.publishConfigUpdatedEvent(tenantId, updateDto);

    this.logger.log(`Configuration updated for tenant ${tenantId}`);
    return updated;
  }

  /**
   * Validate feature flags based on tier
   */
  async validateFeatureFlags(
    tenantId: string,
    featureFlags: Partial<TenantConfig['featureFlags']>,
  ): Promise<void> {
    const tenant = await this.tenantRepository.findOne({ where: { id: tenantId } });
    if (!tenant) {
      throw new NotFoundException(`Tenant ${tenantId} not found`);
    }

    const tierQuota = TIER_QUOTAS[tenant.tier];

    // Check each enabled feature against tier allowance
    for (const [feature, enabled] of Object.entries(featureFlags)) {
      if (enabled && tierQuota.features !== undefined) {
        // Enterprise tier has all features
        if (tierQuota.features.includes('*')) {
          continue;
        }

        // Convert camelCase to kebab-case for comparison
        const featureKey = this.camelToSnake(feature);
        if (!tierQuota.features.includes(feature) && !tierQuota.features.includes(featureKey)) {
          throw new BadRequestException(
            `Feature '${feature}' is not available in ${tenant.tier} tier. Upgrade to access this feature.`,
          );
        }
      }
    }
  }

  /**
   * Get tier-based default configuration
   */
  getTierDefaults(tier: TenantTier): Partial<TenantConfig> {
    const quota = TIER_QUOTAS[tier];

    return {
      featureFlags: {
        kyc: quota.features.includes('kyc') || quota.features.includes('*'),
        multiCurrency: quota.features.includes('multiCurrency') || quota.features.includes('*'),
        bonusEngine: quota.features.includes('bonusEngine') || quota.features.includes('*'),
        sportsbook: quota.features.includes('sportsbook') || quota.features.includes('*'),
        casino: quota.features.includes('casino') || quota.features.includes('*'),
        lottery: quota.features.includes('lottery') || quota.features.includes('*'),
        poker: quota.features.includes('poker') || quota.features.includes('*'),
        liveDealer: quota.features.includes('liveDealer') || quota.features.includes('*'),
        virtualSports: quota.features.includes('virtualSports') || quota.features.includes('*'),
        affiliates: quota.features.includes('affiliates') || quota.features.includes('*'),
        loyalty: quota.features.includes('loyalty') || quota.features.includes('*'),
        tournaments: quota.features.includes('tournaments') || quota.features.includes('*'),
        socialFeatures: quota.features.includes('socialFeatures') || quota.features.includes('*'),
        mobileApp: quota.features.includes('mobileApp') || quota.features.includes('*'),
        apiAccess: quota.features.includes('apiAccess') || quota.features.includes('*'),
      },
    };
  }

  /**
   * Validate configuration update against tier quotas
   */
  private async validateConfigUpdate(
    tier: TenantTier,
    updateDto: UpdateConfigDto,
    currentConfig: TenantConfig,
  ): Promise<void> {
    const quota = TIER_QUOTAS[tier];

    // Validate feature flags
    if (updateDto.featureFlags) {
      const mergedFlags = { ...currentConfig.featureFlags, ...updateDto.featureFlags };
      await this.validateFeatureFlags(currentConfig.tenantId, mergedFlags);
    }

    // Validate currency limits
    if (updateDto.currencies?.supported) {
      const currencyCount = updateDto.currencies.supported.length;
      if (quota.maxCurrencies !== -1 && currencyCount > quota.maxCurrencies) {
        throw new BadRequestException(
          `${tier} tier allows maximum ${quota.maxCurrencies} currencies. You're trying to add ${currencyCount}.`,
        );
      }
    }

    // Validate custom domains (if applicable)
    // Note: This would be checked in domain service, added here for reference
    this.logger.debug(`Config validation passed for tier ${tier}`);
  }

  /**
   * Apply config inheritance (tier defaults + tenant overrides)
   */
  private applyConfigInheritance(
    tier: TenantTier,
    currentConfig: TenantConfig,
    updateDto: UpdateConfigDto,
  ): Partial<TenantConfig> {
    const tierDefaults = this.getTierDefaults(tier);

    return {
      featureFlags: {
        ...tierDefaults.featureFlags,
        ...currentConfig.featureFlags,
        ...updateDto.featureFlags,
      },
      pricing: {
        ...currentConfig.pricing,
        ...updateDto.pricing,
      },
      limits: {
        ...currentConfig.limits,
        ...updateDto.limits,
      },
      jurisdictions: updateDto.jurisdictions
        ? {
            ...currentConfig.jurisdictions,
            ...updateDto.jurisdictions,
          }
        : currentConfig.jurisdictions,
      languages: updateDto.languages
        ? {
            ...currentConfig.languages,
            ...updateDto.languages,
          }
        : currentConfig.languages,
      currencies: updateDto.currencies
        ? {
            ...currentConfig.currencies,
            ...updateDto.currencies,
          }
        : currentConfig.currencies,
      paymentMethods: updateDto.paymentMethods
        ? {
            ...currentConfig.paymentMethods,
            ...updateDto.paymentMethods,
          }
        : currentConfig.paymentMethods,
      communication: updateDto.communication
        ? {
            ...currentConfig.communication,
            ...updateDto.communication,
          }
        : currentConfig.communication,
      compliance: updateDto.compliance
        ? {
            ...currentConfig.compliance,
            ...updateDto.compliance,
          }
        : currentConfig.compliance,
      integrations: updateDto.integrations
        ? {
            ...currentConfig.integrations,
            ...updateDto.integrations,
          }
        : currentConfig.integrations,
      metadata: updateDto.metadata
        ? {
            ...currentConfig.metadata,
            ...updateDto.metadata,
          }
        : currentConfig.metadata,
    };
  }

  /**
   * Publish tenant config updated Kafka event
   */
  private async publishConfigUpdatedEvent(
    tenantId: string,
    changes: UpdateConfigDto,
  ): Promise<void> {
    try {
      await this.kafkaProducer.emit('tenant.config.updated', {
        tenantId,
        changes,
      }, tenantId);

      this.logger.debug(`Published tenant.config.updated event for ${tenantId}`);
    } catch (error) {
      this.logger.error(
        `Failed to publish config updated event: ${error.message}`,
        error.stack,
      );
      // Don't fail the operation if Kafka publish fails
    }
  }

  /**
   * Convert camelCase to snake_case
   */
  private camelToSnake(str: string): string {
    return str.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
  }
}
