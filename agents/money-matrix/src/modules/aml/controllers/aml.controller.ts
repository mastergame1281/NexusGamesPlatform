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
import { AMLMonitoringService } from '../services/aml-monitoring.service';
import { AnalyzeTransactionDto, AMLAnalysisResponseDto } from '../dto/analyze-transaction.dto';
import {
  GetPlayerRiskScoreDto,
  PlayerRiskScoreResponseDto,
  VelocityMetricsResponseDto,
} from '../dto/player-risk.dto';
import { FlagForReviewDto, GenerateSARDto, GetAlertsDto } from '../dto/alert.dto';

@Controller('aml')
export class AMLController {
  constructor(private readonly amlService: AMLMonitoringService) {}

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
