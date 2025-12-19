import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  UseGuards
} from '@nestjs/common';
import { ReconciliationService } from './reconciliation.service';
import {
  ReconcileRoundsDto,
  ReconciliationResult,
  ReconciliationStats,
  DateRange
} from './dto/reconciliation.dto';
import { GameRoundEntity } from './game-round.entity';

@Controller('api/reconciliation')
export class ReconciliationController {
  private readonly logger = new Logger(ReconciliationController.name);

  constructor(private readonly reconciliationService: ReconciliationService) {}

  /**
   * POST /api/reconciliation/run
   * Trigger reconciliation for a provider and date range
   */
  @Post('run')
  @HttpCode(HttpStatus.OK)
  async runReconciliation(
    @Body() dto: ReconcileRoundsDto
  ): Promise<ReconciliationResult> {
    this.logger.log(
      `Running reconciliation for provider ${dto.providerId} from ${dto.startDate} to ${dto.endDate}`
    );

    const dateRange: DateRange = {
      startDate: dto.startDate,
      endDate: dto.endDate
    };

    const result = await this.reconciliationService.reconcileRounds(
      dto.providerId,
      dateRange
    );

    // Check for alerts
    const alert = await this.reconciliationService.generateAlert(result, {
      discrepancyCount: 10,
      amountDifference: 100
    });

    if (alert) {
      this.logger.warn(`Reconciliation alert: ${alert.message}`);
      // TODO: Send alert via notification service
    }

    return result;
  }

  /**
   * GET /api/reconciliation/stats/:providerId
   * Get reconciliation statistics for a provider
   */
  @Get('stats/:providerId')
  async getStats(
    @Param('providerId') providerId: string,
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string
  ): Promise<ReconciliationStats> {
    const start = startDate ? new Date(startDate) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const end = endDate ? new Date(endDate) : new Date();

    return this.reconciliationService.getReconciliationStats(
      providerId,
      start,
      end
    );
  }

  /**
   * GET /api/reconciliation/unreconciled/:providerId
   * Get unreconciled rounds for a provider
   */
  @Get('unreconciled/:providerId')
  async getUnreconciledRounds(
    @Param('providerId') providerId: string,
    @Query('limit') limit?: number
  ): Promise<GameRoundEntity[]> {
    return this.reconciliationService.getUnreconciledRounds(
      providerId,
      limit ? parseInt(limit.toString()) : 100
    );
  }

  /**
   * POST /api/reconciliation/manual/:roundId
   * Manually mark a round as reconciled
   */
  @Post('manual/:roundId')
  @HttpCode(HttpStatus.OK)
  async manualReconciliation(
    @Param('roundId') roundId: string,
    @Body('notes') notes: string
  ): Promise<{ success: boolean; message: string }> {
    await this.reconciliationService.manuallyReconcile(roundId, notes);

    return {
      success: true,
      message: `Round ${roundId} manually reconciled`
    };
  }

  /**
   * POST /api/reconciliation/round
   * Create or update a game round
   */
  @Post('round')
  @HttpCode(HttpStatus.CREATED)
  async createRound(
    @Body() roundData: Partial<GameRoundEntity>
  ): Promise<GameRoundEntity> {
    return this.reconciliationService.createOrUpdateRound(roundData);
  }

  /**
   * POST /api/reconciliation/round/:roundId/close
   * Close a game round
   */
  @Post('round/:roundId/close')
  @HttpCode(HttpStatus.OK)
  async closeRound(
    @Param('roundId') roundId: string,
    @Body('providerId') providerId: string
  ): Promise<GameRoundEntity> {
    return this.reconciliationService.closeRound(roundId, providerId);
  }
}
