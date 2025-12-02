import { Controller, Post, Get, Param, Query, Logger, HttpCode, HttpStatus, Req, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { Request } from 'express';
import { CatalogBuilderService, CatalogBuildResult, ProviderSummary } from './catalog-builder.service';
import { CatalogJobService, CatalogJobResponse, PaginatedJobsResponse } from './catalog-job.service';
import { CatalogJobStatus, CatalogJobType } from './entities/catalog-job.entity';

@ApiTags('catalog')
@Controller('catalog')
export class CatalogController {
  private readonly logger = new Logger(CatalogController.name);

  constructor(
    private readonly catalogBuilderService: CatalogBuilderService,
    private readonly catalogJobService: CatalogJobService,
  ) {}

  // ==================== ASYNC JOB ENDPOINTS ====================

  /**
   * Queue a full catalog sync job (async)
   * POST /v1/api/catalog/jobs/full-sync
   */
  @Post('jobs/full-sync')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Queue a full catalog sync job' })
  @ApiResponse({ status: 202, description: 'Job queued successfully' })
  async queueFullSync(@Req() req: Request): Promise<{ success: true; job: CatalogJobResponse }> {
    const userId = (req as any).user?.id || (req as any).userId;
    this.logger.log('Queuing full catalog sync job');

    try {
      const job = await this.catalogJobService.startFullSync(userId);
      return { success: true, job };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  /**
   * Queue a provider-specific sync job (async)
   * POST /v1/api/catalog/jobs/provider/:providerCode
   */
  @Post('jobs/provider/:providerCode')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Queue a provider catalog sync job' })
  @ApiResponse({ status: 202, description: 'Job queued successfully' })
  async queueProviderSync(
    @Param('providerCode') providerCode: string,
    @Req() req: Request,
  ): Promise<{ success: true; job: CatalogJobResponse }> {
    const userId = (req as any).user?.id || (req as any).userId;
    this.logger.log(`Queuing catalog sync job for provider: ${providerCode}`);

    try {
      const job = await this.catalogJobService.startProviderSync(providerCode, userId);
      return { success: true, job };
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  /**
   * Get job status
   * GET /v1/api/catalog/jobs/:id
   */
  @Get('jobs/:id')
  @ApiOperation({ summary: 'Get catalog job status' })
  @ApiResponse({ status: 200, description: 'Job details' })
  async getJob(@Param('id') id: string): Promise<CatalogJobResponse> {
    return this.catalogJobService.getJob(id);
  }

  /**
   * List catalog jobs with pagination
   * GET /v1/api/catalog/jobs
   */
  @Get('jobs')
  @ApiOperation({ summary: 'List catalog jobs with pagination' })
  @ApiResponse({ status: 200, description: 'Paginated list of jobs' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'status', required: false, enum: CatalogJobStatus })
  @ApiQuery({ name: 'type', required: false, enum: CatalogJobType })
  async listJobs(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: CatalogJobStatus,
    @Query('type') type?: CatalogJobType,
  ): Promise<PaginatedJobsResponse> {
    return this.catalogJobService.listJobs({
      page: page ? parseInt(page, 10) : 0,
      limit: limit ? Math.min(parseInt(limit, 10), 100) : 20,
      status,
      type,
    });
  }

  /**
   * Cancel a pending or processing job
   * POST /v1/api/catalog/jobs/:id/cancel
   */
  @Post('jobs/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a catalog job' })
  @ApiResponse({ status: 200, description: 'Job cancelled' })
  async cancelJob(@Param('id') id: string): Promise<CatalogJobResponse> {
    return this.catalogJobService.cancelJob(id);
  }

  /**
   * Get queue statistics
   * GET /v1/api/catalog/jobs/stats/queue
   */
  @Get('jobs/stats/queue')
  @ApiOperation({ summary: 'Get catalog job queue statistics' })
  @ApiResponse({ status: 200, description: 'Queue statistics' })
  async getQueueStats() {
    return this.catalogJobService.getQueueStats();
  }

  // ==================== SYNC ENDPOINTS (LEGACY) ====================

  /**
   * Build the entire games catalog synchronously (legacy)
   * POST /v1/api/catalog/build
   */
  @Post('build')
  @ApiOperation({ summary: 'Build catalog synchronously (legacy - use jobs/full-sync for async)' })
  @ApiResponse({ status: 200, description: 'Catalog build result' })
  async buildCatalog(): Promise<CatalogBuildResult> {
    this.logger.log('Building games catalog from aggregator mappings (sync)');
    return this.catalogBuilderService.buildCatalog();
  }

  /**
   * Build catalog for a specific provider synchronously (legacy)
   * POST /v1/api/catalog/build/:providerCode
   */
  @Post('build/:providerCode')
  @ApiOperation({ summary: 'Build provider catalog synchronously (legacy - use jobs/provider/:code for async)' })
  @ApiResponse({ status: 200, description: 'Provider catalog build result' })
  async buildProviderCatalog(
    @Param('providerCode') providerCode: string,
  ): Promise<CatalogBuildResult> {
    this.logger.log(`Building catalog for provider: ${providerCode} (sync)`);
    return this.catalogBuilderService.buildProviderCatalog(providerCode);
  }

  /**
   * Get catalog summary
   * GET /v1/api/catalog/summary
   */
  @Get('summary')
  @ApiOperation({ summary: 'Get catalog summary' })
  @ApiResponse({ status: 200, description: 'Catalog summary' })
  async getCatalogSummary(): Promise<{
    totalProviders: number;
    totalGames: number;
    activeGames: number;
    providers: ProviderSummary[];
  }> {
    return this.catalogBuilderService.getCatalogSummary();
  }
}
