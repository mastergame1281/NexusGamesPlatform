import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { RoleService, CreateRoleDto, UpdateRoleDto } from './role.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AVAILABLE_PERMISSIONS } from './entities/admin-role.entity';

@ApiTags('Role Management')
@Controller('roles')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class RoleController {
  constructor(private readonly roleService: RoleService) {}

  @Post()
  @Roles('super_admin', 'tenant_admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new role' })
  async createRole(@Body() dto: CreateRoleDto, @CurrentUser() user: any) {
    const isSuperAdmin = this.isSuperAdmin(user);
    return this.roleService.createRole(
      dto,
      user.sub,
      user.tenantId || 'default',
      isSuperAdmin,
    );
  }

  @Get()
  @Roles('super_admin', 'tenant_admin', 'admin')
  @ApiOperation({ summary: 'List all roles' })
  @ApiQuery({ name: 'tenantId', required: false })
  async getRoles(
    @Query('tenantId') tenantId: string,
    @CurrentUser() user: any,
  ) {
    const isSuperAdmin = this.isSuperAdmin(user);
    const effectiveTenantId = isSuperAdmin && tenantId ? tenantId : user.tenantId || 'default';
    return this.roleService.getRoles(effectiveTenantId, isSuperAdmin);
  }

  @Get('permissions')
  @Roles('super_admin', 'tenant_admin', 'admin')
  @ApiOperation({ summary: 'Get all available permissions' })
  async getAvailablePermissions() {
    return {
      permissions: AVAILABLE_PERMISSIONS,
      format: 'resource:action or resource:action1,action2',
      wildcards: ['*:*', 'resource:*'],
    };
  }

  @Get(':id')
  @Roles('super_admin', 'tenant_admin', 'admin')
  @ApiOperation({ summary: 'Get role by ID' })
  async getRole(@Param('id') roleId: string) {
    return this.roleService.getRole(roleId);
  }

  @Put(':id')
  @Roles('super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'Update a role' })
  async updateRole(
    @Param('id') roleId: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: any,
  ) {
    const isSuperAdmin = this.isSuperAdmin(user);
    return this.roleService.updateRole(
      roleId,
      dto,
      user.sub,
      user.tenantId || 'default',
      isSuperAdmin,
    );
  }

  @Delete(':id')
  @Roles('super_admin', 'tenant_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a role' })
  async deleteRole(@Param('id') roleId: string, @CurrentUser() user: any) {
    const isSuperAdmin = this.isSuperAdmin(user);
    return this.roleService.deleteRole(
      roleId,
      user.sub,
      user.tenantId || 'default',
      isSuperAdmin,
    );
  }

  @Post('check-permission')
  @Roles('super_admin', 'tenant_admin', 'admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check if user has specific permission' })
  async checkPermission(
    @Body() body: { permission: string },
    @CurrentUser() user: any,
  ) {
    const userPermissions = user.permissions || [];
    const hasPermission = this.roleService.hasPermission(
      userPermissions,
      body.permission,
    );
    return { hasPermission, permission: body.permission };
  }

  private isSuperAdmin(user: any): boolean {
    return (
      user.roles?.includes('super_admin') ||
      user.roles?.includes('SUPER_ADMIN') ||
      user.type === 'super_admin'
    );
  }
}
