import { Controller, Get, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { ReportsService } from './reports.service';
import { FinancialReportsQueryDto } from './dto/reports.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@Controller('api/v1/reports')
@ApiTags('Reports')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  private getTenantId(req: Request): string {
    const user = (req as any).user;
    const tenantId = user?.tenantId;
    if (!tenantId) {
      throw new ForbiddenException('Tenant context is required');
    }
    return tenantId;
  }

  @Get()
  @ApiOperation({ summary: 'Get financial reports summary' })
  @ApiResponse({
    status: 200,
    description: 'Financial reports data retrieved successfully',
  })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getFinancialReports(@Query() query: FinancialReportsQueryDto, @Req() req: Request) {
    const tenantId = this.getTenantId(req);
    return this.reportsService.getFinancialReports(query, tenantId);
  }
}
