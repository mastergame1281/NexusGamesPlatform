import { Controller, Get, Post, Put, Delete, Query, Param, Body, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from '@nestjs/swagger';
import { Request } from 'express';
import { DashboardService, DashboardStats } from './dashboard.service';
import { AdminService } from './admin.service';
import { ServiceAuthGuard } from '../auth/guards/service-auth.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesCentralizedGuard } from '../../common/guards/roles-centralized.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  WalletQueryDto,
  AdjustWalletDto,
  PlayerSearchDto,
  DailySettlementQueryDto,
  ListAdminUsersDto,
  CreateAdminUserDto,
  UpdateAdminUserDto,
  AuditLogQueryDto,
  ReportsQueryDto,
  WithdrawalsQueryDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly adminService: AdminService,
  ) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  private getServiceTenantId(req: Request): string {
    const user = (req as any).user;
    if (user?.isInternalService) {
      const headerTenantId = req.headers['x-tenant-id'] as string;
      if (headerTenantId && headerTenantId !== 'system') {
        return headerTenantId;
      }
      throw new ForbiddenException('Tenant context is required (x-tenant-id header missing)');
    }
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  @Get('dashboard')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get dashboard statistics' })
  async getDashboardStats(@Req() req: Request): Promise<DashboardStats> {
    const tenantId = this.getTenantId(req);
    return this.dashboardService.getDashboardStats(tenantId);
  }

  @Get('dashboard/stats')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get dashboard statistics (alias)' })
  async getDashboardStatsAlias(@Req() req: Request): Promise<DashboardStats> {
    const tenantId = this.getTenantId(req);
    return this.dashboardService.getDashboardStats(tenantId);
  }

  // ============================================
  // Admin User Management Endpoints
  // ============================================

  @Get('users')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List admin users with filters' })
  @ApiResponse({ status: 200, description: 'Paginated admin user list' })
  async listAdminUsers(@Query() query: ListAdminUsersDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.listAdminUsers(query);
  }

  @Get('users/:id')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get admin user by ID' })
  @ApiResponse({ status: 200, description: 'Admin user details' })
  async getAdminUser(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getAdminUser(id, tenantId);
  }

  @Post('users')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create new admin user' })
  @ApiResponse({ status: 201, description: 'Admin user created' })
  async createAdminUser(@Body() dto: CreateAdminUserDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    const createdBy = (req as any).user?.id || (req as any).user?.sub;
    dto.tenantId = tenantId;
    return this.adminService.createAdminUser(dto, createdBy);
  }

  @Put('users/:id')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update admin user' })
  @ApiResponse({ status: 200, description: 'Admin user updated' })
  async updateAdminUser(
    @Param('id') id: string,
    @Body() dto: UpdateAdminUserDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getTenantId(req);
    const updatedBy = (req as any).user?.id || (req as any).user?.sub;
    return this.adminService.updateAdminUser(id, dto, updatedBy, tenantId);
  }

  @Delete('users/:id')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete admin user' })
  @ApiResponse({ status: 200, description: 'Admin user deleted' })
  async deleteAdminUser(@Param('id') id: string, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    const deletedBy = (req as any).user?.id || (req as any).user?.sub;
    return this.adminService.deleteAdminUser(id, deletedBy, tenantId);
  }

  // ============================================
  // Audit Log Endpoints
  // ============================================

  @Get('audit-logs')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get audit logs with filters' })
  @ApiResponse({ status: 200, description: 'Paginated audit log list' })
  async getAuditLogs(@Query() query: AuditLogQueryDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.getAuditLogs(query);
  }

  // ============================================
  // Wallet Admin Endpoints
  // ============================================

  @Get('wallets')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all wallets with filters (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated wallet list' })
  async getWallets(@Query() query: WalletQueryDto, @Req() req: Request) {
    const tenantId = this.getServiceTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.getWallets(query);
  }

  @Post('wallets/:id/adjust')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Manually adjust wallet balance (admin)' })
  @ApiResponse({ status: 200, description: 'Wallet adjusted successfully' })
  async adjustWallet(
    @Param('id') id: string,
    @Body() dto: AdjustWalletDto,
    @Req() req: Request,
  ) {
    const tenantId = this.getServiceTenantId(req);
    return this.adminService.adjustWallet(id, dto, tenantId);
  }

  // ============================================
  // Player Admin Endpoints
  // ============================================

  @Get('players/search')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Search players with filters (admin)' })
  @ApiResponse({ status: 200, description: 'Paginated player list' })
  async searchPlayers(@Query() query: PlayerSearchDto, @Req() req: Request) {
    const user = (req as any).user;
    const userTenantId = user?.tenantId;

    // Check for super admin using complete pattern (roles array + single role)
    const isSuperAdmin =
      (Array.isArray(user?.roles) && (user.roles.includes('super_admin') || user.roles.includes('SUPER_ADMIN'))) ||
      user?.role === 'super_admin' || user?.role === 'SUPER_ADMIN';

    // Allow internal service calls to bypass tenant filtering
    const isInternalService = user?.isInternalService === true;

    if (!isSuperAdmin && !isInternalService) {
      // Non-super admins must have a tenantId
      if (!userTenantId) {
        throw new ForbiddenException('Tenant context required for this operation');
      }
      // Force tenant filter - cannot be overridden by query params
      query.tenantId = userTenantId;
    }

    return this.adminService.searchPlayers(query);
  }

  // ============================================
  // Reporting Endpoints
  // ============================================

  @Get('reports')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get general reports (revenue, registrations, countries)' })
  @ApiResponse({ status: 200, description: 'Report data based on type and date range' })
  async getReports(@Query() query: ReportsQueryDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.getReports(query);
  }

  @Get('reports/daily-settlement')
  @UseGuards(ServiceAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get daily settlement report' })
  @ApiResponse({ status: 200, description: 'Daily settlement report with deposits, withdrawals, GGR' })
  async getDailySettlement(@Query() query: DailySettlementQueryDto, @Req() req: Request) {
    const tenantId = this.getServiceTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.getDailySettlement(query);
  }

  // ============================================
  // Withdrawals Management Endpoints
  // ============================================

  @Get('withdrawals/pending')
  @UseGuards(JwtAuthGuard, RolesCentralizedGuard)
  @Roles('admin', 'ADMIN', 'super_admin', 'SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get pending withdrawals for admin approval' })
  @ApiResponse({ status: 200, description: 'Paginated list of pending withdrawals' })
  async getPendingWithdrawals(@Query() query: WithdrawalsQueryDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    query.tenantId = tenantId;
    return this.adminService.getPendingWithdrawals(query);
  }
}
