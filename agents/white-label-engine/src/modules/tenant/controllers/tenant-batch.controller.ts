import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { TenantService } from '../tenant.service';
import { TenantTier } from '../entities/tenant.entity';
import { Roles } from '../../../common/guards/roles.guard';
import { Permissions } from '../../../common/guards/permissions.guard';
import { DEFAULT_ROLES } from '../../../common/auth-utils';

interface BatchResult {
  success: number;
  failed: number;
  details: Array<{
    tenantId: string;
    status: string;
    error?: string;
  }>;
}

@ApiTags('Tenant Batch Operations')
@Controller('tenants/batch')
@ApiBearerAuth()
export class TenantBatchController {
  constructor(private readonly tenantService: TenantService) {}

  @Post('activate')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:activate:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch activate multiple tenants' })
  @ApiResponse({ status: 200, description: 'Tenants activated' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchActivate(@Body() body: { tenantIds: string[] }): Promise<BatchResult> {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.activate(id))
    );

    return this.formatBatchResult(body.tenantIds, results);
  }

  @Post('suspend')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:suspend:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch suspend multiple tenants' })
  @ApiResponse({ status: 200, description: 'Tenants suspended' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchSuspend(@Body() body: { tenantIds: string[]; reason?: string }): Promise<BatchResult> {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.suspend(id, body.reason))
    );

    return this.formatBatchResult(body.tenantIds, results);
  }

  @Post('upgrade')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:upgrade:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch upgrade multiple tenants to a tier' })
  @ApiResponse({ status: 200, description: 'Tenants upgraded' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchUpgrade(@Body() body: { tenantIds: string[]; tier: TenantTier }): Promise<BatchResult> {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.update(id, { tier: body.tier }))
    );

    return this.formatBatchResult(body.tenantIds, results);
  }

  @Post('export')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:read:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Export tenant data' })
  @ApiResponse({ status: 200, description: 'Export data returned' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchExport(@Body() body: { tenantIds?: string[]; format?: 'json' | 'csv' }) {
    const tenants = body.tenantIds
      ? await Promise.all(body.tenantIds.map((id) => this.tenantService.findOne(id)))
      : (await this.tenantService.findAll({})).data;

    if (body.format === 'csv') {
      return this.formatCsvExport(tenants);
    }

    return {
      format: 'json',
      data: tenants,
      count: tenants.length,
      exportedAt: new Date().toISOString(),
    };
  }

  /**
   * Format batch operation results
   */
  private formatBatchResult(
    tenantIds: string[],
    results: PromiseSettledResult<any>[],
  ): BatchResult {
    return {
      success: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
      details: results.map((r, i) => ({
        tenantId: tenantIds[i],
        status: r.status,
        error: r.status === 'rejected' ? (r as PromiseRejectedResult).reason?.message : undefined,
      })),
    };
  }

  /**
   * Format CSV export
   */
  private formatCsvExport(tenants: any[]) {
    const headers = ['id', 'name', 'slug', 'subdomain', 'tier', 'status', 'createdAt'];
    const rows = tenants.map((t) =>
      [t.id, t.name, t.slug, t.subdomain, t.tier, t.status, t.createdAt].join(',')
    );

    return {
      format: 'csv',
      data: [headers.join(','), ...rows].join('\n'),
    };
  }
}
