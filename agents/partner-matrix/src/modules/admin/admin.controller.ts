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

@Controller('admin')
@ApiTags('Admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('MASTER_AGENT', 'ADMIN')
@ApiBearerAuth()
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get admin dashboard statistics' })
  @ApiResponse({ status: 200, description: 'Dashboard statistics retrieved' })
  async getDashboard() {
    return this.adminService.getDashboardStats();
  }

  @Get('affiliates')
  @ApiOperation({ summary: 'Get all affiliates with filters' })
  @ApiResponse({ status: 200, description: 'Affiliates list retrieved' })
  async getAffiliates(@Query() filters: AffiliateFiltersDto) {
    return this.adminService.getAffiliates(filters);
  }

  @Get('affiliates/:id')
  @ApiOperation({ summary: 'Get affiliate by ID' })
  @ApiResponse({ status: 200, description: 'Affiliate details retrieved' })
  @ApiResponse({ status: 404, description: 'Affiliate not found' })
  async getAffiliate(@Param('id') id: string) {
    const affiliate = await this.adminService.getAffiliateById(id);
    if (!affiliate) {
      throw new NotFoundException('Affiliate not found');
    }
    return affiliate;
  }

  @Post('affiliates/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve/activate an affiliate' })
  @ApiResponse({ status: 200, description: 'Affiliate approved' })
  async approveAffiliate(@Param('id') id: string) {
    return this.adminService.activateAffiliate(id);
  }

  @Post('affiliates/:id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Suspend an affiliate' })
  @ApiResponse({ status: 200, description: 'Affiliate suspended' })
  async suspendAffiliate(@Param('id') id: string, @Body() dto: SuspendDto) {
    return this.adminService.suspendAffiliate(id, dto.reason);
  }

  @Get('commissions')
  @ApiOperation({ summary: 'Get commissions with filters' })
  @ApiResponse({ status: 200, description: 'Commissions list retrieved' })
  async getCommissions(@Query() filters: CommissionFiltersDto) {
    return this.adminService.getCommissions(filters);
  }

  @Post('commissions/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve multiple commissions' })
  @ApiResponse({ status: 200, description: 'Commissions approved' })
  async approveCommissions(@Body() dto: ApproveCommissionsDto) {
    return this.adminService.approveCommissions(dto.commissionIds);
  }

  @Get('fraud/alerts')
  @ApiOperation({ summary: 'Get fraud alerts' })
  @ApiResponse({ status: 200, description: 'Fraud alerts retrieved' })
  async getFraudAlerts(@Query() filters: FraudFiltersDto) {
    return this.adminService.getFraudAlerts(filters);
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Get audit logs' })
  @ApiResponse({ status: 200, description: 'Audit logs retrieved' })
  async getAuditLogs(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: number,
  ) {
    return this.adminService.getAuditLogs({
      entityType,
      entityId,
      action,
      limit,
    });
  }
}
