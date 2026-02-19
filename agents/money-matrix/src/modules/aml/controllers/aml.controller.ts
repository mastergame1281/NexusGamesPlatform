import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AMLMonitoringService } from '../services/aml-monitoring.service';
import { AMLAlert, AlertStatus, AlertSeverity } from '../entities/aml-alert.entity';
import { SARReport, SARStatus } from '../entities/sar-report.entity';
import { AnalyzeTransactionDto, AMLAnalysisResponseDto } from '../dto/analyze-transaction.dto';
import {
  GetPlayerRiskScoreDto,
  PlayerRiskScoreResponseDto,
  VelocityMetricsResponseDto,
} from '../dto/player-risk.dto';
import { FlagForReviewDto, GenerateSARDto, GetAlertsDto } from '../dto/alert.dto';

@Controller('aml')
export class AMLController {
  constructor(
    private readonly amlService: AMLMonitoringService,
    @InjectRepository(AMLAlert)
    private readonly alertRepo: Repository<AMLAlert>,
    @InjectRepository(SARReport)
    private readonly sarRepo: Repository<SARReport>,
  ) {}

  /**
   * Get paginated list of SAR reports
   * GET /aml/sars
   */
  @Get('sars')
  async getSARs(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: SARStatus,
    @Query('playerId') playerId?: string,
    @Query('page') page: string = '0',
    @Query('limit') limit: string = '20',
  ) {
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    if (status) where.status = status;
    if (playerId) where.playerId = playerId;

    const pageNum = Math.max(0, parseInt(page, 10) || 0);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await this.sarRepo.findAndCount({
      where,
      order: { generatedAt: 'DESC' },
      skip: pageNum * limitNum,
      take: limitNum,
    });

    return {
      items: items.map((s) => ({
        id: s.id,
        reportNumber: s.reportNumber,
        playerId: s.playerId,
        tenantId: s.tenantId,
        status: s.status,
        generatedAt: s.generatedAt,
        submittedAt: s.submittedAt,
        acknowledgedAt: s.acknowledgedAt,
      })),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
    };
  }

  /**
   * Get paginated list of AML alerts
   * GET /aml/alerts
   */
  @Get('alerts')
  async getAlerts(
    @Query('tenantId') tenantId?: string,
    @Query('status') status?: AlertStatus,
    @Query('severity') severity?: AlertSeverity,
    @Query('playerId') playerId?: string,
    @Query('page') page: string = '0',
    @Query('limit') limit: string = '20',
  ) {
    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    if (status) where.status = status;
    if (severity) where.severity = severity;
    if (playerId) where.playerId = playerId;

    const pageNum = Math.max(0, parseInt(page, 10) || 0);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const [items, total] = await this.alertRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: pageNum * limitNum,
      take: limitNum,
    });

    return {
      items: items.map((a) => ({
        id: a.id,
        playerId: a.playerId,
        tenantId: a.tenantId,
        transactionId: a.transactionId,
        alertCode: a.alertCode,
        alertName: a.alertName,
        severity: a.severity,
        description: a.description,
        status: a.status,
        riskScore: a.riskScore,
        requiresEDD: a.requiresEDD,
        requiresSAR: a.requiresSAR,
        assignedTo: a.assignedTo,
        resolution: a.resolution,
        resolvedAt: a.resolvedAt,
        createdAt: a.createdAt,
      })),
      total,
      page: pageNum,
      pages: Math.ceil(total / limitNum),
    };
  }

  /**
   * Analyze transaction for AML compliance
   * POST /aml/analyze
   */
  @Post('analyze')
  @HttpCode(HttpStatus.OK)
  async analyzeTransaction(
    @Body() dto: AnalyzeTransactionDto,
  ): Promise<AMLAnalysisResponseDto> {
    const result = await this.amlService.analyzeTransaction({
      transactionId: dto.transactionId,
      playerId: dto.playerId,
      tenantId: dto.tenantId,
      type: dto.type,
      amount: dto.amount,
      currency: dto.currency,
      paymentMethod: dto.paymentMethod,
      ipAddress: dto.ipAddress,
      deviceFingerprint: dto.deviceFingerprint,
      countryCode: dto.countryCode,
      timestamp: dto.timestamp,
      metadata: dto.metadata,
    });

    return {
      transactionId: result.transactionId,
      riskLevel: result.riskLevel,
      flags: result.flags,
      action: result.action,
      requiresEDD: result.requiresEDD,
      requiresSAR: result.requiresSAR,
      riskScore: result.riskScore,
    };
  }

  /**
   * Get player risk score
   * GET /aml/risk-score/:playerId/:tenantId
   */
  @Get('risk-score/:playerId/:tenantId')
  async getPlayerRiskScore(
    @Param('playerId') playerId: string,
    @Param('tenantId') tenantId: string,
  ): Promise<PlayerRiskScoreResponseDto> {
    const result = await this.amlService.getPlayerRiskScore(playerId, tenantId);

    return {
      playerId: result.playerId,
      tenantId: result.tenantId,
      overallScore: result.overallScore,
      riskLevel: result.riskLevel,
      factors: result.factors,
      lastUpdated: result.lastUpdated,
    };
  }

  /**
   * Get velocity metrics for player
   * GET /aml/velocity/:playerId/:tenantId
   */
  @Get('velocity/:playerId/:tenantId')
  async getVelocityMetrics(
    @Param('playerId') playerId: string,
    @Param('tenantId') tenantId: string,
  ): Promise<VelocityMetricsResponseDto> {
    return await this.amlService.getVelocityMetrics(playerId, tenantId);
  }

  /**
   * Flag transaction for manual review
   * POST /aml/flag-for-review
   */
  @Post('flag-for-review')
  @HttpCode(HttpStatus.NO_CONTENT)
  async flagForReview(@Body() dto: FlagForReviewDto): Promise<void> {
    await this.amlService.flagForReview(dto.transactionId, dto.reason, dto.tenantId);
  }

  /**
   * Generate Suspicious Activity Report
   * POST /aml/generate-sar
   */
  @Post('generate-sar')
  @HttpCode(HttpStatus.CREATED)
  async generateSAR(@Body() dto: GenerateSARDto) {
    return await this.amlService.generateSAR(dto.playerId, dto.tenantId, dto.reason);
  }
}
