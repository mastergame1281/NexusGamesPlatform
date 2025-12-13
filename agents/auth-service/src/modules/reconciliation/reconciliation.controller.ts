import {
  Controller,
  Get,
  Post,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiBearerAuth } from '@nestjs/swagger';
import { ReconciliationService } from './reconciliation.service';
import { InternalApiKeyGuard } from '../internal/guards/internal-api-key.guard';

@ApiTags('Reconciliation')
@Controller('reconciliation')
export class ReconciliationController {
  private readonly logger = new Logger(ReconciliationController.name);

  constructor(private readonly reconciliationService: ReconciliationService) {}

  /**
   * Get current sync status between auth-service and gammatrix-core
   */
  @Get('status')
  @UseGuards(InternalApiKeyGuard)
  @ApiOperation({ summary: 'Get User/Player sync status' })
  @ApiResponse({ status: 200, description: 'Sync status returned' })
  async getSyncStatus() {
    return this.reconciliationService.checkSyncStatus();
  }

  /**
   * Get last cached sync status (faster, no DB query)
   */
  @Get('status/cached')
  @UseGuards(InternalApiKeyGuard)
  @ApiOperation({ summary: 'Get cached sync status' })
  @ApiResponse({ status: 200, description: 'Cached sync status returned' })
  getCachedStatus() {
    const status = this.reconciliationService.getLastSyncStatus();
    if (!status) {
      return { message: 'No cached status available. Call /status first.' };
    }
    return status;
  }

  /**
   * Trigger reconciliation to fix desync issues
   */
  @Post('run')
  @HttpCode(HttpStatus.OK)
  @UseGuards(InternalApiKeyGuard)
  @ApiOperation({ summary: 'Run reconciliation to fix desync' })
  @ApiQuery({ name: 'dryRun', required: false, type: Boolean, description: 'Preview changes without applying' })
  @ApiQuery({ name: 'deleteOrphans', required: false, type: Boolean, description: 'Delete orphaned auth users' })
  @ApiResponse({ status: 200, description: 'Reconciliation result' })
  async runReconciliation(
    @Query('dryRun') dryRun?: string,
    @Query('deleteOrphans') deleteOrphans?: string,
  ) {
    this.logger.log(`Manual reconciliation triggered (dryRun: ${dryRun}, deleteOrphans: ${deleteOrphans})`);

    return this.reconciliationService.reconcile({
      dryRun: dryRun === 'true',
      deleteOrphans: deleteOrphans !== 'false', // default true
    });
  }
}
