import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { TenantProviderService } from '../services/tenant-provider.service';
import { EnableProviderDto, UpdateProviderConfigDto, ProviderFiltersDto, PaymentMethodOptionsDto } from '../dto/tenant-provider.dto';
import { BulkEnableProvidersDto } from '../dto/bulk-enable-providers.dto';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '@common/guards/roles.guard';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email: string;
    type?: string;
    tenantId?: string;
    roles?: string[];
  };
}

@ApiTags('tenant-providers')
@Controller('tenant-providers')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TenantProviderController {
  private readonly logger = new Logger(TenantProviderController.name);

  constructor(private readonly tenantProviderService: TenantProviderService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    // Super admins can use X-Tenant-Id header to manage any tenant's providers
    const headerTenantId = (req as any).headers?.['x-tenant-id'] as string;
    const isSuperAdmin = req.user?.roles?.includes('super_admin') || req.user?.tenantId === 'default';

    if (isSuperAdmin && headerTenantId) {
      return headerTenantId;
    }

    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Get()
  @Roles('admin', 'finance', 'operator')
  @ApiOperation({ summary: 'Get all configured providers for tenant' })
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Req() req: AuthenticatedRequest,
    @Query() filters: ProviderFiltersDto,
  ) {
    const tenantId = this.getTenantId(req);
    const providers = await this.tenantProviderService.findAll(tenantId, filters);

    return {
      success: true,
      data: providers.map((p) => ({
        ...p,
        credentials: undefined, // Never expose credentials
      })),
    };
  }

  @Get('active')
  @ApiOperation({ summary: 'Get active payment providers for players' })
  @HttpCode(HttpStatus.OK)
  async getActiveProviders(
    @Req() req: AuthenticatedRequest,
    @Query() options: PaymentMethodOptionsDto,
  ) {
    const tenantId = this.getTenantId(req);
    const providers = await this.tenantProviderService.getActiveProviders(tenantId, {
      currency: options.currency,
      country: options.country,
    });

    return {
      success: true,
      data: providers,
    };
  }

  @Get('default')
  @ApiOperation({ summary: 'Get default provider for tenant' })
  @HttpCode(HttpStatus.OK)
  async getDefaultProvider(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.getDefaultProvider(tenantId);

    return {
      success: true,
      data: provider
        ? { ...provider, credentials: undefined }
        : null,
    };
  }

  @Post('bulk')
  @Roles('admin')
  @ApiOperation({ summary: 'Bulk enable and configure payment providers for tenant' })
  @HttpCode(HttpStatus.CREATED)
  async bulkEnableProviders(
    @Req() req: AuthenticatedRequest,
    @Body() dto: BulkEnableProvidersDto,
  ) {
    const tenantId = this.getTenantId(req);
    const providers = await this.tenantProviderService.bulkEnableProviders(tenantId, dto.providers);

    this.logger.log(`Bulk enabled ${providers.length} providers for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: `${providers.length} providers configured`,
      data: providers.map((p) => ({ ...p, credentials: undefined })),
    };
  }

  @Get(':providerId')
  @Roles('admin', 'finance')
  @ApiOperation({ summary: 'Get tenant provider configuration' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.findOne(tenantId, providerId);

    return {
      success: true,
      data: {
        ...provider,
        credentials: provider.credentials ? { configured: true } : null,
        mergedConfig: this.tenantProviderService.getMergedConfig(provider),
      },
    };
  }

  @Post(':providerId/enable')
  @Roles('admin')
  @ApiOperation({ summary: 'Enable a payment provider for tenant' })
  @ApiParam({ name: 'providerId', description: 'Provider ID from global catalog' })
  @HttpCode(HttpStatus.CREATED)
  async enableProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
    @Body() config: EnableProviderDto,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.enableProvider(tenantId, providerId, config);

    this.logger.log(`Provider ${providerId} enabled for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider enabled successfully',
      data: {
        ...provider,
        credentials: provider.credentials ? { configured: true } : null,
      },
    };
  }

  @Patch(':providerId')
  @Roles('admin')
  @ApiOperation({ summary: 'Update provider configuration' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async updateConfig(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
    @Body() updates: UpdateProviderConfigDto,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.updateConfig(tenantId, providerId, updates);

    this.logger.log(`Provider ${providerId} config updated for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider configuration updated',
      data: {
        ...provider,
        credentials: provider.credentials ? { configured: true } : null,
      },
    };
  }

  @Post(':providerId/disable')
  @Roles('admin')
  @ApiOperation({ summary: 'Disable a payment provider' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async disableProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.disableProvider(tenantId, providerId);

    this.logger.log(`Provider ${providerId} disabled for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider disabled',
      data: {
        id: provider.id,
        providerId: provider.providerId,
        status: provider.status,
      },
    };
  }

  @Post(':providerId/activate')
  @Roles('admin')
  @ApiOperation({ summary: 'Re-activate a disabled provider' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async activateProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.activateProvider(tenantId, providerId);

    this.logger.log(`Provider ${providerId} activated for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider activated',
      data: {
        id: provider.id,
        providerId: provider.providerId,
        status: provider.status,
      },
    };
  }

  @Post(':providerId/set-default')
  @Roles('admin')
  @ApiOperation({ summary: 'Set provider as default for tenant' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async setDefaultProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    const provider = await this.tenantProviderService.setDefaultProvider(tenantId, providerId);

    this.logger.log(`Provider ${providerId} set as default for tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider set as default',
      data: {
        id: provider.id,
        providerId: provider.providerId,
        isDefault: provider.isDefault,
      },
    };
  }

  @Delete(':providerId')
  @Roles('admin')
  @ApiOperation({ summary: 'Remove provider configuration from tenant' })
  @ApiParam({ name: 'providerId', description: 'Provider ID' })
  @HttpCode(HttpStatus.OK)
  async removeProvider(
    @Req() req: AuthenticatedRequest,
    @Param('providerId') providerId: string,
  ) {
    const tenantId = this.getTenantId(req);
    await this.tenantProviderService.removeProvider(tenantId, providerId);

    this.logger.log(`Provider ${providerId} removed from tenant ${tenantId} by ${req.user?.email}`);

    return {
      success: true,
      message: 'Provider configuration removed',
    };
  }
}
