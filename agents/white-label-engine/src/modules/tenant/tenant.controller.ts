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
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { TenantService } from './tenant.service';
import { DomainService } from './domain.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { TenantStatus, TenantTier } from './entities/tenant.entity';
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
  ) {}

  // ==================== CORE TENANT CRUD ====================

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
    return result.data.map(t => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
    }));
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
    const themeUpdate: any = {};

    if (updateData.logo) themeUpdate.logoUrl = updateData.logo;
    if (updateData.favicon) themeUpdate.faviconUrl = updateData.favicon;
    if (updateData.customCss) themeUpdate.customCss = updateData.customCss;

    if (updateData.primaryColor || updateData.secondaryColor || updateData.accentColor ||
        updateData.backgroundColor || updateData.textColor) {
      themeUpdate.colors = {};
      if (updateData.primaryColor) themeUpdate.colors.primary = updateData.primaryColor;
      if (updateData.secondaryColor) themeUpdate.colors.secondary = updateData.secondaryColor;
      if (updateData.accentColor) themeUpdate.colors.accent = updateData.accentColor;
      if (updateData.backgroundColor) themeUpdate.colors.background = updateData.backgroundColor;
      if (updateData.textColor) themeUpdate.colors.text = updateData.textColor;
    }

    if (updateData.fontFamily) {
      themeUpdate.typography = { fontFamily: updateData.fontFamily };
    }

    if (updateData.borderRadius) {
      themeUpdate.layout = { borderRadius: updateData.borderRadius };
    }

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

  // ==================== TIER & USAGE ENDPOINTS ====================

  @Post(':id/upgrade')
  @HttpCode(HttpStatus.OK)
  @Permissions(['tenant:upgrade:global'], true)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN])
  @ApiOperation({ summary: 'Upgrade tenant tier' })
  @ApiResponse({ status: 200, description: 'Tenant tier upgraded successfully' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  @ApiResponse({ status: 403, description: 'Forbidden - insufficient permissions' })
  async upgradeTier(
    @Param('id') id: string,
    @Body() dto: { tier: string },
  ) {
    return this.tenantService.upgradeTier(id, dto.tier);
  }

  @Get(':id/usage')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Get tenant usage statistics' })
  @ApiResponse({ status: 200, description: 'Returns tenant usage statistics' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async getUsage(
    @Param('id') id: string,
    @Query('period') period?: string,
  ) {
    return this.tenantService.getUsageStats(id, period);
  }

  @Get(':id/invoices')
  @Permissions(['tenant:read:global', 'tenant:read:tenant'], false)
  @Roles([DEFAULT_ROLES.ADMIN, DEFAULT_ROLES.SUPER_ADMIN, DEFAULT_ROLES.TENANT_ADMIN], true)
  @ApiOperation({ summary: 'Get tenant invoices' })
  @ApiResponse({ status: 200, description: 'Returns tenant invoices' })
  @ApiResponse({ status: 404, description: 'Tenant not found' })
  async getInvoices(@Param('id') id: string) {
    return this.tenantService.getInvoices(id);
  }
}
