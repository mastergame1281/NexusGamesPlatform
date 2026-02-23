import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  NotFoundException,
  BadRequestException,
  Req,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard, Roles } from '../auth/guards/roles.guard';
import {
  AffiliateFiltersDto,
  CommissionFiltersDto,
  FraudFiltersDto,
  SuspendDto,
  ApproveCommissionsDto,
  CreateAffiliateDto,
  UpdateAffiliateDto,
} from './dto/admin.dto';

interface AuthenticatedRequest extends Request {
  user?: {
    sub: string;
    email: string;
    type?: string;
    tenantId?: string;
    roles?: string[];
  };
}

@Controller('admin')
@ApiTags('Admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('MASTER_AGENT', 'ADMIN')
@ApiBearerAuth()
export class AdminController {
  constructor(private adminService: AdminService) {}

  private getTenantId(req: AuthenticatedRequest): string {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      throw new BadRequestException('Tenant context required');
    }
    return tenantId;
  }

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard statistics' })
  @ApiResponse({ status: 200, description: 'Dashboard statistics retrieved' })
  async getDashboard(@Req() req: AuthenticatedRequest) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getDashboardStats(tenantId);
  }

  @Get('affiliates')
  @ApiOperation({ summary: 'Get all affiliates with filters' })
  @ApiResponse({ status: 200, description: 'Affiliates list retrieved' })
  async getAffiliates(@Req() req: AuthenticatedRequest, @Query() filters: AffiliateFiltersDto) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getAffiliates(tenantId, filters);
  }

  @Get('affiliates/:id')
  @ApiOperation({ summary: 'Get affiliate by ID' })
  @ApiResponse({ status: 200, description: 'Affiliate details retrieved' })
  @ApiResponse({ status: 404, description: 'Affiliate not found' })
  async getAffiliate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    const affiliate = await this.adminService.getAffiliateById(tenantId, id);
    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }
    return affiliate;
  }

  @Post('affiliates/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve/activate an affiliate' })
  @ApiResponse({ status: 200, description: 'Affiliate approved' })
  async approveAffiliate(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const tenantId = this.getTenantId(req);
    return this.adminService.activateAffiliate(tenantId, id);
  }

  @Post('affiliates/:id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an affiliate' })
  @ApiResponse({ status: 200, description: 'Affiliate suspended' })
  async suspendAffiliate(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: SuspendDto) {
    const tenantId = this.getTenantId(req);
    return this.adminService.suspendAffiliate(tenantId, id, dto.reason);
  }

  @Get('commissions')
  @ApiOperation({ summary: 'Get commissions with filters' })
  @ApiResponse({ status: 200, description: 'Commissions list retrieved' })
  async getCommissions(@Req() req: AuthenticatedRequest, @Query() filters: CommissionFiltersDto) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getCommissions(tenantId, filters);
  }

  @Post('commissions/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve multiple commissions' })
  @ApiResponse({ status: 200, description: 'Commissions approved' })
  async approveCommissions(@Req() req: AuthenticatedRequest, @Body() dto: ApproveCommissionsDto) {
    const tenantId = this.getTenantId(req);
    return this.adminService.approveCommissions(tenantId, dto.commissionIds);
  }

  @Get('fraud/alerts')
  @ApiOperation({ summary: 'Get fraud alerts' })
  @ApiResponse({ status: 200, description: 'Fraud alerts retrieved' })
  async getFraudAlerts(@Req() req: AuthenticatedRequest, @Query() filters: FraudFiltersDto) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getFraudAlerts(tenantId, filters);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Get audit logs' })
  @ApiResponse({ status: 200, description: 'Audit logs retrieved' })
  async getAuditLogs(
    @Req() req: AuthenticatedRequest,
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: number,
  ) {
    const tenantId = this.getTenantId(req);
    return this.adminService.getAuditLogs(tenantId, {
      entityType,
      entityId,
      action,
      limit,
    });
  }
}
