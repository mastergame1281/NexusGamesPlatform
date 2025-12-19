import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantConfig } from './entities/tenant-config.entity';
import { Tenant } from './entities/tenant.entity';

@Injectable()
export class FeatureGateService {
  constructor(
    @InjectRepository(TenantConfig)
    private configRepo: Repository<TenantConfig>,
    @InjectRepository(Tenant)
    private tenantRepo: Repository<Tenant>,
  ) {}

  async checkFeature(tenantId: string, feature: string): Promise<boolean> {
    const config = await this.configRepo.findOne({ where: { tenantId } });
    if (!config) return false;
    return config.featureFlags?.[feature] === true;
  }

  async checkResourceLimit(
    tenantId: string,
    resource: string,
    currentUsage: number,
  ): Promise<{ allowed: boolean; limit: number; used: number }> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    if (!tenant) {
      return { allowed: false, limit: 0, used: currentUsage };
    }

    const limit = tenant.resourceLimits?.[resource];

    // -1 means unlimited
    if (limit === -1) {
      return { allowed: true, limit: -1, used: currentUsage };
    }

    return {
      allowed: currentUsage < (limit || 0),
      limit: limit || 0,
      used: currentUsage,
    };
  }

  async getAvailableFeatures(tenantId: string): Promise<string[]> {
    const config = await this.configRepo.findOne({ where: { tenantId } });
    if (!config) return [];

    return Object.entries(config.featureFlags || {})
      .filter(([_, enabled]) => enabled)
      .map(([feature]) => feature);
  }

  async getResourceLimits(tenantId: string): Promise<Record<string, any>> {
    const tenant = await this.tenantRepo.findOne({ where: { id: tenantId } });
    return tenant?.resourceLimits || {};
  }
}
