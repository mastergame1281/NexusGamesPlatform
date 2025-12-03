import { Controller, Get, Post, Put, Query, Param, Body, HttpCode, HttpStatus, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { FraudService } from './fraud.service';
import {
  ListFraudAlertsDto,
  UpdateFraudAlertStatusDto,
  VerifyTransactionDto,
  CreateFraudAlertDto,
  FraudAlertStatus,
  FraudAlertType,
  FraudSeverity,
} from './dto/fraud-alert.dto';
import { Request } from 'express';

@ApiTags('fraud')
@Controller('fraud')
export class FraudController {
  constructor(private readonly fraudService: FraudService) {}

  /**
   * Get fraud alerts with pagination
   * GET /fraud/alerts
   */
  @Get('alerts')
  @ApiOperation({ summary: 'Get fraud alerts with pagination' })
  @ApiResponse({ status: 200, description: 'List of fraud alerts' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: FraudAlertStatus })
  @ApiQuery({ name: 'type', required: false, enum: FraudAlertType })
  @ApiQuery({ name: 'severity', required: false, enum: FraudSeverity })
  @ApiQuery({ name: 'affiliateId', required: false })
  @ApiQuery({ name: 'playerId', required: false })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  @ApiQuery({ name: 'search', required: false })
  async getAlerts(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: FraudAlertStatus,
    @Query('type') type?: FraudAlertType,
    @Query('severity') severity?: FraudSeverity,
    @Query('affiliateId') affiliateId?: string,
    @Query('playerId') playerId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
  ) {
    const filters: ListFraudAlertsDto = {
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? Math.min(parseInt(limit, 10), 100) : 20,
      status,
      type,
      severity,
      affiliateId,
      playerId,
      startDate,
      endDate,
      search,
    };

    return this.fraudService.findAllPaginated(filters);
  }

  /**
   * Get fraud alert statistics
   * GET /fraud/alerts/stats
   */
  @Get('alerts/stats')
  @ApiOperation({ summary: 'Get fraud alert statistics' })
  @ApiResponse({ status: 200, description: 'Fraud alert statistics' })
  async getAlertStats() {
    return this.fraudService.getStatistics();
  }

  /**
   * Get single fraud alert by ID
   * GET /fraud/alerts/:id
   */
  @Get('alerts/:id')
  @ApiOperation({ summary: 'Get fraud alert by ID' })
  @ApiResponse({ status: 200, description: 'Fraud alert details' })
  @ApiResponse({ status: 404, description: 'Fraud alert not found' })
  async getAlertById(@Param('id') id: string) {
    return this.fraudService.findById(id);
  }

  /**
   * Create a new fraud alert
   * POST /fraud/alerts
   */
  @Post('alerts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new fraud alert' })
  @ApiResponse({ status: 201, description: 'Fraud alert created' })
  async createAlert(@Body() dto: CreateFraudAlertDto) {
    return this.fraudService.createAlert(dto);
  }

  /**
   * Update fraud alert status
   * PUT /fraud/alerts/:id/status
   */
  @Put('alerts/:id/status')
  @ApiOperation({ summary: 'Update fraud alert status' })
  @ApiResponse({ status: 200, description: 'Fraud alert status updated' })
  @ApiResponse({ status: 404, description: 'Fraud alert not found' })
  async updateAlertStatus(
    @Param('id') id: string,
    @Body() dto: UpdateFraudAlertStatusDto,
    @Req() req: Request,
  ) {
    const userId = (req as any).user?.id || (req as any).userId;
    return this.fraudService.updateStatus(id, dto, userId);
  }

  /**
   * Verify transaction (approve/block/flag)
   * POST /fraud/verify
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify transaction - approve, block, or flag' })
  @ApiResponse({ status: 200, description: 'Transaction verified' })
  async verifyTransaction(@Body() dto: VerifyTransactionDto, @Req() req: Request) {
    const userId = (req as any).user?.id || (req as any).userId;
    return this.fraudService.verifyTransaction(dto.alertId, dto.action, dto.reason, userId);
  }

  /**
   * Legacy endpoint - Get fraud logs
   * GET /fraud/logs
   */
  @Get('logs')
  @ApiOperation({ summary: 'Get fraud logs (legacy)' })
  @ApiResponse({ status: 200, description: 'List of fraud logs' })
  getLogs(
    @Query('affiliateId') affiliateId?: string,
    @Query('type') type?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.fraudService.getFraudLogs({
      affiliateId,
      type,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    });
  }
}
