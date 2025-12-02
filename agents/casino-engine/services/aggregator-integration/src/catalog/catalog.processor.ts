import { Process, Processor, OnQueueActive, OnQueueCompleted, OnQueueFailed } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job } from 'bull';
import { CatalogBuilderService } from './catalog-builder.service';
import { CatalogJob, CatalogJobStatus, CatalogJobType } from './entities/catalog-job.entity';

export interface CatalogJobData {
  jobId: string;
  type: CatalogJobType;
  providerCode?: string;
  initiatedBy?: string;
}

export const CATALOG_QUEUE = 'catalog-sync';

@Processor(CATALOG_QUEUE)
export class CatalogProcessor {
  private readonly logger = new Logger(CatalogProcessor.name);

  constructor(
    private readonly catalogBuilderService: CatalogBuilderService,
    @InjectRepository(CatalogJob)
    private readonly catalogJobRepo: Repository<CatalogJob>,
  ) {}

  @OnQueueActive()
  async onActive(job: Job<CatalogJobData>) {
    this.logger.log(`Processing job ${job.id} of type ${job.data.type}`);

    await this.catalogJobRepo.update(job.data.jobId, {
      status: CatalogJobStatus.PROCESSING,
      startedAt: new Date(),
      bullJobId: String(job.id),
    });
  }

  @OnQueueCompleted()
  async onCompleted(job: Job<CatalogJobData>) {
    this.logger.log(`Job ${job.id} completed successfully`);
  }

  @OnQueueFailed()
  async onFailed(job: Job<CatalogJobData>, error: Error) {
    this.logger.error(`Job ${job.id} failed: ${error.message}`, error.stack);

    await this.catalogJobRepo.update(job.data.jobId, {
      status: CatalogJobStatus.FAILED,
      error: error.message,
      completedAt: new Date(),
    });
  }

  @Process('full-sync')
  async handleFullSync(job: Job<CatalogJobData>) {
    const { jobId } = job.data;
    this.logger.log(`Starting full catalog sync for job ${jobId}`);

    try {
      // Update job status
      await job.progress(0);

      const result = await this.catalogBuilderService.buildCatalog();

      // Update job with results
      await this.catalogJobRepo.update(jobId, {
        status: CatalogJobStatus.COMPLETED,
        completedAt: new Date(),
        createdItems: result.gamesCreated,
        updatedItems: result.gamesUpdated,
        skippedItems: result.gamesSkipped,
        failedItems: result.errors.length,
        processedItems: result.gamesCreated + result.gamesUpdated + result.gamesSkipped + result.errors.length,
        result: {
          providersCreated: result.providersCreated,
          providersUpdated: result.providersUpdated,
          gamesCreated: result.gamesCreated,
          gamesUpdated: result.gamesUpdated,
          gamesSkipped: result.gamesSkipped,
          errors: result.errors,
          duration: result.duration,
        },
      });

      await job.progress(100);

      return result;
    } catch (error) {
      this.logger.error(`Full sync failed for job ${jobId}`, error);
      throw error;
    }
  }

  @Process('provider-sync')
  async handleProviderSync(job: Job<CatalogJobData>) {
    const { jobId, providerCode } = job.data;

    if (!providerCode) {
      throw new Error('Provider code is required for provider sync');
    }

    this.logger.log(`Starting provider sync for ${providerCode}, job ${jobId}`);

    try {
      await job.progress(0);

      const result = await this.catalogBuilderService.buildProviderCatalog(providerCode);

      await this.catalogJobRepo.update(jobId, {
        status: CatalogJobStatus.COMPLETED,
        completedAt: new Date(),
        createdItems: result.gamesCreated,
        updatedItems: result.gamesUpdated,
        skippedItems: result.gamesSkipped,
        failedItems: result.errors.length,
        processedItems: result.gamesCreated + result.gamesUpdated + result.gamesSkipped + result.errors.length,
        result: {
          providersCreated: result.providersCreated,
          providersUpdated: result.providersUpdated,
          gamesCreated: result.gamesCreated,
          gamesUpdated: result.gamesUpdated,
          gamesSkipped: result.gamesSkipped,
          errors: result.errors,
          duration: result.duration,
        },
      });

      await job.progress(100);

      return result;
    } catch (error) {
      this.logger.error(`Provider sync failed for ${providerCode}, job ${jobId}`, error);
      throw error;
    }
  }
}
