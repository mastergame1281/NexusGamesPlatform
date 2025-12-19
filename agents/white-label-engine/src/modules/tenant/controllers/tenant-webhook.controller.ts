import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { WebhookService, CreateWebhookDto, UpdateWebhookDto } from '../webhook.service';
import { WebhookStatus } from '../entities/tenant-webhook.entity';
import { Roles } from '../../../common/guards/roles.guard';
import { Permissions } from '../../../common/guards/permissions.guard';
import { DEFAULT_ROLES } from '../../../common/auth-utils';

@ApiTags('Tenant Webhooks')
@Controller('tenants')
@ApiBearerAuth()
export class TenantWebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Get('webhooks/events')
  @ApiOperation({ summary: 'Get available webhook events' })
  @ApiResponse({ status: 200, description: 'Returns available webhook events' })
  async getWebhookEvents() {
    return this.webhookService.getAvailableEvents();
  }

  @Get(':id/webhooks')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant webhooks' })
  @ApiResponse({ status: 200, description: 'Returns tenant webhooks' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async getWebhooks(@Param('id') id: string) {
    return this.webhookService.findByTenantId(id);
  }

  @Post(':id/webhooks')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Create webhook for tenant' })
  @ApiResponse({ status: 201, description: 'Webhook created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid webhook configuration' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async createWebhook(
    @Param('id') id: string,
    @Body() createDto: CreateWebhookDto,
  ) {
    return this.webhookService.create(id, createDto);
  }

  @Get(':id/webhooks/:webhookId')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get webhook by ID' })
  @ApiResponse({ status: 200, description: 'Returns webhook' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async getWebhook(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.findOne(id, webhookId);
  }

  @Put(':id/webhooks/:webhookId')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Update webhook' })
  @ApiResponse({ status: 200, description: 'Webhook updated successfully' })
  @ApiResponse({ status: 400, description: 'Invalid webhook configuration' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async updateWebhook(
    @Param('id') id: string,
    @Param('webhookId') webhookId: string,
    @Body() updateDto: UpdateWebhookDto,
  ) {
    return this.webhookService.update(id, webhookId, updateDto);
  }

  @Delete(':id/webhooks/:webhookId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Delete webhook' })
  @ApiResponse({ status: 204, description: 'Webhook deleted successfully' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async deleteWebhook(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.delete(id, webhookId);
  }

  @Post(':id/webhooks/:webhookId/test')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Test webhook delivery' })
  @ApiResponse({ status: 200, description: 'Test result returned' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async testWebhook(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.test(id, webhookId);
  }

  @Post(':id/webhooks/:webhookId/enable')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Enable webhook' })
  @ApiResponse({ status: 200, description: 'Webhook enabled' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async enableWebhook(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.setStatus(id, webhookId, WebhookStatus.ACTIVE);
  }

  @Post(':id/webhooks/:webhookId/disable')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Disable webhook' })
  @ApiResponse({ status: 200, description: 'Webhook disabled' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async disableWebhook(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.setStatus(id, webhookId, WebhookStatus.INACTIVE);
  }

  @Post(':id/webhooks/:webhookId/regenerate-secret')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Regenerate webhook secret' })
  @ApiResponse({ status: 200, description: 'Secret regenerated' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async regenerateWebhookSecret(@Param('id') id: string, @Param('webhookId') webhookId: string) {
    return this.webhookService.regenerateSecret(id, webhookId);
  }

  @Get(':id/webhooks/:webhookId/logs')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get webhook delivery logs' })
  @ApiResponse({ status: 200, description: 'Returns webhook delivery logs' })
  @ApiResponse({ status: 404, description: 'Webhook not found' })
  async getWebhookLogs(
    @Param('id') id: string,
    @Param('webhookId') webhookId: string,
    @Query('limit') limit?: number,
  ) {
    return this.webhookService.getDeliveryLogs(id, webhookId, limit);
  }
}
