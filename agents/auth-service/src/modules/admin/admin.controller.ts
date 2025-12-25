import {
  Controller,
  Post,
  Get,
  Put,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { AdminService, CreateAdminDto, UpdateAdminDto } from './admin.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Admin Management')
@Controller('auth/admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  /**
   * Create a new admin user
   * - SUPER_ADMIN can create any admin type for any tenant
   * - TENANT_ADMIN can create other tenant admins for their own tenant only
   */
  @Post('users')
  @Roles('super_admin', 'tenant_admin')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create new admin user' })
  async createAdmin(
    @Body() dto: CreateAdminDto,
    @CurrentUser() user: any,
  ) {
    return this.adminService.createAdmin(
      dto,
      user.sub,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * List all admin users
   * - SUPER_ADMIN sees all admins across all tenants
   * - TENANT_ADMIN sees only their tenant's admins
   */
  @Get('users')
  @Roles('super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'List admin users' })
  @ApiQuery({ name: 'tenantId', required: false, description: 'Filter by tenant (super_admin only)' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive', 'suspended'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async listAdmins(
    @Query('tenantId') tenantId: string,
    @Query('status') status: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @CurrentUser() user?: any,
  ) {
    return this.adminService.listAdmins(
      { tenantId, status: status as any },
      this.extractRole(user),
      user.tenantId || 'default',
      page ? Number(page) : 1,
      limit ? Number(limit) : 50,
    );
  }

  /**
   * Get admin user by ID
   */
  @Get('users/:id')
  @Roles('super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'Get admin user by ID' })
  async getAdmin(
    @Param('id') adminId: string,
    @CurrentUser() user: any,
  ) {
    return this.adminService.getAdmin(
      adminId,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * Update admin user
   */
  @Put('users/:id')
  @Roles('super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'Update admin user (full update)' })
  async updateAdmin(
    @Param('id') adminId: string,
    @Body() dto: UpdateAdminDto,
    @CurrentUser() user: any,
  ) {
    return this.adminService.updateAdmin(
      adminId,
      dto,
      user.sub,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * Patch admin user
   */
  @Patch('users/:id')
  @Roles('super_admin', 'tenant_admin')
  @ApiOperation({ summary: 'Update admin user (partial update)' })
  async patchAdmin(
    @Param('id') adminId: string,
    @Body() dto: UpdateAdminDto,
    @CurrentUser() user: any,
  ) {
    return this.adminService.updateAdmin(
      adminId,
      dto,
      user.sub,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * Reset admin password
   */
  @Post('users/:id/reset-password')
  @Roles('super_admin', 'tenant_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset admin user password' })
  async resetPassword(
    @Param('id') adminId: string,
    @Body('newPassword') newPassword: string,
    @CurrentUser() user: any,
  ) {
    return this.adminService.resetAdminPassword(
      adminId,
      newPassword,
      user.sub,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * Deactivate admin user
   */
  @Delete('users/:id')
  @Roles('super_admin', 'tenant_admin')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate admin user' })
  async deactivateAdmin(
    @Param('id') adminId: string,
    @CurrentUser() user: any,
  ) {
    return this.adminService.deactivateAdmin(
      adminId,
      user.sub,
      this.extractRole(user),
      user.tenantId || 'default',
    );
  }

  /**
   * Extract the highest role from user JWT
   */
  private extractRole(user: any): string {
    // Check type first
    if (user.type === 'admin' || user.type === 'ADMIN') {
      // Check roles array for super_admin
      if (user.roles?.includes('super_admin') || user.roles?.includes('SUPER_ADMIN')) {
        return 'SUPER_ADMIN';
      }
      if (user.roles?.includes('tenant_admin') || user.roles?.includes('TENANT_ADMIN')) {
        return 'TENANT_ADMIN';
      }
      return 'ADMIN';
    }

    // Fallback to roles array
    if (user.roles?.includes('super_admin') || user.roles?.includes('SUPER_ADMIN')) {
      return 'SUPER_ADMIN';
    }
    if (user.roles?.includes('tenant_admin') || user.roles?.includes('TENANT_ADMIN')) {
      return 'TENANT_ADMIN';
    }

    return user.type || 'player';
  }
}
