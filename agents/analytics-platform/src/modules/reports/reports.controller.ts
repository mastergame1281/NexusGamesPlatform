import { Controller, Get, Post, Param, Query, Body, Res, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBody } from '@nestjs/swagger';
import { Response } from 'express';
import { ReportsService, ReportType, ReportFormat, ReportRequest } from './reports.service';

@ApiTags('reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * Get available report templates
   * GET /api/v1/reports/templates
   */
  @Get('templates')
  @ApiOperation({ summary: 'Get available report templates' })
  @ApiResponse({ status: 200, description: 'List of report templates' })
  getTemplates() {
    return this.reportsService.getReportTemplates();
  }

  /**
   * Generate a new report
   * POST /api/v1/reports/generate
   */
  @Post('generate')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Generate a new report' })
  @ApiResponse({ status: 202, description: 'Report generation started' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        type: { enum: Object.values(ReportType) },
        format: { enum: Object.values(ReportFormat) },
        startDate: { type: 'string', format: 'date' },
        endDate: { type: 'string', format: 'date' },
        tenantId: { type: 'string' },
        filters: { type: 'object' },
      },
      required: ['type', 'format', 'startDate', 'endDate'],
    },
  })
  async generateReport(@Body() request: ReportRequest) {
    return this.reportsService.generateReport(request);
  }

  /**
   * List all reports
   * GET /api/v1/reports
   */
  @Get()
  @ApiOperation({ summary: 'List all reports' })
  @ApiResponse({ status: 200, description: 'List of reports' })
  @ApiQuery({ name: 'tenantId', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async listReports(
    @Query('tenantId') tenantId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.reportsService.listReports(tenantId, limit ? parseInt(limit, 10) : 20);
  }

  /**
   * Get report status/details
   * GET /api/v1/reports/:id
   */
  @Get(':id')
  @ApiOperation({ summary: 'Get report status and details' })
  @ApiResponse({ status: 200, description: 'Report details' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  async getReport(@Param('id') id: string) {
    return this.reportsService.getReport(id);
  }

  /**
   * Download report
   * GET /api/v1/reports/:id/download
   */
  @Get(':id/download')
  @ApiOperation({ summary: 'Download report' })
  @ApiResponse({ status: 200, description: 'Report file' })
  @ApiResponse({ status: 404, description: 'Report not found' })
  @ApiQuery({ name: 'format', required: false, enum: ReportFormat })
  async downloadReport(
    @Param('id') id: string,
    @Query('format') format?: ReportFormat,
    @Res() res?: Response,
  ) {
    const result = await this.reportsService.getReportDownload(id, format);

    if (res) {
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="report-${id}.${format?.toLowerCase() || 'json'}"`);
      res.send(typeof result.data === 'string' ? result.data : JSON.stringify(result.data, null, 2));
    }

    return result.data;
  }
}
