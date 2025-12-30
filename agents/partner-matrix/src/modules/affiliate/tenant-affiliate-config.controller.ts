import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Req,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiParam,
  ApiResponse,
} from '@nestjs/swagger';
import { TenantAffiliateConfigService } from './tenant-affiliate-config.service';
import {
  CreateTenantAffiliateConfigDto,
  UpdateTenantAffiliateConfigDto,
  TenantAffiliateConfigResponseDto,
} from './dto/tenant-affiliate-config.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email: string;
    type?: string;
    tenantId?: string;
    roles?: string[];
  };
}

@ApiTags('tenant-affiliate-config')
@Controller('tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class TenantAffiliateConfigController {
  constructor(
    private readonly tenantAffiliateConfigService: TenantAffiliateConfigService,
  ) {}

  /**
   * Validate that the user has access to the specified tenant
   */
  private validateTenantAccess(req: AuthenticatedRequest, tenantId: string): void {
    const userTenantId = req.user?.tenantId;
    const userRoles = req.user?.roles || [];

    // Super admins can access any tenant
    const isSuperAdmin =
      userRoles.includes('SUPER_ADMIN') || userRoles.includes('super_admin');
    if (isSuperAdmin) {
      return;
    }

    // Regular users can only access their own tenant
    if (userTenantId !== tenantId) {
      throw new BadRequestException('Access denied: cannot access other tenant configurations');
    }
  }

  @Post(':tenantId/affiliate-config')
  @Roles('admin', 'operator', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Create affiliate configuration for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant identifier' })
  @ApiResponse({ status: 201, type: TenantAffiliateConfigResponseDto })
  @ApiResponse({ status: 409, description: 'Configuration already exists' })
  create(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() dto: CreateTenantAffiliateConfigDto,
  ) {
    this.validateTenantAccess(req, tenantId);
    return this.tenantAffiliateConfigService.create(tenantId, dto);
  }

  @Get(':tenantId/affiliate-config')
  @Roles('admin', 'operator', 'support', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Get affiliate configuration for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant identifier' })
  @ApiResponse({ status: 200, type: TenantAffiliateConfigResponseDto })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  findByTenantId(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
  ) {
    this.validateTenantAccess(req, tenantId);
    return this.tenantAffiliateConfigService.findByTenantId(tenantId);
  }

  @Put(':tenantId/affiliate-config')
  @Roles('admin', 'operator', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Update affiliate configuration for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant identifier' })
  @ApiResponse({ status: 200, type: TenantAffiliateConfigResponseDto })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() dto: UpdateTenantAffiliateConfigDto,
  ) {
    this.validateTenantAccess(req, tenantId);
    return this.tenantAffiliateConfigService.update(tenantId, dto);
  }

  @Delete(':tenantId/affiliate-config')
  @Roles('admin', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'Delete affiliate configuration for a tenant' })
  @ApiParam({ name: 'tenantId', description: 'Tenant identifier' })
  @ApiResponse({ status: 200, description: 'Configuration deleted successfully' })
  @ApiResponse({ status: 404, description: 'Configuration not found' })
  delete(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
  ) {
    this.validateTenantAccess(req, tenantId);
    return this.tenantAffiliateConfigService.delete(tenantId);
  }
}
