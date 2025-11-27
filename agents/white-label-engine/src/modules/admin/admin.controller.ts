import { Controller, Get, Post, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { TenantStatus, TenantTier } from '../tenant/entities/tenant.entity';

class TenantFiltersDto {
  status?: TenantStatus;
  tier?: TenantTier;
  search?: string;
  page?: number;
  limit?: number;
}

class SuspendDto {
  reason: string;
}

class UpgradeTierDto {
  tier: TenantTier;
}

@Controller('admin')
@ApiTags('admin')
@ApiBearerAuth()
// @UseGuards(SuperAdminGuard) - Add when auth is implemented
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard metrics' })
  @ApiResponse({ status: 200, description: 'Dashboard metrics' })
  async getDashboard() {
    return this.adminService.getDashboardMetrics();
  }

  @Get('tenants')
  @ApiOperation({ summary: 'List all tenants with filters' })
  @ApiResponse({ status: 200, description: 'List of tenants' })
  async getTenants(@Query() filters: TenantFiltersDto) {
    return this.adminService.getTenants(filters);
  }

  @Get('tenants/:id')
  @ApiOperation({ summary: 'Get tenant details' })
  @ApiResponse({ status: 200, description: 'Tenant details' })
  async getTenant(@Param('id') id: string) {
    return this.adminService.getTenantDetails(id);
  }

  @Post('tenants/:id/provision')
  @ApiOperation({ summary: 'Trigger tenant provisioning' })
  @ApiResponse({ status: 200, description: 'Provisioning started' })
  async provisionTenant(@Param('id') id: string) {
    return this.adminService.provisionTenant(id);
  }

  @Post('tenants/:id/suspend')
  @ApiOperation({ summary: 'Suspend tenant' })
  @ApiResponse({ status: 200, description: 'Tenant suspended' })
  async suspendTenant(@Param('id') id: string, @Body() dto: SuspendDto) {
    return this.adminService.suspendTenant(id, dto.reason);
  }

  @Post('tenants/:id/activate')
  @ApiOperation({ summary: 'Activate tenant' })
  @ApiResponse({ status: 200, description: 'Tenant activated' })
  async activateTenant(@Param('id') id: string) {
    return this.adminService.activateTenant(id);
  }

  @Post('tenants/:id/upgrade')
  @ApiOperation({ summary: 'Upgrade tenant tier' })
  @ApiResponse({ status: 200, description: 'Tenant upgraded' })
  async upgradeTenant(@Param('id') id: string, @Body() dto: UpgradeTierDto) {
    return this.adminService.upgradeTenant(id, dto.tier);
  }

  @Get('tenants/:id/usage')
  @ApiOperation({ summary: 'Get tenant usage report' })
  @ApiResponse({ status: 200, description: 'Usage report' })
  async getTenantUsage(@Param('id') id: string, @Query('period') period: string = 'current_month') {
    return this.adminService.getTenantUsage(id, period);
  }

  @Get('tenants/:id/invoices')
  @ApiOperation({ summary: 'Get tenant invoices' })
  @ApiResponse({ status: 200, description: 'List of invoices' })
  async getTenantInvoices(@Param('id') id: string) {
    return this.adminService.getTenantInvoices(id);
  }

  @Get('revenue/report')
  @ApiOperation({ summary: 'Get revenue report' })
  @ApiResponse({ status: 200, description: 'Revenue report' })
  async getRevenueReport(@Query('period') period: string = 'current_month') {
    return this.adminService.getRevenueReport(period);
  }

  @Get('stats/tier-distribution')
  @ApiOperation({ summary: 'Get tier distribution stats' })
  @ApiResponse({ status: 200, description: 'Tier distribution' })
  async getTierDistribution() {
    return this.adminService.getTierDistribution();
  }
}
