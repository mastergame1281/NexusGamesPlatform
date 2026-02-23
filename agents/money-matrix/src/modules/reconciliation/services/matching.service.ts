import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import { ReconciliationRecord, RecordMatchStatus, RecordSource } from '../entities/reconciliation-record.entity';
import { Discrepancy, DiscrepancyType } from '../entities/discrepancy.entity';
import { ParsedRecord } from '../parsers/base-parser';
import { MatchConfidenceCalculator, MatchConfig, DEFAULT_MATCH_CONFIG } from './match-confidence.service';
import { DiscrepancyFactory } from './discrepancy-factory.service';

export interface MatchResult {
  matched: Array<{
    internalRecord: ReconciliationRecord;
    externalRecord: ReconciliationRecord;
    confidence: number;
    method: string;
  }>;
  unmatchedInternal: ReconciliationRecord[];
  unmatchedExternal: ReconciliationRecord[];
  discrepancies: Discrepancy[];
}

// Re-export for backward compatibility
export { MatchConfig, DEFAULT_MATCH_CONFIG } from './match-confidence.service';

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(ReconciliationRecord)
    private readonly recordRepo: Repository<ReconciliationRecord>,
    private readonly confidenceCalculator: MatchConfidenceCalculator,
    private readonly discrepancyFactory: DiscrepancyFactory,
  ) {}

  /**
   * Load internal transactions for reconciliation period
   */
  async loadInternalRecords(
    batchId: string,
    providerId: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<ReconciliationRecord[]> {
    const transactions = await this.transactionRepo.find({
      where: {
        providerId,
        status: In([TransactionStatus.SUCCESS, TransactionStatus.REFUNDED]),
        completedAt: Between(periodStart, periodEnd),
      },
    });

    const records: ReconciliationRecord[] = [];

    for (const tx of transactions) {
      const record = this.recordRepo.create({
        batchId,
        transactionId: tx.id,
        source: RecordSource.INTERNAL,
        matchStatus: RecordMatchStatus.PENDING,
        internalReference: tx.id,
        internalAmount: tx.amount,
        internalCurrency: tx.currency,
        internalStatus: tx.status,
        internalDate: tx.completedAt,
        internalType: tx.type,
        rawInternalData: {
          id: tx.id,
          externalTransactionId: tx.externalTransactionId,
          paymentMethod: tx.paymentMethod,
          userId: tx.userId,
          fee: tx.fee,
          netAmount: tx.netAmount,
        },
      });

      records.push(await this.recordRepo.save(record));
    }

    return records;
  }

  /**
   * Load external records from parsed provider data
   */
  async loadExternalRecords(
    batchId: string,
    parsedRecords: ParsedRecord[],
  ): Promise<ReconciliationRecord[]> {
    const records: ReconciliationRecord[] = [];

    for (const parsed of parsedRecords) {
      const record = this.recordRepo.create({
        batchId,
        source: RecordSource.EXTERNAL,
        matchStatus: RecordMatchStatus.PENDING,
        externalReference: parsed.externalReference,
        externalAmount: parsed.amount,
        externalCurrency: parsed.currency,
        externalStatus: parsed.status,
        externalDate: parsed.date,
        externalType: parsed.type,
        rawExternalData: parsed.rawData,
      });

      records.push(await this.recordRepo.save(record));
    }

    return records;
  }

  /**
   * Perform matching between internal and external records
   */
  async matchRecords(
    batchId: string,
    config: Partial<MatchConfig> = {},
  ): Promise<MatchResult> {
    const matchConfig = { ...DEFAULT_MATCH_CONFIG, ...config };

    const internalRecords = await this.loadUnmatchedRecords(batchId, RecordSource.INTERNAL);
    const externalRecords = await this.loadUnmatchedRecords(batchId, RecordSource.EXTERNAL);

    const result: MatchResult = {
      matched: [],
      unmatchedInternal: [],
      unmatchedExternal: [],
      discrepancies: [],
    };

    const matchedInternalIds = new Set<string>();
    const matchedExternalIds = new Set<string>();

    // Phase 1: Exact reference matching
    await this.performExactMatching(
      internalRecords, externalRecords, batchId, matchConfig,
      result, matchedInternalIds, matchedExternalIds
    );

    // Phase 2: Amount + Date matching
    await this.performAmountDateMatching(
      internalRecords, externalRecords, batchId, matchConfig,
      result, matchedInternalIds, matchedExternalIds
    );

    // Phase 3: Fuzzy matching
    if (matchConfig.enableFuzzyMatching) {
      await this.performFuzzyMatching(
        internalRecords, externalRecords, batchId, matchConfig,
        result, matchedInternalIds, matchedExternalIds
      );
    }

    // Collect unmatched records
    await this.processUnmatchedRecords(
      internalRecords, externalRecords, batchId,
      result, matchedInternalIds, matchedExternalIds
    );

    return result;
  }

  /**
   * Manual match two records
   */
  async manualMatch(
    internalRecordId: string,
    externalRecordId: string,
    matchedBy: string,
    tenantId?: string,
  ): Promise<void> {
    const internal = await this.recordRepo.findOne({
      where: { id: internalRecordId },
      relations: ['batch'],
    });
    const external = await this.recordRepo.findOne({
      where: { id: externalRecordId },
      relations: ['batch'],
    });

    if (!internal || !external) {
      throw new Error('Records not found');
    }

    if (tenantId) {
      if ((internal as any).batch?.tenantId !== tenantId || (external as any).batch?.tenantId !== tenantId) {
        throw new Error('Records not found');
      }
    }

    internal.matchStatus = RecordMatchStatus.MANUALLY_MATCHED;
    internal.matchedRecordId = external.id;
    internal.matchConfidence = '1.00';
    internal.matchMethod = 'manual';
    internal.matchedAt = new Date();
    internal.matchedBy = matchedBy;

    external.matchStatus = RecordMatchStatus.MANUALLY_MATCHED;
    external.matchedRecordId = internal.id;
    external.matchConfidence = '1.00';
    external.matchMethod = 'manual';
    external.matchedAt = new Date();
    external.matchedBy = matchedBy;

    await this.recordRepo.save([internal, external]);

    if (internal.transactionId) {
      await this.transactionRepo.update(internal.transactionId, {
        reconciled: true,
        reconciledAt: new Date(),
      });
    }
  }

  /**
   * Load unmatched records for a batch
   */
  private async loadUnmatchedRecords(
    batchId: string,
    source: RecordSource,
  ): Promise<ReconciliationRecord[]> {
    return this.recordRepo.find({
      where: {
        batchId,
        source,
        matchStatus: RecordMatchStatus.PENDING,
      },
    });
  }

  /**
   * Phase 1: Exact reference matching
   */
  private async performExactMatching(
    internalRecords: ReconciliationRecord[],
    externalRecords: ReconciliationRecord[],
    batchId: string,
    config: MatchConfig,
    result: MatchResult,
    matchedInternalIds: Set<string>,
    matchedExternalIds: Set<string>,
  ): Promise<void> {
    for (const internal of internalRecords) {
      const externalId = internal.rawInternalData?.externalTransactionId;
      if (!externalId) continue;

      const external = externalRecords.find(
        e => e.externalReference === externalId && !matchedExternalIds.has(e.id)
      );

      if (external) {
        const discrepancy = await this.processMatch(internal, external, 1.0, 'exact_reference', batchId, config);
        if (discrepancy) result.discrepancies.push(discrepancy);

        result.matched.push({
          internalRecord: internal,
          externalRecord: external,
          confidence: 1.0,
          method: 'exact_reference',
        });

        matchedInternalIds.add(internal.id);
        matchedExternalIds.add(external.id);
      }
    }
  }

  /**
   * Phase 2: Amount + Date matching
   */
  private async performAmountDateMatching(
    internalRecords: ReconciliationRecord[],
    externalRecords: ReconciliationRecord[],
    batchId: string,
    config: MatchConfig,
    result: MatchResult,
    matchedInternalIds: Set<string>,
    matchedExternalIds: Set<string>,
  ): Promise<void> {
    for (const internal of internalRecords) {
      if (matchedInternalIds.has(internal.id)) continue;

      for (const external of externalRecords) {
        if (matchedExternalIds.has(external.id)) continue;

        const confidence = this.confidenceCalculator.calculateMatchConfidence(internal, external, config);

        if (confidence >= config.fuzzyThreshold) {
          const discrepancy = await this.processMatch(internal, external, confidence, 'amount_date', batchId, config);
          if (discrepancy) result.discrepancies.push(discrepancy);

          result.matched.push({
            internalRecord: internal,
            externalRecord: external,
            confidence,
            method: 'amount_date',
          });

          matchedInternalIds.add(internal.id);
          matchedExternalIds.add(external.id);
          break;
        }
      }
    }
  }

  /**
   * Phase 3: Fuzzy matching
   */
  private async performFuzzyMatching(
    internalRecords: ReconciliationRecord[],
    externalRecords: ReconciliationRecord[],
    batchId: string,
    config: MatchConfig,
    result: MatchResult,
    matchedInternalIds: Set<string>,
    matchedExternalIds: Set<string>,
  ): Promise<void> {
    for (const internal of internalRecords) {
      if (matchedInternalIds.has(internal.id)) continue;

      let bestMatch: { external: ReconciliationRecord; confidence: number } | null = null;

      for (const external of externalRecords) {
        if (matchedExternalIds.has(external.id)) continue;

        const confidence = this.confidenceCalculator.calculateFuzzyConfidence(internal, external, config);

        if (confidence >= config.fuzzyThreshold && (!bestMatch || confidence > bestMatch.confidence)) {
          bestMatch = { external, confidence };
        }
      }

      if (bestMatch) {
        const discrepancy = await this.processMatch(internal, bestMatch.external, bestMatch.confidence, 'fuzzy', batchId, config);
        if (discrepancy) result.discrepancies.push(discrepancy);

        result.matched.push({
          internalRecord: internal,
          externalRecord: bestMatch.external,
          confidence: bestMatch.confidence,
          method: 'fuzzy',
        });

        matchedInternalIds.add(internal.id);
        matchedExternalIds.add(bestMatch.external.id);
      }
    }
  }

  /**
   * Process unmatched records and create discrepancies
   */
  private async processUnmatchedRecords(
    internalRecords: ReconciliationRecord[],
    externalRecords: ReconciliationRecord[],
    batchId: string,
    result: MatchResult,
    matchedInternalIds: Set<string>,
    matchedExternalIds: Set<string>,
  ): Promise<void> {
    for (const internal of internalRecords) {
      if (!matchedInternalIds.has(internal.id)) {
        internal.matchStatus = RecordMatchStatus.UNMATCHED;
        await this.recordRepo.save(internal);
        result.unmatchedInternal.push(internal);

        const discrepancy = await this.discrepancyFactory.createMissingExternalDiscrepancy(batchId, internal);
        result.discrepancies.push(discrepancy);
      }
    }

    for (const external of externalRecords) {
      if (!matchedExternalIds.has(external.id)) {
        external.matchStatus = RecordMatchStatus.UNMATCHED;
        await this.recordRepo.save(external);
        result.unmatchedExternal.push(external);

        const discrepancy = await this.discrepancyFactory.createMissingInternalDiscrepancy(batchId, external);
        result.discrepancies.push(discrepancy);
      }
    }
  }

  /**
   * Process a match and create discrepancy if needed
   */
  private async processMatch(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    confidence: number,
    method: string,
    batchId: string,
    config: MatchConfig,
  ): Promise<Discrepancy | null> {
    const amountDiff = this.confidenceCalculator.calculateAmountDifference(internal, external);
    const hoursDiff = this.confidenceCalculator.calculateHoursDifference(internal.internalDate, external.externalDate);

    let discrepancy: Discrepancy | null = null;
    let matchStatus = RecordMatchStatus.MATCHED;

    // Check for discrepancies
    if (!this.confidenceCalculator.isAmountWithinTolerance(internal, external, config)) {
      discrepancy = await this.discrepancyFactory.createAmountMismatchDiscrepancy(batchId, internal, external);
      matchStatus = RecordMatchStatus.DISCREPANCY;
    } else if (internal.internalStatus !== external.externalStatus) {
      discrepancy = await this.discrepancyFactory.createStatusMismatchDiscrepancy(batchId, internal, external);
      matchStatus = RecordMatchStatus.DISCREPANCY;
    } else if (hoursDiff > config.dateTolerance) {
      discrepancy = await this.discrepancyFactory.createDateMismatchDiscrepancy(batchId, internal, external);
      matchStatus = RecordMatchStatus.PARTIAL_MATCH;
    }

    // Update records
    internal.matchStatus = matchStatus;
    internal.matchedRecordId = external.id;
    internal.matchConfidence = confidence.toFixed(2);
    internal.matchMethod = method;
    internal.matchedAt = new Date();
    internal.amountDifference = amountDiff.toString();
    internal.dateDifferenceHours = Math.round(hoursDiff);
    internal.statusMismatch = internal.internalStatus !== external.externalStatus;

    external.matchStatus = matchStatus;
    external.matchedRecordId = internal.id;
    external.matchConfidence = confidence.toFixed(2);
    external.matchMethod = method;
    external.matchedAt = new Date();

    await this.recordRepo.save([internal, external]);

    // Mark transaction as reconciled
    if (internal.transactionId && matchStatus === RecordMatchStatus.MATCHED) {
      await this.transactionRepo.update(internal.transactionId, {
        reconciled: true,
        reconciledAt: new Date(),
      });
    }

    return discrepancy;
  }
}
