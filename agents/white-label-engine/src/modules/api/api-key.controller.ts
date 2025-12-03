import { Controller, Get, Post, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ApiKeyService } from './api-key.service';
import { ApiKeyScope } from './entities/tenant-api-key.entity';

@ApiTags('API Keys')
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  /**
   * List API keys - supports both query param and path param for tenantId
   * GET /api-keys?tenantId=xxx (frontend expected format)
   */
  @Get()
  @ApiOperation({ summary: 'Get all API keys for tenant' })
  @ApiResponse({ status: 200, description: 'Returns all API keys with pagination' })
  async findAll(
    @Query('tenantId') tenantId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    if (!tenantId) {
      return { success: false, error: { code: 'VALIDATION_ERROR', message: 'tenantId is required' } };
    }

    const keys = await this.apiKeyService.findByTenantId(tenantId);

    // Apply pagination
    const pageNum = page ? parseInt(page, 10) : 0;
    const limitNum = limit ? Math.min(parseInt(limit, 10), 100) : 20;
    const startIdx = pageNum * limitNum;
    const endIdx = startIdx + limitNum;

    return {
      data: keys.slice(startIdx, endIdx).map(key => ({
        id: key.id,
        tenantId: key.tenantId,
        name: key.name,
        keyPrefix: key.key.substring(0, 12) + '****', // Mask the key
        scope: key.scope,
        status: key.status,
        permissions: key.permissions,
        rateLimits: {
          perMinute: key.rateLimitPerMinute,
          perHour: key.rateLimitPerHour,
          perDay: key.rateLimitPerDay,
        },
        totalRequests: key.totalRequests,
        lastUsedAt: key.lastUsedAt?.toISOString(),
        lastUsedIp: key.lastUsedIp,
        expiresAt: key.expiresAt?.toISOString(),
        createdAt: key.createdAt.toISOString(),
      })),
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: keys.length,
        totalPages: Math.ceil(keys.length / limitNum),
      },
    };
  }

  @Post()
  @ApiOperation({ summary: 'Create new API key' })
  @ApiResponse({ status: 201, description: 'API key created successfully' })
  async create(
    @Body('tenantId') tenantId: string,
    @Body('name') name: string,
    @Body('scope') scope: ApiKeyScope,
    @Body('permissions') permissions?: any,
    @Body('expiresAt') expiresAt?: string,
  ) {
    const result = await this.apiKeyService.create(tenantId, name, scope, permissions);

    // Return in frontend-expected format with the full key shown ONCE
    return {
      success: true,
      data: {
        id: result.apiKey.id,
        key: result.plainSecret, // FULL KEY - shown only once
        keyPrefix: result.apiKey.key.substring(0, 12) + '****',
        name: result.apiKey.name,
        scope: result.apiKey.scope,
        permissions: result.apiKey.permissions,
        createdAt: result.apiKey.createdAt.toISOString(),
      },
      message: "API key created. Save this key - it won't be shown again!",
    };
  }

  @Get('tenant/:tenantId')
  @ApiOperation({ summary: 'Get all API keys for tenant (legacy path)' })
  @ApiResponse({ status: 200, description: 'Returns all API keys' })
  async findByTenantId(@Param('tenantId') tenantId: string) {
    return this.apiKeyService.findByTenantId(tenantId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get API key by ID' })
  @ApiResponse({ status: 200, description: 'Returns API key' })
  @ApiResponse({ status: 404, description: 'API key not found' })
  async findOne(@Param('id') id: string) {
    return this.apiKeyService.findOne(id);
  }

  @Get(':id/usage')
  @ApiOperation({ summary: 'Get API key usage statistics' })
  @ApiResponse({ status: 200, description: 'Returns usage statistics' })
  async getUsageStats(
    @Param('id') id: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const apiKey = await this.apiKeyService.findOne(id);
    return this.apiKeyService.getUsageStats(
      apiKey.tenantId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  @Post(':id/revoke')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke API key' })
  @ApiResponse({ status: 200, description: 'API key revoked successfully' })
  async revoke(@Param('id') id: string) {
    return this.apiKeyService.revoke(id);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend API key' })
  @ApiResponse({ status: 200, description: 'API key suspended successfully' })
  async suspend(@Param('id') id: string) {
    return this.apiKeyService.suspend(id);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate API key' })
  @ApiResponse({ status: 200, description: 'API key activated successfully' })
  async activate(@Param('id') id: string) {
    return this.apiKeyService.activate(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete API key' })
  @ApiResponse({ status: 204, description: 'API key deleted successfully' })
  async delete(@Param('id') id: string) {
    return this.apiKeyService.revoke(id);
  }
}
