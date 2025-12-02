import { Controller, Get, Post, Put, Body, Param, Query, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { Request } from 'express';
import { BillingService } from './billing.service';
import { TenantTier } from '../tenant/entities/tenant.entity';

class CreateSubscriptionDto {
  tier: TenantTier;
  paymentMethodId?: string;
}

class UpgradeTierDto {
  tier: TenantTier;
}

@Controller('billing')
@ApiTags('billing')
@ApiHeader({ name: 'x-tenant-id', required: false })
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  /**
   * Get billing plan - frontend expected format
   * GET /billing/plan?tenantId=xxx
   */
  @Get('plan')
  @ApiOperation({ summary: 'Get tenant billing plan' })
  @ApiResponse({ status: 200, description: 'Billing plan details' })
  async getBillingPlan(@Query('tenantId') tenantId: string, @Req() req: Request) {
    const effectiveTenantId = tenantId || req.tenantId;
    if (!effectiveTenantId) {
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'tenantId is required' } };
    }

    const subscription = await this.billingService.getSubscription(effectiveTenantId);
    if (!subscription) {
      return {
        success: true,
        data: null,
        message: 'No active subscription',
      };
    }

    return {
      success: true,
      data: {
        tenantId: effectiveTenantId,
        plan: {
          id: subscription.id,
          name: subscription.tier,
          displayName: this.getDisplayName(subscription.tier),
          monthlyFee: Number(subscription.monthlyPrice),
          revenueSharePercent: this.getRevenueSharePercent(subscription.tier),
          features: this.getTierFeatures(subscription.tier),
          limits: this.getTierLimits(subscription.tier),
        },
        billingCycle: 'MONTHLY',
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart?.toISOString(),
        currentPeriodEnd: subscription.currentPeriodEnd?.toISOString(),
        nextBillingDate: subscription.currentPeriodEnd?.toISOString(),
        trialEnd: subscription.trialEnd?.toISOString(),
      },
    };
  }

  /**
   * Update billing plan - frontend expected format
   * PUT /billing/plan
   */
  @Put('plan')
  @ApiOperation({ summary: 'Update tenant billing plan' })
  @ApiResponse({ status: 200, description: 'Billing plan updated' })
  async updateBillingPlan(
    @Body('tenantId') tenantId: string,
    @Body('planId') planId: string,
    @Body('billingCycle') billingCycle?: string,
    @Req() req?: Request,
  ) {
    const effectiveTenantId = tenantId || req?.tenantId;
    if (!effectiveTenantId) {
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'tenantId is required' } };
    }

    // Map planId to tier
    const tier = this.mapPlanIdToTier(planId);
    const subscription = await this.billingService.upgradeTier(effectiveTenantId, tier);

    return {
      success: true,
      data: subscription,
      message: `Plan upgraded to ${tier}`,
    };
  }

  @Get('subscription')
  @ApiOperation({ summary: 'Get current subscription (legacy)' })
  @ApiResponse({ status: 200, description: 'Subscription details' })
  async getSubscription(@Req() req: Request) {
    return this.billingService.getSubscription(req.tenantId!);
  }

  private getDisplayName(tier: TenantTier): string {
    const names = {
      [TenantTier.FREE]: 'Free',
      [TenantTier.STARTER]: 'Starter',
      [TenantTier.PROFESSIONAL]: 'Professional',
      [TenantTier.ENTERPRISE]: 'Enterprise',
    };
    return names[tier] || tier;
  }

  private getRevenueSharePercent(tier: TenantTier): number {
    const shares = {
      [TenantTier.FREE]: 15,
      [TenantTier.STARTER]: 10,
      [TenantTier.PROFESSIONAL]: 7,
      [TenantTier.ENTERPRISE]: 5,
    };
    return shares[tier] || 10;
  }

  private getTierFeatures(tier: TenantTier): string[] {
    const features = {
      [TenantTier.FREE]: ['Basic analytics', 'Community support', '5 games'],
      [TenantTier.STARTER]: ['Standard analytics', 'Email support', '50 games', 'Custom branding'],
      [TenantTier.PROFESSIONAL]: ['Advanced analytics', 'Priority support', 'Unlimited games', 'White-label', 'API access'],
      [TenantTier.ENTERPRISE]: ['Premium analytics', 'Dedicated support', 'Unlimited everything', 'Custom integrations', 'SLA'],
    };
    return features[tier] || [];
  }

  private getTierLimits(tier: TenantTier): { maxPlayers: number; maxApiCalls: number; maxGames: number } {
    const limits = {
      [TenantTier.FREE]: { maxPlayers: 100, maxApiCalls: 1000, maxGames: 5 },
      [TenantTier.STARTER]: { maxPlayers: 1000, maxApiCalls: 10000, maxGames: 50 },
      [TenantTier.PROFESSIONAL]: { maxPlayers: 10000, maxApiCalls: 100000, maxGames: -1 },
      [TenantTier.ENTERPRISE]: { maxPlayers: -1, maxApiCalls: -1, maxGames: -1 },
    };
    return limits[tier] || { maxPlayers: 100, maxApiCalls: 1000, maxGames: 5 };
  }

  private mapPlanIdToTier(planId: string): TenantTier {
    // Map plan IDs to tiers
    const mapping: Record<string, TenantTier> = {
      'free': TenantTier.FREE,
      'starter': TenantTier.STARTER,
      'professional': TenantTier.PROFESSIONAL,
      'enterprise': TenantTier.ENTERPRISE,
    };
    return mapping[planId?.toLowerCase()] || TenantTier.STARTER;
  }

  @Post('subscription')
  @ApiOperation({ summary: 'Create subscription' })
  @ApiResponse({ status: 201, description: 'Subscription created' })
  async createSubscription(@Req() req: Request, @Body() dto: CreateSubscriptionDto) {
    return this.billingService.createSubscription(req.tenantId!, dto.tier, dto.paymentMethodId);
  }

  @Post('subscription/upgrade')
  @ApiOperation({ summary: 'Upgrade subscription tier' })
  @ApiResponse({ status: 200, description: 'Subscription upgraded' })
  async upgradeTier(@Req() req: Request, @Body() dto: UpgradeTierDto) {
    return this.billingService.upgradeTier(req.tenantId!, dto.tier);
  }

  @Post('subscription/cancel')
  @ApiOperation({ summary: 'Cancel subscription' })
  @ApiResponse({ status: 200, description: 'Subscription cancelled' })
  async cancelSubscription(@Req() req: Request) {
    return this.billingService.cancelSubscription(req.tenantId!);
  }

  @Get('invoices')
  @ApiOperation({ summary: 'Get all invoices' })
  @ApiResponse({ status: 200, description: 'List of invoices' })
  async getInvoices(@Req() req: Request) {
    return this.billingService.getInvoices(req.tenantId!);
  }

  @Post('invoices/generate')
  @ApiOperation({ summary: 'Generate new invoice' })
  @ApiResponse({ status: 201, description: 'Invoice generated' })
  async generateInvoice(@Req() req: Request) {
    return this.billingService.generateInvoice(req.tenantId!);
  }

  @Get('usage')
  @ApiOperation({ summary: 'Get usage report' })
  @ApiResponse({ status: 200, description: 'Usage report' })
  async getUsageReport(@Req() req: Request, @Query('period') period: string = 'current_month') {
    return this.billingService.getUsageReport(req.tenantId!, period);
  }

  @Post('usage/record')
  @ApiOperation({ summary: 'Record usage' })
  @ApiResponse({ status: 201, description: 'Usage recorded' })
  async recordUsage(
    @Req() req: Request,
    @Body() dto: { metric: string; quantity: number },
  ) {
    await this.billingService.recordUsage(req.tenantId!, dto.metric, dto.quantity);
    return { success: true };
  }
}
