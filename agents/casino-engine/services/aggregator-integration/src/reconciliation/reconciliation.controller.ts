import {
  Controller,
  Post,
  Get,
  Body,
  Query,
  Param,
  Logger,
  HttpException,
  HttpStatus
} from '@nestjs/common';
import { ReconciliationService } from './reconciliation.service';
import { ReconciliationScheduler } from './reconciliation.scheduler';
import { IsNumber, IsOptional, IsString } from 'class-validator';

class ReconcilePeriodDto {
  @IsNumber()
  startTime: number;

  @IsNumber()
  endTime: number;
}

class MarkReconciledDto {
  @IsString()
  wagerCode: string;

  @IsString()
  @IsOptional()
  notes?: string;
}

@Controller('reconciliation')
export class ReconciliationController {
  private readonly logger = new Logger(ReconciliationController.name);

  constructor(
    private reconciliationService: ReconciliationService,
    private reconciliationScheduler: ReconciliationScheduler
  ) {}

  /**
   * Run reconciliation for a specific period
   */
  @Post('run')
  async runReconciliation(@Body() dto: ReconcilePeriodDto) {
    this.logger.log(`Running reconciliation: ${dto.startTime} to ${dto.endTime}`);

    try {
      const report = await this.reconciliationService.reconcilePeriod(
        dto.startTime,
        dto.endTime
      );

      return {
        success: true,
        data: report
      };
    } catch (error) {
      this.logger.error('Reconciliation failed', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Run reconciliation for last N hours
   */
  @Post('run/hours/:hours')
  async runReconciliationHours(@Param('hours') hours: number) {
    const endTime = Math.floor(Date.now() / 1000);
    const startTime = endTime - (hours * 60 * 60);

    this.logger.log(`Running reconciliation for last ${hours} hours`);

    try {
      const report = await this.reconciliationService.reconcilePeriod(startTime, endTime);

      return {
        success: true,
        data: report
      };
    } catch (error) {
      this.logger.error('Reconciliation failed', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Auto-resolve discrepancies from last reconciliation
   */
  @Post('resolve')
  async resolveDiscrepancies(@Body() dto: ReconcilePeriodDto) {
    try {
      const report = await this.reconciliationService.reconcilePeriod(
        dto.startTime,
        dto.endTime
      );

      const resolution = await this.reconciliationService.autoResolveDiscrepancies(report);

      return {
        success: true,
        data: {
          report,
          resolution
        }
      };
    } catch (error) {
      this.logger.error('Resolution failed', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get unreconciled transactions
   */
  @Get('unreconciled')
  async getUnreconciled(@Query('limit') limit?: number) {
    try {
      const transactions = await this.reconciliationService.getUnreconciledTransactions(
        limit || 100
      );

      return {
        success: true,
        data: transactions
      };
    } catch (error) {
      this.logger.error('Failed to get unreconciled transactions', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Get reconciliation stats
   */
  @Get('stats')
  async getStats(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string
  ) {
    try {
      const stats = await this.reconciliationService.getReconciliationStats(
        new Date(startDate),
        new Date(endDate)
      );

      return {
        success: true,
        data: stats
      };
    } catch (error) {
      this.logger.error('Failed to get stats', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Mark transaction as manually reconciled
   */
  @Post('mark-reconciled')
  async markReconciled(@Body() dto: MarkReconciledDto) {
    try {
      await this.reconciliationService.markAsReconciled(dto.wagerCode, dto.notes);

      return {
        success: true,
        message: `Marked ${dto.wagerCode} as reconciled`
      };
    } catch (error) {
      this.logger.error('Failed to mark reconciled', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }

  /**
   * Start scheduler manually
   */
  @Post('scheduler/start')
  async startScheduler() {
    this.reconciliationScheduler.startScheduler();
    return {
      success: true,
      message: 'Scheduler started'
    };
  }

  /**
   * Stop scheduler
   */
  @Post('scheduler/stop')
  async stopScheduler() {
    this.reconciliationScheduler.stopScheduler();
    return {
      success: true,
      message: 'Scheduler stopped'
    };
  }

  /**
   * Manually trigger orphaned bet reconciliation
   */
  @Post('orphaned-bets')
  async reconcileOrphanedBets() {
    this.logger.log('Manual orphaned bet reconciliation triggered');

    try {
      const report = await this.reconciliationScheduler.triggerOrphanedBetReconciliation();

      return {
        success: true,
        data: report
      };
    } catch (error) {
      this.logger.error('Orphaned bet reconciliation failed', error);
      throw new HttpException(
        {
          success: false,
          message: error.message
        },
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
  }
}
