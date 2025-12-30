import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { DomainService } from '../domain.service';
import { PortalType } from '../entities/tenant-domain.entity';
import { Roles } from '../../../common/guards/roles.guard';
import { Permissions } from '../../../common/guards/permissions.guard';
import { Public } from '../../../common/decorators/public.decorator';
import { DEFAULT_ROLES } from '../../../common/auth-utils';

@ApiTags('Tenant Domains')
@Controller('tenants')
@ApiBearerAuth()
export class TenantDomainController {
  constructor(private readonly domainService: DomainService) {}

  @Get('by-domain/:domain')
  @Public()
  @ApiOperation({ summary: 'Get tenant by custom domain (for frontend domain lookup)' })
  @ApiResponse({ status: 200, description: 'Returns tenant info for the domain' })
  @ApiResponse({ status: 404, description: 'Domain not found' })
  async findByDomain(@Param('domain') domain: string) {
    const tenantDomain = await this.domainService.findByDomain(domain);
    return {
      tenantId: tenantDomain.tenantId,
      customDomain: domain,
    };
  }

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
    @Body() body: { domain: string; isPrimary?: boolean; portalType?: PortalType },
  ) {
    return this.domainService.create(id, body.domain, body.isPrimary, body.portalType);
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
}
