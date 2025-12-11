import { Controller, Get, Post, Put, Delete, Body, Param, Query, HttpCode, HttpStatus, UseInterceptors, UploadedFile } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { TenantService } from './tenant.service';
import { DomainService } from './domain.service';
import { WebhookService, CreateWebhookDto, UpdateWebhookDto } from './webhook.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantStatus, TenantTier } from './entities/tenant.entity';
import { WebhookStatus } from './entities/tenant-webhook.entity';
import { Roles } from '../../common/guards/roles.guard';
import { Permissions } from '../../common/guards/permissions.guard';
import { Public } from '../../common/decorators/public.decorator';
import { DEFAULT_ROLES } from '../../common/auth-utils';

@ApiTags('Tenants')
@Controller('tenants')
@ApiBearerAuth()
export class TenantController {
  constructor(
    private readonly tenantService: TenantService,
    private readonly domainService: DomainService,
    private readonly webhookService: WebhookService,
  ) {}

  @Post()
  @Permissions(['tenant:create:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Create new tenant' })
  @ApiResponse({ status: 201, description: 'Tenant created successfully' })
  @ApiResponse({ status: 409, description: 'Slug or subdomain already exists' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async create(@Body() createTenantDto: CreateTenantDto) {
    return this.tenantService.create(createTenantDto);
  }

  @Get('public')
  @Public()
  @ApiOperation({ summary: 'Get active tenants for public display (login page)' })
  @ApiResponse({ status: 200, description: 'Returns active tenants with minimal info' })
  async findPublic() {
    const result = await this.tenantService.findAll({ status: TenantStatus.ACTIVE });
    // Return minimal info for login dropdown
    return result.data.map(t => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
    }));
  }

  @Get('by-domain/:domain')
  @Public()
  @ApiOperation({ summary: 'Get tenant by custom domain (for frontend domain lookup)' })
  @ApiResponse({ status: 200, description: 'Returns tenant info for the domain' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async findByDomain(@Param('domain') domain: string) {
    const tenantDomain = await this.domainService.findByDomain(domain);
    const tenant = await this.tenantService.findOne(tenantDomain.tenantId);
    return {
      tenantId: tenant.id,
      slug: tenant.slug,
      name: tenant.name,
      customDomain: domain,
    };
  }

  @Get()
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get all tenants' })
  @ApiResponse({ status: 200, description: 'Returns all tenants' })
  async findAll(
    @Query('status') status?: TenantStatus,
    @Query('tier') tier?: TenantTier,
    @Query('search') search?: string,
  ) {
    return this.tenantService.findAll({ status, tier, search });
  }

  @Get(':id')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant by ID' })
  @ApiResponse({ status: 200, description: 'Returns tenant' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async findOne(@Param('id') id: string) {
    return this.tenantService.findOne(id);
  }

  @Get(':id/public')
  @Public()
  @ApiOperation({ summary: 'Get public tenant configuration (no auth required, for theming)' })
  @ApiResponse({ status: 200, description: 'Returns public tenant config with theme' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async findOnePublic(@Param('id') id: string) {
    const tenant = await this.tenantService.findOne(id);
    let branding = null;
    try {
      branding = await this.tenantService.getBranding(id);
    } catch {
      // Branding might not exist yet, use defaults
    }

    // Get primary custom domain
    const domains = await this.domainService.findByTenantId(id);
    const primaryDomain = domains.find(d => d.isPrimary && !d.isSubdomain);

    return {
      id: tenant.id,
      name: tenant.name,
      slug: tenant.slug,
      status: tenant.status,
      subdomain: tenant.subdomain,
      customDomain: primaryDomain?.domain || null,
      theme: branding ? {
        colors: branding.colors || {},
        typography: branding.typography || {},
        assets: {
          logoUrl: branding.logoUrl || null,
          logoDarkUrl: branding.logoDarkUrl || null,
          faviconUrl: branding.faviconUrl || null,
          bannerUrl: branding.bannerUrl || null,
        },
        borderRadius: branding.layout?.borderRadius || '8px',
      } : null,
      features: tenant.resourceLimits?.features || [],
    };
  }

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Get tenant by slug' })
  @ApiResponse({ status: 200, description: 'Returns tenant' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async findBySlug(@Param('slug') slug: string) {
    return this.tenantService.findBySlug(slug);
  }

  @Get('subdomain/:subdomain')
  @ApiOperation({ summary: 'Get tenant by subdomain' })
  @ApiResponse({ status: 200, description: 'Returns tenant' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async findBySubdomain(@Param('subdomain') subdomain: string) {
    return this.tenantService.findBySubdomain(subdomain);
  }

  @Put(':id')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Update tenant' })
  @ApiResponse({ status: 200, description: 'Tenant updated successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async update(@Param('id') id: string, @Body() updateTenantDto: UpdateTenantDto) {
    return this.tenantService.update(id, updateTenantDto);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:activate:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Activate tenant' })
  @ApiResponse({ status: 200, description: 'Tenant activated successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async activate(@Param('id') id: string) {
    return this.tenantService.activate(id);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:suspend:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Suspend tenant' })
  @ApiResponse({ status: 200, description: 'Tenant suspended successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async suspend(@Param('id') id: string, @Body('reason') reason?: string) {
    return this.tenantService.suspend(id, reason);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(['tenant:delete:global'], true)
  @Roles([DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Delete tenant' })
  @ApiResponse({ status: 204, description: 'Tenant deleted successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async delete(@Param('id') id: string) {
    return this.tenantService.delete(id);
  }

  // ==================== CONFIG ENDPOINTS ====================

  @Get(':id/config')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant configuration' })
  @ApiResponse({ status: 200, description: 'Returns tenant configuration' })
  @ApiResponse({ status: 404, description: 'Tenant or config not found' })
  async getConfig(@Param('id') id: string) {
    const config = await this.tenantService.getConfig(id);
    const tenant = await this.tenantService.findOne(id);

    // Transform to frontend expected format
    return {
      tenantId: id,
      tier: tenant.tier,
      features: {
        customDomains: config.featureFlags.apiAccess,
        whiteLabeling: true,
        apiAccess: config.featureFlags.apiAccess,
        advancedAnalytics: tenant.tier === 'ENTERPRISE' || tenant.tier === 'PROFESSIONAL',
      },
      quotas: {
        maxPlayers: tenant.resourceLimits?.maxPlayers || 1000,
        maxStorageMB: tenant.resourceLimits?.maxStorageMB || 1000,
        maxAdminUsers: tenant.resourceLimits?.maxAdminUsers || 5,
        maxCustomDomains: tenant.resourceLimits?.maxCustomDomains || 1,
        maxApiCallsPerDay: tenant.resourceLimits?.maxApiCallsPerDay || 10000,
      },
      settings: {
        maintenanceMode: config.metadata?.maintenanceMode || false,
        registrationEnabled: config.metadata?.registrationEnabled !== false,
        kycRequired: config.compliance?.kycRequired || false,
      },
      // Include full config for advanced use
      fullConfig: config,
    };
  }

  @Put(':id/config')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Update tenant configuration' })
  @ApiResponse({ status: 200, description: 'Configuration updated successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async updateConfig(@Param('id') id: string, @Body() updateData: any) {
    // Handle frontend format conversion
    if (updateData.settings) {
      updateData.metadata = {
        maintenanceMode: updateData.settings.maintenanceMode,
        registrationEnabled: updateData.settings.registrationEnabled,
      };
      if (updateData.settings.kycRequired !== undefined) {
        updateData.compliance = { kycRequired: updateData.settings.kycRequired };
      }
    }
    if (updateData.features) {
      updateData.featureFlags = {
        apiAccess: updateData.features.apiAccess,
      };
    }

    return this.tenantService.updateConfig(id, updateData);
  }

  // ==================== BRANDING ENDPOINTS ====================

  @Get(':id/branding')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant branding settings' })
  @ApiResponse({ status: 200, description: 'Returns tenant branding' })
  @ApiResponse({ status: 404, description: 'Tenant or branding not found' })
  async getBranding(@Param('id') id: string) {
    const theme = await this.tenantService.getBranding(id);

    // Transform to frontend expected format
    return {
      tenantId: id,
      logo: theme.logoUrl,
      favicon: theme.faviconUrl,
      primaryColor: theme.colors?.primary,
      secondaryColor: theme.colors?.secondary,
      accentColor: theme.colors?.accent,
      backgroundColor: theme.colors?.background,
      textColor: theme.colors?.text,
      fontFamily: theme.typography?.fontFamily,
      borderRadius: theme.layout?.borderRadius,
      customCss: theme.customCss,
      // Include full theme for advanced use
      fullTheme: theme,
    };
  }

  @Put(':id/branding')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Update tenant branding' })
  @ApiResponse({ status: 200, description: 'Branding updated successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async updateBranding(@Param('id') id: string, @Body() updateData: any) {
    // Handle frontend format conversion
    const themeUpdate: any = {};

    if (updateData.logo) themeUpdate.logoUrl = updateData.logo;
    if (updateData.favicon) themeUpdate.faviconUrl = updateData.favicon;
    if (updateData.customCss) themeUpdate.customCss = updateData.customCss;

    // Map colors
    if (updateData.primaryColor || updateData.secondaryColor || updateData.accentColor ||
        updateData.backgroundColor || updateData.textColor) {
      themeUpdate.colors = {};
      if (updateData.primaryColor) themeUpdate.colors.primary = updateData.primaryColor;
      if (updateData.secondaryColor) themeUpdate.colors.secondary = updateData.secondaryColor;
      if (updateData.accentColor) themeUpdate.colors.accent = updateData.accentColor;
      if (updateData.backgroundColor) themeUpdate.colors.background = updateData.backgroundColor;
      if (updateData.textColor) themeUpdate.colors.text = updateData.textColor;
    }

    // Map typography
    if (updateData.fontFamily) {
      themeUpdate.typography = { fontFamily: updateData.fontFamily };
    }

    // Map layout
    if (updateData.borderRadius) {
      themeUpdate.layout = { borderRadius: updateData.borderRadius };
    }

    // Also accept full theme structure
    if (updateData.colors) themeUpdate.colors = { ...themeUpdate.colors, ...updateData.colors };
    if (updateData.typography) themeUpdate.typography = { ...themeUpdate.typography, ...updateData.typography };
    if (updateData.layout) themeUpdate.layout = { ...themeUpdate.layout, ...updateData.layout };

    return this.tenantService.updateBranding(id, themeUpdate);
  }

  @Post(':id/branding/logo')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @UseInterceptors(FileInterceptor('logo'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        logo: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload tenant logo' })
  @ApiResponse({ status: 200, description: 'Logo uploaded successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async uploadLogo(@Param('id') id: string, @UploadedFile() file: Express.Multer.File) {
    // For now, we'll accept a URL in the body as file upload requires storage integration
    // In production, this would upload to blob storage and return the URL
    // Placeholder: return mock URL
    const logoUrl = `https://storage.nexusgames.xyz/tenants/${id}/logo-${Date.now()}.png`;
    return this.tenantService.updateBrandingLogo(id, logoUrl);
  }

  // ==================== CURRENCIES ENDPOINTS ====================

  @Get(':id/currencies')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant currency configurations' })
  @ApiResponse({ status: 200, description: 'Returns tenant currencies' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async getCurrencies(@Param('id') id: string) {
    return this.tenantService.getCurrencies(id);
  }

  @Put(':id/currencies')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Update tenant currencies' })
  @ApiResponse({ status: 200, description: 'Currencies updated successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async updateCurrencies(@Param('id') id: string, @Body() body: { currencies: any[] }) {
    return this.tenantService.updateCurrencies(id, body.currencies);
  }

  // ==================== DOMAIN ENDPOINTS ====================

  @Get(':id/domains')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get tenant domains' })
  @ApiResponse({ status: 200, description: 'Returns tenant domains' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async getDomains(@Param('id') id: string) {
    return this.domainService.findByTenantId(id);
  }

  @Post(':id/domains')
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Add domain to tenant' })
  @ApiResponse({ status: 201, description: 'Domain added successfully' })
  @ApiResponse({ status: 409, description: 'Domain already exists' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async addDomain(
    @Param('id') id: string,
    @Body() body: { domain: string; isPrimary?: boolean },
  ) {
    return this.domainService.create(id, body.domain, body.isPrimary);
  }

  @Get(':id/domains/:domainId')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @ApiOperation({ summary: 'Get domain by ID' })
  @ApiResponse({ status: 200, description: 'Returns domain' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async getDomain(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.findOne(domainId);
  }

  @Post(':id/domains/:domainId/verify')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Verify domain DNS records' })
  @ApiResponse({ status: 200, description: 'DNS verification result' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async verifyDomain(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.verifyDns(domainId);
  }

  @Post(':id/domains/:domainId/ssl')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Provision SSL certificate for domain' })
  @ApiResponse({ status: 200, description: 'SSL provisioning started' })
  @ApiResponse({ status: 400, description: 'Domain not verified' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async provisionSsl(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.provisionSsl(domainId);
  }

  @Post(':id/domains/:domainId/ssl/renew')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Renew SSL certificate for domain' })
  @ApiResponse({ status: 200, description: 'SSL renewal started' })
  @ApiResponse({ status: 400, description: 'Cannot renew SSL for this domain' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async renewSsl(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.renewSsl(domainId);
  }

  @Post(':id/domains/:domainId/primary')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Set domain as primary' })
  @ApiResponse({ status: 200, description: 'Domain set as primary' })
  @ApiResponse({ status: 400, description: 'Domain must be verified first' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async setPrimaryDomain(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.setPrimary(domainId);
  }

  @Delete(':id/domains/:domainId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(['tenant:update:global', 'tenant:update:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Remove domain from tenant' })
  @ApiResponse({ status: 204, description: 'Domain removed successfully' })
  @ApiResponse({ status: 400, description: 'Cannot delete primary domain' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async deleteDomain(@Param('id') id: string, @Param('domainId') domainId: string) {
    return this.domainService.delete(domainId);
  }

  // ==================== WEBHOOK ENDPOINTS ====================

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

  // ==================== BATCH OPERATIONS ====================

  @Post('batch/activate')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:activate:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch activate multiple tenants' })
  @ApiResponse({ status: 200, description: 'Tenants activated' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchActivate(@Body() body: { tenantIds: string[] }) {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.activate(id))
    );

    return {
      success: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
      details: results.map((r, i) => ({
        tenantId: body.tenantIds[i],
        status: r.status,
        error: r.status === 'rejected' ? (r as PromiseRejectedResult).reason?.message : undefined,
      })),
    };
  }

  @Post('batch/suspend')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:suspend:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch suspend multiple tenants' })
  @ApiResponse({ status: 200, description: 'Tenants suspended' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchSuspend(@Body() body: { tenantIds: string[]; reason?: string }) {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.suspend(id, body.reason))
    );

    return {
      success: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
      details: results.map((r, i) => ({
        tenantId: body.tenantIds[i],
        status: r.status,
        error: r.status === 'rejected' ? (r as PromiseRejectedResult).reason?.message : undefined,
      })),
    };
  }

  @Post('batch/upgrade')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:upgrade:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Batch upgrade multiple tenants to a tier' })
  @ApiResponse({ status: 200, description: 'Tenants upgraded' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async batchUpgrade(@Body() body: { tenantIds: string[]; tier: TenantTier }) {
    const results = await Promise.allSettled(
      body.tenantIds.map((id) => this.tenantService.update(id, { tier: body.tier }))
    );

    return {
      success: results.filter((r) => r.status === 'fulfilled').length,
      failed: results.filter((r) => r.status === 'rejected').length,
      details: results.map((r, i) => ({
        tenantId: body.tenantIds[i],
        status: r.status,
        error: r.status === 'rejected' ? (r as PromiseRejectedResult).reason?.message : undefined,
      })),
    };
  }

  @Post('batch/export')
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
      // Simple CSV format
      const headers = ['id', 'name', 'slug', 'subdomain', 'tier', 'status', 'createdAt'];
      const rows = tenants.map((t) =>
        [t.id, t.name, t.slug, t.subdomain, t.tier, t.status, t.createdAt].join(',')
      );
      return {
        format: 'csv',
        data: [headers.join(','), ...rows].join('\n'),
      };
    }

    return {
      format: 'json',
      data: tenants,
      count: tenants.length,
      exportedAt: new Date().toISOString(),
    };
  }
}
