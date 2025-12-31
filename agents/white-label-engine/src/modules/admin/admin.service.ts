import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantStatus, TenantTier } from '../tenant/entities/tenant.entity';
import { TenantService } from '../tenant/tenant.service';
import { BillingService } from '../billing/billing.service';
import { ProvisioningService } from '../provisioning/provisioning.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectRepository(Tenant)
    private tenantRepo: Repository<Tenant>,
    private tenantService: TenantService,
    private billingService: BillingService,
    private provisioningService: ProvisioningService,
  ) {}

  async getDashboardMetrics() {
    const [total, active, pending, suspended] = await Promise.all([
      this.tenantRepo.count(),
      this.tenantRepo.count({ where: { status: TenantStatus.ACTIVE } }),
      this.tenantRepo.count({ where: { status: TenantStatus.PENDING } }),
      this.tenantRepo.count({ where: { status: TenantStatus.SUSPENDED } }),
    ]);

    const [mrr, arr, churnRate] = await Promise.all([
      this.billingService.getMRR(),
      this.billingService.getARR(),
      this.billingService.getChurnRate(),
    ]);

    const tierDistribution = await this.getTierDistribution();

    return {
      tenants: { total, active, pending, suspended },
      revenue: { mrr, arr, churnRate },
      tierDistribution,
    };
  }

  async getTenants(filters: {
    status?: TenantStatus;
    tier?: TenantTier;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const query = this.tenantRepo.createQueryBuilder('tenant');

    if (filters.status) {
      query.andWhere('tenant.status = :status', { status: filters.status });
    }

    if (filters.tier) {
      query.andWhere('tenant.tier = :tier', { tier: filters.tier });
    }

    if (filters.search) {
      query.andWhere(
        '(tenant.name ILIKE :search OR tenant.slug ILIKE :search OR tenant.ownerEmail ILIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    const page = filters.page || 1;
    const limit = filters.limit || 20;
    query.skip((page - 1) * limit).take(limit);
    query.orderBy('tenant.createdAt', 'DESC');

    const [items, total] = await query.getManyAndCount();

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getTenantDetails(id: string) {
    // First get tenant - this will throw NotFoundException if not found
    const tenant = await this.tenantService.findOne(id);

    // Get optional billing data - don't fail if billing data is unavailable
    let subscription = null;
    let usage = null;

    try {
      subscription = await this.billingService.getSubscription(id);
    } catch (error) {
      // Subscription may not exist for new tenants - this is not an error
    }

    try {
      usage = await this.billingService.getUsageReport(id, 'current_month');
    } catch (error) {
      // Usage data may not exist - this is not an error
    }

    return {
      ...tenant,
      subscription,
      usage,
    };
  }

  async provisionTenant(id: string) {
    return this.provisioningService.provisionTenant(id);
  }

  async suspendTenant(id: string, reason: string) {
    return this.tenantService.suspend(id, reason);
  }

  async activateTenant(id: string) {
    return this.tenantService.activate(id);
  }

  async upgradeTenant(id: string, tier: TenantTier) {
    return this.billingService.upgradeTier(id, tier);
  }

  async getTenantUsage(id: string, period: string) {
    return this.billingService.getUsageReport(id, period);
  }

  async getTenantInvoices(id: string) {
    return this.billingService.getInvoices(id);
  }

  async getRevenueReport(period: string) {
    const [mrr, arr, churnRate] = await Promise.all([
      this.billingService.getMRR(),
      this.billingService.getARR(),
      this.billingService.getChurnRate(),
    ]);

    return {
      period,
      mrr,
      arr,
      churnRate,
    };
  }

  async getTierDistribution() {
    const result = await this.tenantRepo
      .createQueryBuilder('t')
      .select('t.tier', 'tier')
      .addSelect('COUNT(*)', 'count')
      .groupBy('t.tier')
      .getRawMany();

    return result.reduce((acc, item) => {
      acc[item.tier] = parseInt(item.count);
      return acc;
    }, {});
  }
}
