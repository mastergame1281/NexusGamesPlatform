import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  ReconciliationBatch,
  BatchStatus,
  BatchType,
  FileFormat,
} from '../entities/reconciliation-batch.entity';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity';
import { Discrepancy, DiscrepancyStatus } from '../entities/discrepancy.entity';
import { PaymentProvider } from '@modules/providers/entities/provider.entity';
import { ParserFactory } from '../parsers/parser-factory';
import { MatchingService } from './matching.service';
import { KafkaProducerService } from '@common/kafka/kafka-producer.service';
import { v4 as uuidv4 } from 'uuid';
import Decimal from 'decimal.js';

export interface CreateBatchDto {
  providerId: string;
  periodStart: Date;
  periodEnd: Date;
  type?: BatchType;
  fileFormat?: FileFormat;
  sourceFileUrl?: string;
  parserConfig?: Record<string, any>;
  initiatedBy?: string;
  tenantId?: string;
}

export interface BatchSummary {
  totalBatches: number;
  byStatus: Record<BatchStatus, number>;
  totalMatched: number;
  totalUnmatched: number;
  totalDiscrepancies: number;
  averageMatchRate: number;
  totalAmountReconciled: string;
  totalDifference: string;
}

@Injectable()
export class ReconciliationBatchService {
  private readonly logger = new Logger(ReconciliationBatchService.name);

  constructor(
    @InjectRepository(ReconciliationBatch)
    private readonly batchRepo: Repository<ReconciliationBatch>,
    @InjectRepository(ReconciliationRecord)
    private readonly recordRepo: Repository<ReconciliationRecord>,
    @InjectRepository(Discrepancy)
    private readonly discrepancyRepo: Repository<Discrepancy>,
    @InjectRepository(PaymentProvider)
    private readonly providerRepo: Repository<PaymentProvider>,
    private readonly parserFactory: ParserFactory,
    private readonly matchingService: MatchingService,
    private readonly eventEmitter: EventEmitter2,
    private readonly kafkaProducer: KafkaProducerService,
  ) {}

  /**
   * Create a new reconciliation batch
   */
  async createBatch(dto: CreateBatchDto): Promise<ReconciliationBatch> {
    const provider = await this.providerRepo.findOne({
      where: { id: dto.providerId },
    });

    if (!provider) {
      throw new NotFoundException(`Provider ${dto.providerId} not found`);
    }

    const batch = this.batchRepo.create({
      providerId: dto.providerId,
      batchReference: `REC-${uuidv4().substring(0, 8).toUpperCase()}`,
      status: BatchStatus.PENDING,
      type: dto.type || BatchType.MANUAL,
      periodStart: dto.periodStart,
      periodEnd: dto.periodEnd,
      fileFormat: dto.fileFormat,
      sourceFileUrl: dto.sourceFileUrl,
      parserConfig: dto.parserConfig,
      initiatedBy: dto.initiatedBy,
      tenantId: dto.tenantId,
      currency: provider.supportedCurrencies?.[0] || 'USD',
    });

    return this.batchRepo.save(batch);
  }

  /**
   * Process a reconciliation batch with file content
   */
  async processBatch(
    batchId: string,
    fileContent: string | Buffer,
    filename?: string,
    tenantId?: string,
  ): Promise<ReconciliationBatch> {
    const where: any = { id: batchId };
    if (tenantId) where.tenantId = tenantId;
    const batch = await this.batchRepo.findOne({ where });

    if (!batch) {
      throw new NotFoundException(`Batch ${batchId} not found`);
    }

    batch.status = BatchStatus.PROCESSING;
    batch.startedAt = new Date();
    await this.batchRepo.save(batch);

    try {
      // Detect format if not specified
      const format = batch.fileFormat || this.parserFactory.detectFormat(fileContent, filename);

      // Get parser
      let parser = this.parserFactory.getProviderParser(batch.providerId);
      if (!parser) {
        parser = this.parserFactory.getParser(format, batch.parserConfig);
      }

      // Parse external records
      const parseResult = await parser.parse(fileContent);

      if (parseResult.errors.length > 0) {
        this.logger.warn(`Parse warnings for batch ${batchId}: ${parseResult.errors.length} errors`);
      }

      // Load internal records
      const internalRecords = await this.matchingService.loadInternalRecords(
        batchId,
        batch.providerId,
        batch.periodStart,
        batch.periodEnd,
      );

      // Load external records
      const externalRecords = await this.matchingService.loadExternalRecords(
        batchId,
        parseResult.records,
      );

      // Perform matching
      const matchResult = await this.matchingService.matchRecords(batchId);

      // Update batch statistics
      batch.totalInternalRecords = internalRecords.length;
      batch.totalExternalRecords = externalRecords.length;
      batch.matchedRecords = matchResult.matched.length;
      batch.unmatchedInternal = matchResult.unmatchedInternal.length;
      batch.unmatchedExternal = matchResult.unmatchedExternal.length;
      batch.discrepancyCount = matchResult.discrepancies.length;

      // Calculate amounts
      const internalTotal = internalRecords.reduce(
        (sum, r) => sum.plus(r.internalAmount || 0),
        new Decimal(0),
      );

      const externalTotal = new Decimal(parseResult.totalAmount);

      batch.internalTotalAmount = internalTotal.toString();
      batch.externalTotalAmount = externalTotal.toString();
      batch.amountDifference = internalTotal.minus(externalTotal).toString();
      batch.currency = parseResult.currency || batch.currency;

      // Calculate match rate
      const totalRecords = Math.max(internalRecords.length, externalRecords.length);
      batch.matchRate = totalRecords > 0
        ? ((matchResult.matched.length / totalRecords) * 100).toFixed(2)
        : '0';

      batch.status = matchResult.discrepancies.length === 0 &&
                     matchResult.unmatchedInternal.length === 0 &&
                     matchResult.unmatchedExternal.length === 0
        ? BatchStatus.COMPLETED
        : BatchStatus.PARTIALLY_MATCHED;

      batch.completedAt = new Date();
      batch.processingDurationMs = batch.completedAt.getTime() - batch.startedAt.getTime();

      // Build summary
      batch.summary = {
        byStatus: {
          matched: matchResult.matched.length,
          unmatched_internal: matchResult.unmatchedInternal.length,
          unmatched_external: matchResult.unmatchedExternal.length,
          discrepancy: matchResult.discrepancies.length,
        },
        byDiscrepancyType: matchResult.discrepancies.reduce((acc, d) => {
          acc[d.type] = (acc[d.type] || 0) + 1;
          return acc;
        }, {} as Record<string, number>),
        topDiscrepancies: matchResult.discrepancies
          .sort((a, b) => {
            const aAmount = Math.abs(parseFloat(a.amountDifference || '0'));
            const bAmount = Math.abs(parseFloat(b.amountDifference || '0'));
            return bAmount - aAmount;
          })
          .slice(0, 10)
          .map(d => ({
            transactionId: d.transactionId,
            type: d.type,
            amount: d.amountDifference,
          })),
      };

      await this.batchRepo.save(batch);

      // Emit completion event
      this.eventEmitter.emit('reconciliation.batch.completed', {
        batchId: batch.id,
        batchReference: batch.batchReference,
        providerId: batch.providerId,
        matchRate: batch.matchRate,
        discrepancyCount: batch.discrepancyCount,
      });

      // Notify if there are discrepancies
      if (matchResult.discrepancies.length > 0) {
        await this.kafkaProducer.emit('notifications.internal', batch.id, {
          type: 'RECONCILIATION_DISCREPANCIES',
          title: 'Reconciliation Completed with Discrepancies',
          message: `Batch ${batch.batchReference} completed with ${matchResult.discrepancies.length} discrepancies requiring attention.`,
          data: {
            batchId: batch.id,
            batchReference: batch.batchReference,
            matchRate: batch.matchRate,
            discrepancyCount: batch.discrepancyCount,
            amountDifference: batch.amountDifference,
          },
          priority: 'medium',
          timestamp: new Date().toISOString(),
        });
      }

      return batch;
    } catch (error) {
      batch.status = BatchStatus.FAILED;
      batch.errorMessage = (error as Error).message;
      batch.completedAt = new Date();
      batch.processingDurationMs = batch.completedAt.getTime() - (batch.startedAt?.getTime() || Date.now());

      await this.batchRepo.save(batch);

      this.logger.error(`Batch ${batchId} failed: ${error.message}`);
      throw error;
    }
  }

  /**
   * Get batch by ID
   */
  async getBatchById(id: string, tenantId?: string): Promise<ReconciliationBatch> {
    const where: any = { id };
    if (tenantId) where.tenantId = tenantId;
    const batch = await this.batchRepo.findOne({
      where,
      relations: ['provider'],
    });

    if (!batch) {
      throw new NotFoundException(`Batch ${id} not found`);
    }

    return batch;
  }

  /**
   * Get batches with filters
   */
  async getBatches(
    filters: {
      providerId?: string;
      tenantId?: string;
      status?: BatchStatus;
      type?: BatchType;
      fromDate?: Date;
      toDate?: Date;
    },
    page = 1,
    limit = 20,
  ): Promise<{ items: ReconciliationBatch[]; total: number }> {
    const query = this.batchRepo.createQueryBuilder('batch');

    if (filters.providerId) {
      query.andWhere('batch.providerId = :providerId', { providerId: filters.providerId });
    }

    if (filters.tenantId) {
      query.andWhere('batch.tenantId = :tenantId', { tenantId: filters.tenantId });
    }

    if (filters.status) {
      query.andWhere('batch.status = :status', { status: filters.status });
    }

    if (filters.type) {
      query.andWhere('batch.type = :type', { type: filters.type });
    }

    if (filters.fromDate) {
      query.andWhere('batch.periodStart >= :fromDate', { fromDate: filters.fromDate });
    }

    if (filters.toDate) {
      query.andWhere('batch.periodEnd <= :toDate', { toDate: filters.toDate });
    }

    query.orderBy('batch.createdAt', 'DESC');

    const total = await query.getCount();
    const items = await query
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    return { items, total };
  }

  /**
   * Get batch summary statistics
   */
  async getBatchSummary(
    providerId?: string,
    tenantId?: string,
    fromDate?: Date,
    toDate?: Date,
  ): Promise<BatchSummary> {
    const query = this.batchRepo.createQueryBuilder('batch');

    if (providerId) {
      query.andWhere('batch.providerId = :providerId', { providerId });
    }

    if (tenantId) {
      query.andWhere('batch.tenantId = :tenantId', { tenantId });
    }

    if (fromDate) {
      query.andWhere('batch.periodStart >= :fromDate', { fromDate });
    }

    if (toDate) {
      query.andWhere('batch.periodEnd <= :toDate', { toDate });
    }

    const batches = await query.getMany();

    const byStatus = Object.values(BatchStatus).reduce((acc, status) => {
      acc[status] = batches.filter(b => b.status === status).length;
      return acc;
    }, {} as Record<BatchStatus, number>);

    const totalMatched = batches.reduce((sum, b) => sum + b.matchedRecords, 0);
    const totalUnmatched = batches.reduce(
      (sum, b) => sum + b.unmatchedInternal + b.unmatchedExternal,
      0,
    );
    const totalDiscrepancies = batches.reduce((sum, b) => sum + b.discrepancyCount, 0);

    const matchRates = batches
      .filter(b => b.matchRate)
      .map(b => parseFloat(b.matchRate));
    const averageMatchRate = matchRates.length > 0
      ? matchRates.reduce((sum, r) => sum + r, 0) / matchRates.length
      : 0;

    const totalAmountReconciled = batches.reduce(
      (sum, b) => sum.plus(b.internalTotalAmount || 0),
      new Decimal(0),
    );

    const totalDifference = batches.reduce(
      (sum, b) => sum.plus(new Decimal(b.amountDifference || 0).abs()),
      new Decimal(0),
    );

    return {
      totalBatches: batches.length,
      byStatus,
      totalMatched,
      totalUnmatched,
      totalDiscrepancies,
      averageMatchRate: Math.round(averageMatchRate * 100) / 100,
      totalAmountReconciled: totalAmountReconciled.toString(),
      totalDifference: totalDifference.toString(),
    };
  }

  /**
   * Get records for a batch
   */
  async getBatchRecords(
    batchId: string,
    page = 1,
    limit = 50,
    tenantId?: string,
  ): Promise<{ items: ReconciliationRecord[]; total: number }> {
    if (tenantId) {
      await this.getBatchById(batchId, tenantId);
    }

    const [items, total] = await this.recordRepo.findAndCount({
      where: { batchId },
      order: { createdAt: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { items, total };
  }

  /**
   * Daily reconciliation job
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async runDailyReconciliation(): Promise<void> {
    this.logger.log('Starting daily reconciliation job...');

    const providers = await this.providerRepo.find({
      where: { isActive: true },
    });

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);

    const yesterdayEnd = new Date(yesterday);
    yesterdayEnd.setHours(23, 59, 59, 999);

    for (const provider of providers) {
      try {
        const batch = await this.createBatch({
          providerId: provider.id,
          periodStart: yesterday,
          periodEnd: yesterdayEnd,
          type: BatchType.DAILY,
          initiatedBy: 'SYSTEM',
        });

        this.logger.log(`Created daily reconciliation batch ${batch.batchReference} for provider ${provider.code}`);

        // In production, would fetch file from provider API
        // For now, log that manual processing is required
        this.logger.log(`Batch ${batch.batchReference} ready for file upload`);
      } catch (error) {
        this.logger.error(`Failed to create batch for provider ${provider.code}: ${error.message}`);
      }
    }
  }

  /**
   * Retry failed batch
   */
  async retryBatch(batchId: string, tenantId?: string): Promise<ReconciliationBatch> {
    const batch = await this.getBatchById(batchId, tenantId);

    if (batch.status !== BatchStatus.FAILED) {
      throw new Error('Only failed batches can be retried');
    }

    // Clean up old records
    await this.recordRepo.delete({ batchId });
    await this.discrepancyRepo.delete({ batchId });

    // Reset batch
    batch.status = BatchStatus.PENDING;
    batch.errorMessage = undefined as any;
    batch.startedAt = undefined as any;
    batch.completedAt = undefined as any;
    batch.processingDurationMs = undefined as any;
    batch.totalInternalRecords = 0;
    batch.totalExternalRecords = 0;
    batch.matchedRecords = 0;
    batch.unmatchedInternal = 0;
    batch.unmatchedExternal = 0;
    batch.discrepancyCount = 0;

    return this.batchRepo.save(batch);
  }
}
