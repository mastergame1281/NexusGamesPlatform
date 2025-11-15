import { Controller, Get, Post, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ApiKeyService } from './api-key.service';
import { ApiKeyScope } from './entities/tenant-api-key.entity';

@ApiTags('API Keys')
@Controller('api-keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Post()
  @ApiOperation({ summary: 'Create new API key' })
  @ApiResponse({ status: 201, description: 'API key created successfully' })
  async create(
    @Body('tenantId') tenantId: string,
    @Body('name') name: string,
    @Body('scope') scope: ApiKeyScope,
    @Body('permissions') permissions?: any,
  ) {
    return this.apiKeyService.create(tenantId, name, scope, permissions);
  }

  @Get('tenant/:tenantId')
  @ApiOperation({ summary: 'Get all API keys for tenant' })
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
