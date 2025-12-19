import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Repository } from 'typeorm';
import { Queue } from 'bull';
import { CatalogJob, CatalogJobStatus, CatalogJobType } from './entities/catalog-job.entity';
import { CATALOG_QUEUE, CatalogJobData } from './catalog.processor';

export interface ListJobsOptions {
  page?: number;
  limit?: number;
  status?: CatalogJobStatus;
  type?: CatalogJobType;
}

export interface PaginatedJobsResponse {
  data: CatalogJobResponse[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CatalogJobResponse {
  id: string;
  type: CatalogJobType;
  status: CatalogJobStatus;
  providerCode: string | null;
  initiatedBy: string | null;
  progress: number;
  totalItems: number;
  processedItems: number;
  createdItems: number;
  updatedItems: number;
  skippedItems: number;
  failedItems: number;
  result: any | null;
  error: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

@Injectable()
export class CatalogJobService {
  private readonly logger = new Logger(CatalogJobService.name);

  constructor(
    @InjectRepository(CatalogJob)
    private readonly catalogJobRepo: Repository<CatalogJob>,
    @InjectQueue(CATALOG_QUEUE)
    private readonly catalogQueue: Queue<CatalogJobData>,
  ) {}

  /**
   * Start a full catalog sync job
   */
  async startFullSync(initiatedBy?: string): Promise<CatalogJobResponse> {
    // Check if there's already a running full sync
    const runningJob = await this.catalogJobRepo.findOne({
      where: {
        type: CatalogJobType.FULL_SYNC,
        status: CatalogJobStatus.PROCESSING,
      },
    });

    if (runningJob) {
      throw new Error('A full sync job is already running');
    }

    // Create job record
    const job = this.catalogJobRepo.create({
      type: CatalogJobType.FULL_SYNC,
      status: CatalogJobStatus.PENDING,
      initiatedBy,
    });

    await this.catalogJobRepo.save(job);

    // Queue the job
    const bullJob = await this.catalogQueue.add('full-sync', {
      jobId: job.id,
      type: CatalogJobType.FULL_SYNC,
      initiatedBy,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 50,
    });

    this.logger.log(`Queued full sync job ${job.id}, Bull job ID: ${bullJob.id}`);

    return this.toResponse(job);
  }

  /**
   * Start a provider-specific sync job
   */
  async startProviderSync(providerCode: string, initiatedBy?: string): Promise<CatalogJobResponse> {
    // Check if there's already a running sync for this provider
    const runningJob = await this.catalogJobRepo.findOne({
      where: {
        type: CatalogJobType.PROVIDER_SYNC,
        status: CatalogJobStatus.PROCESSING,
        providerCode,
      },
    });

    if (runningJob) {
      throw new Error(`A sync job for provider ${providerCode} is already running`);
    }

    // Create job record
    const job = this.catalogJobRepo.create({
      type: CatalogJobType.PROVIDER_SYNC,
      status: CatalogJobStatus.PENDING,
      providerCode,
      initiatedBy,
    });

    await this.catalogJobRepo.save(job);

    // Queue the job
    const bullJob = await this.catalogQueue.add('provider-sync', {
      jobId: job.id,
      type: CatalogJobType.PROVIDER_SYNC,
      providerCode,
      initiatedBy,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      removeOnComplete: 100,
      removeOnFail: 50,
    });

    this.logger.log(`Queued provider sync job ${job.id} for ${providerCode}, Bull job ID: ${bullJob.id}`);

    return this.toResponse(job);
  }

  /**
   * Get job by ID
   */
  async getJob(id: string): Promise<CatalogJobResponse> {
    const job = await this.catalogJobRepo.findOne({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Job ${id} not found`);
    }
    return this.toResponse(job);
  }

  /**
   * List jobs with pagination and filters
   */
  async listJobs(options: ListJobsOptions = {}): Promise<PaginatedJobsResponse> {
    const page = options.page || 0;
    const limit = Math.min(options.limit || 20, 100);

    const where: any = {};
    if (options.status) {
      where.status = options.status;
    }
    if (options.type) {
      where.type = options.type;
    }

    const [jobs, total] = await this.catalogJobRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: page * limit,
      take: limit,
    });

    return {
      data: jobs.map((j) => this.toResponse(j)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Cancel a pending or processing job
   */
  async cancelJob(id: string): Promise<CatalogJobResponse> {
    const job = await this.catalogJobRepo.findOne({ where: { id } });
    if (!job) {
      throw new NotFoundException(`Job ${id} not found`);
    }

    if (job.status !== CatalogJobStatus.PENDING && job.status !== CatalogJobStatus.PROCESSING) {
      throw new Error(`Cannot cancel job in ${job.status} status`);
    }

    // Try to remove from Bull queue if pending
    if (job.bullJobId) {
      try {
        const bullJob = await this.catalogQueue.getJob(job.bullJobId);
        if (bullJob) {
          await bullJob.remove();
        }
      } catch (error) {
        this.logger.warn(`Could not remove Bull job ${job.bullJobId}: ${error.message}`);
      }
    }

    job.status = CatalogJobStatus.CANCELLED;
    job.completedAt = new Date();
    await this.catalogJobRepo.save(job);

    return this.toResponse(job);
  }

  /**
   * Get queue statistics
   */
  async getQueueStats() {
    const [waiting, active, completed, failed] = await Promise.all([
      this.catalogQueue.getWaitingCount(),
      this.catalogQueue.getActiveCount(),
      this.catalogQueue.getCompletedCount(),
      this.catalogQueue.getFailedCount(),
    ]);

    const recentJobs = await this.catalogJobRepo.find({
      order: { createdAt: 'DESC' },
      take: 10,
    });

    const statusCounts = await this.catalogJobRepo
      .createQueryBuilder('job')
      .select('job.status', 'status')
      .addSelect('COUNT(*)', 'count')
      .groupBy('job.status')
      .getRawMany();

    const byStatus: Record<string, number> = {};
    for (const s of Object.values(CatalogJobStatus)) {
      byStatus[s] = 0;
    }
    for (const item of statusCounts) {
      byStatus[item.status] = parseInt(item.count, 10);
    }

    return {
      queue: {
        waiting,
        active,
        completed,
        failed,
      },
      jobs: {
        byStatus,
        recent: recentJobs.map((j) => this.toResponse(j)),
      },
    };
  }

  private toResponse(job: CatalogJob): CatalogJobResponse {
    return {
      id: job.id,
      type: job.type,
      status: job.status,
      providerCode: job.providerCode,
      initiatedBy: job.initiatedBy,
      progress: job.progress,
      totalItems: job.totalItems,
      processedItems: job.processedItems,
      createdItems: job.createdItems,
      updatedItems: job.updatedItems,
      skippedItems: job.skippedItems,
      failedItems: job.failedItems,
      result: job.result,
      error: job.error,
      startedAt: job.startedAt?.toISOString() || null,
      completedAt: job.completedAt?.toISOString() || null,
      createdAt: job.createdAt.toISOString(),
    };
  }
}
