import { Controller, Get, Post, Body, Param, Query, Req } from '@nestjs/common';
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
@ApiHeader({ name: 'x-tenant-id', required: true })
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('subscription')
  @ApiOperation({ summary: 'Get current subscription' })
  @ApiResponse({ status: 200, description: 'Subscription details' })
  async getSubscription(@Req() req: Request) {
    return this.billingService.getSubscription(req.tenantId!);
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
