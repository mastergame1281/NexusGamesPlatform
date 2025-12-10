import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { Transaction, TransactionStatus } from '@modules/transactions/entities/transaction.entity';
import {
  ReconciliationBatch,
  BatchStatus,
} from '../entities/reconciliation-batch.entity';
import {
  ReconciliationRecord,
  RecordMatchStatus,
  RecordSource,
} from '../entities/reconciliation-record.entity';
import {
  Discrepancy,
  DiscrepancyType,
  DiscrepancyStatus,
  DiscrepancySeverity,
} from '../entities/discrepancy.entity';
import { ParsedRecord } from '../parsers/base-parser';
import Decimal from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';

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

export interface MatchConfig {
  amountTolerance: number; // Amount difference tolerance (e.g., 0.01 for 1 cent)
  amountTolerancePercent: number; // Percentage tolerance (e.g., 0.001 for 0.1%)
  dateTolerance: number; // Hours difference tolerance
  enableFuzzyMatching: boolean;
  fuzzyThreshold: number; // Minimum confidence for fuzzy match (0-1)
}

@Injectable()
export class MatchingService {
  private readonly logger = new Logger(MatchingService.name);
  private readonly defaultConfig: MatchConfig = {
    amountTolerance: 0.01,
    amountTolerancePercent: 0.001,
    dateTolerance: 24,
    enableFuzzyMatching: true,
    fuzzyThreshold: 0.8,
  };

  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepo: Repository<Transaction>,
    @InjectRepository(ReconciliationBatch)
    private readonly batchRepo: Repository<ReconciliationBatch>,
    @InjectRepository(ReconciliationRecord)
    private readonly recordRepo: Repository<ReconciliationRecord>,
    @InjectRepository(Discrepancy)
    private readonly discrepancyRepo: Repository<Discrepancy>,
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
    const matchConfig = { ...this.defaultConfig, ...config };

    // Load all unmatched records for this batch
    const internalRecords = await this.recordRepo.find({
      where: {
        batchId,
        source: RecordSource.INTERNAL,
        matchStatus: RecordMatchStatus.PENDING,
      },
    });

    const externalRecords = await this.recordRepo.find({
      where: {
        batchId,
        source: RecordSource.EXTERNAL,
        matchStatus: RecordMatchStatus.PENDING,
      },
    });

    const result: MatchResult = {
      matched: [],
      unmatchedInternal: [],
      unmatchedExternal: [],
      discrepancies: [],
    };

    const matchedInternalIds = new Set<string>();
    const matchedExternalIds = new Set<string>();

    // Phase 1: Exact reference matching
    for (const internal of internalRecords) {
      const externalId = internal.rawInternalData?.externalTransactionId;
      if (!externalId) continue;

      const external = externalRecords.find(
        e => e.externalReference === externalId && !matchedExternalIds.has(e.id)
      );

      if (external) {
        const matchResult = await this.processMatch(
          internal,
          external,
          1.0,
          'exact_reference',
          batchId,
          matchConfig,
        );

        if (matchResult.discrepancy) {
          result.discrepancies.push(matchResult.discrepancy);
        }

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

    // Phase 2: Amount + Date matching
    for (const internal of internalRecords) {
      if (matchedInternalIds.has(internal.id)) continue;

      for (const external of externalRecords) {
        if (matchedExternalIds.has(external.id)) continue;

        const confidence = this.calculateMatchConfidence(internal, external, matchConfig);

        if (confidence >= matchConfig.fuzzyThreshold) {
          const matchResult = await this.processMatch(
            internal,
            external,
            confidence,
            'amount_date',
            batchId,
            matchConfig,
          );

          if (matchResult.discrepancy) {
            result.discrepancies.push(matchResult.discrepancy);
          }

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

    // Phase 3: Fuzzy matching for remaining
    if (matchConfig.enableFuzzyMatching) {
      for (const internal of internalRecords) {
        if (matchedInternalIds.has(internal.id)) continue;

        let bestMatch: { external: ReconciliationRecord; confidence: number } | null = null;

        for (const external of externalRecords) {
          if (matchedExternalIds.has(external.id)) continue;

          const confidence = this.calculateFuzzyConfidence(internal, external, matchConfig);

          if (confidence >= matchConfig.fuzzyThreshold && (!bestMatch || confidence > bestMatch.confidence)) {
            bestMatch = { external, confidence };
          }
        }

        if (bestMatch) {
          const matchResult = await this.processMatch(
            internal,
            bestMatch.external,
            bestMatch.confidence,
            'fuzzy',
            batchId,
            matchConfig,
          );

          if (matchResult.discrepancy) {
            result.discrepancies.push(matchResult.discrepancy);
          }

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

    // Collect unmatched records
    for (const internal of internalRecords) {
      if (!matchedInternalIds.has(internal.id)) {
        internal.matchStatus = RecordMatchStatus.UNMATCHED;
        await this.recordRepo.save(internal);
        result.unmatchedInternal.push(internal);

        // Create discrepancy for missing external
        const discrepancy = await this.createDiscrepancy(
          batchId,
          internal.id,
          DiscrepancyType.MISSING_EXTERNAL,
          internal,
          null,
        );
        result.discrepancies.push(discrepancy);
      }
    }

    for (const external of externalRecords) {
      if (!matchedExternalIds.has(external.id)) {
        external.matchStatus = RecordMatchStatus.UNMATCHED;
        await this.recordRepo.save(external);
        result.unmatchedExternal.push(external);

        // Create discrepancy for missing internal
        const discrepancy = await this.createDiscrepancy(
          batchId,
          external.id,
          DiscrepancyType.MISSING_INTERNAL,
          null,
          external,
        );
        result.discrepancies.push(discrepancy);
      }
    }

    return result;
  }

  /**
   * Calculate match confidence based on amount and date
   */
  private calculateMatchConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    let confidence = 0;

    // Amount comparison (50% weight)
    const internalAmount = new Decimal(internal.internalAmount || 0);
    const externalAmount = new Decimal(external.externalAmount || 0);
    const amountDiff = internalAmount.minus(externalAmount).abs();

    if (amountDiff.lte(config.amountTolerance)) {
      confidence += 0.5;
    } else {
      const percentDiff = internalAmount.gt(0)
        ? amountDiff.div(internalAmount).toNumber()
        : 1;
      if (percentDiff <= config.amountTolerancePercent) {
        confidence += 0.4;
      }
    }

    // Date comparison (30% weight)
    if (internal.internalDate && external.externalDate) {
      const hoursDiff = Math.abs(
        internal.internalDate.getTime() - external.externalDate.getTime()
      ) / (1000 * 60 * 60);

      if (hoursDiff <= config.dateTolerance) {
        confidence += 0.3 * (1 - hoursDiff / config.dateTolerance);
      }
    }

    // Currency match (10% weight)
    if (internal.internalCurrency === external.externalCurrency) {
      confidence += 0.1;
    }

    // Type match (10% weight)
    if (internal.internalType === external.externalType) {
      confidence += 0.1;
    }

    return confidence;
  }

  /**
   * Calculate fuzzy match confidence with additional heuristics
   */
  private calculateFuzzyConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    let confidence = this.calculateMatchConfidence(internal, external, config);

    // Additional fuzzy matching signals
    // Check for similar reference patterns
    if (internal.internalReference && external.externalReference) {
      const similarity = this.stringSimilarity(
        internal.internalReference,
        external.externalReference,
      );
      confidence += similarity * 0.1;
    }

    return Math.min(confidence, 1.0);
  }

  /**
   * Simple string similarity (Levenshtein-based)
   */
  private stringSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    if (!a || !b) return 0;

    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;

    if (longer.length === 0) return 1;

    const editDistance = this.levenshteinDistance(longer.toLowerCase(), shorter.toLowerCase());
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(a: string, b: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[b.length][a.length];
  }

  /**
   * Process a match and create records
   */
  private async processMatch(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    confidence: number,
    method: string,
    batchId: string,
    config: MatchConfig,
  ): Promise<{ discrepancy: Discrepancy | null }> {
    const internalAmount = new Decimal(internal.internalAmount || 0);
    const externalAmount = new Decimal(external.externalAmount || 0);
    const amountDiff = internalAmount.minus(externalAmount);

    const hoursDiff = internal.internalDate && external.externalDate
      ? Math.abs(internal.internalDate.getTime() - external.externalDate.getTime()) / (1000 * 60 * 60)
      : 0;

    // Determine if there's a discrepancy
    let discrepancy: Discrepancy | null = null;
    let matchStatus = RecordMatchStatus.MATCHED;

    if (amountDiff.abs().gt(config.amountTolerance)) {
      discrepancy = await this.createDiscrepancy(
        batchId,
        internal.id,
        DiscrepancyType.AMOUNT_MISMATCH,
        internal,
        external,
      );
      matchStatus = RecordMatchStatus.DISCREPANCY;
    } else if (internal.internalStatus !== external.externalStatus) {
      discrepancy = await this.createDiscrepancy(
        batchId,
        internal.id,
        DiscrepancyType.STATUS_MISMATCH,
        internal,
        external,
      );
      matchStatus = RecordMatchStatus.DISCREPANCY;
    } else if (hoursDiff > config.dateTolerance) {
      discrepancy = await this.createDiscrepancy(
        batchId,
        internal.id,
        DiscrepancyType.DATE_MISMATCH,
        internal,
        external,
      );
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

    return { discrepancy };
  }

  /**
   * Create a discrepancy record
   */
  private async createDiscrepancy(
    batchId: string,
    recordId: string,
    type: DiscrepancyType,
    internal: ReconciliationRecord | null,
    external: ReconciliationRecord | null,
  ): Promise<Discrepancy> {
    const batch = await this.batchRepo.findOne({ where: { id: batchId } });

    const internalAmount = internal?.internalAmount
      ? new Decimal(internal.internalAmount)
      : new Decimal(0);
    const externalAmount = external?.externalAmount
      ? new Decimal(external.externalAmount)
      : new Decimal(0);

    const discrepancy = this.discrepancyRepo.create({
      batchId,
      recordId,
      discrepancyReference: `DISC-${uuidv4().substring(0, 8).toUpperCase()}`,
      type,
      status: DiscrepancyStatus.OPEN,
      severity: this.determineSeverity(type, internalAmount, externalAmount),
      providerId: batch?.providerId || '',
      tenantId: batch?.tenantId,
      description: this.generateDescription(type, internal, external),
      transactionId: internal?.transactionId,
      externalReference: external?.externalReference,
      internalAmount: internal?.internalAmount,
      externalAmount: external?.externalAmount,
      amountDifference: internalAmount.minus(externalAmount).toString(),
      currency: internal?.internalCurrency || external?.externalCurrency || 'USD',
      transactionDate: internal?.internalDate || external?.externalDate,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
      auditTrail: [{
        action: 'CREATED',
        performedBy: 'SYSTEM',
        performedAt: new Date(),
        previousStatus: '',
        newStatus: DiscrepancyStatus.OPEN,
        details: { type, matchingBatch: batchId },
      }],
    } as any);

    return this.discrepancyRepo.save(discrepancy as any);
  }

  /**
   * Determine discrepancy severity
   */
  private determineSeverity(
    type: DiscrepancyType,
    internalAmount: Decimal,
    externalAmount: Decimal,
  ): DiscrepancySeverity {
    const diff = internalAmount.minus(externalAmount).abs();

    if (type === DiscrepancyType.MISSING_INTERNAL || type === DiscrepancyType.MISSING_EXTERNAL) {
      if (diff.gte(10000)) return DiscrepancySeverity.CRITICAL;
      if (diff.gte(1000)) return DiscrepancySeverity.HIGH;
      if (diff.gte(100)) return DiscrepancySeverity.MEDIUM;
      return DiscrepancySeverity.LOW;
    }

    if (type === DiscrepancyType.AMOUNT_MISMATCH) {
      if (diff.gte(1000)) return DiscrepancySeverity.CRITICAL;
      if (diff.gte(100)) return DiscrepancySeverity.HIGH;
      if (diff.gte(10)) return DiscrepancySeverity.MEDIUM;
      return DiscrepancySeverity.LOW;
    }

    return DiscrepancySeverity.MEDIUM;
  }

  /**
   * Generate discrepancy description
   */
  private generateDescription(
    type: DiscrepancyType,
    internal: ReconciliationRecord | null,
    external: ReconciliationRecord | null,
  ): string {
    switch (type) {
      case DiscrepancyType.MISSING_INTERNAL:
        return `External transaction ${external?.externalReference} not found in internal records. Amount: ${external?.externalAmount} ${external?.externalCurrency}`;

      case DiscrepancyType.MISSING_EXTERNAL:
        return `Internal transaction ${internal?.internalReference} not found in provider records. Amount: ${internal?.internalAmount} ${internal?.internalCurrency}`;

      case DiscrepancyType.AMOUNT_MISMATCH:
        return `Amount mismatch: Internal ${internal?.internalAmount} vs External ${external?.externalAmount} ${internal?.internalCurrency}`;

      case DiscrepancyType.STATUS_MISMATCH:
        return `Status mismatch: Internal '${internal?.internalStatus}' vs External '${external?.externalStatus}'`;

      case DiscrepancyType.DATE_MISMATCH:
        return `Date mismatch: Internal ${internal?.internalDate?.toISOString()} vs External ${external?.externalDate?.toISOString()}`;

      default:
        return `Discrepancy detected between internal and external records`;
    }
  }

  /**
   * Manual match two records
   */
  async manualMatch(
    internalRecordId: string,
    externalRecordId: string,
    matchedBy: string,
  ): Promise<void> {
    const internal = await this.recordRepo.findOne({ where: { id: internalRecordId } });
    const external = await this.recordRepo.findOne({ where: { id: externalRecordId } });

    if (!internal || !external) {
      throw new Error('Records not found');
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

    // Mark transaction as reconciled
    if (internal.transactionId) {
      await this.transactionRepo.update(internal.transactionId, {
        reconciled: true,
        reconciledAt: new Date(),
      });
    }
  }
}
