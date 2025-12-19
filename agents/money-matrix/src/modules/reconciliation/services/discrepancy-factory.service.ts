import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReconciliationBatch } from '../entities/reconciliation-batch.entity';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity';
import {
  Discrepancy,
  DiscrepancyType,
  DiscrepancyStatus,
  DiscrepancySeverity,
} from '../entities/discrepancy.entity';
import Decimal from 'decimal.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * Factory service for creating and configuring discrepancy records
 */
@Injectable()
export class DiscrepancyFactory {
  constructor(
    @InjectRepository(ReconciliationBatch)
    private readonly batchRepo: Repository<ReconciliationBatch>,
    @InjectRepository(Discrepancy)
    private readonly discrepancyRepo: Repository<Discrepancy>,
  ) {}

  /**
   * Create a discrepancy record
   */
  async createDiscrepancy(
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
      discrepancyReference: this.generateReference(),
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
      dueDate: this.calculateDueDate(),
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
   * Generate unique discrepancy reference
   */
  generateReference(): string {
    return `DISC-${uuidv4().substring(0, 8).toUpperCase()}`;
  }

  /**
   * Calculate due date (default: 7 days from now)
   */
  calculateDueDate(daysFromNow = 7): Date {
    return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  }

  /**
   * Determine discrepancy severity based on type and amounts
   */
  determineSeverity(
    type: DiscrepancyType,
    internalAmount: Decimal,
    externalAmount: Decimal,
  ): DiscrepancySeverity {
    const diff = internalAmount.minus(externalAmount).abs();

    if (type === DiscrepancyType.MISSING_INTERNAL || type === DiscrepancyType.MISSING_EXTERNAL) {
      return this.getSeverityByAmount(diff, [10000, 1000, 100]);
    }

    if (type === DiscrepancyType.AMOUNT_MISMATCH) {
      return this.getSeverityByAmount(diff, [1000, 100, 10]);
    }

    return DiscrepancySeverity.MEDIUM;
  }

  /**
   * Get severity based on amount thresholds
   */
  private getSeverityByAmount(
    amount: Decimal,
    thresholds: [number, number, number],
  ): DiscrepancySeverity {
    const [critical, high, medium] = thresholds;

    if (amount.gte(critical)) return DiscrepancySeverity.CRITICAL;
    if (amount.gte(high)) return DiscrepancySeverity.HIGH;
    if (amount.gte(medium)) return DiscrepancySeverity.MEDIUM;
    return DiscrepancySeverity.LOW;
  }

  /**
   * Generate human-readable discrepancy description
   */
  generateDescription(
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
   * Create discrepancy for missing external record
   */
  async createMissingExternalDiscrepancy(
    batchId: string,
    internal: ReconciliationRecord,
  ): Promise<Discrepancy> {
    return this.createDiscrepancy(
      batchId,
      internal.id,
      DiscrepancyType.MISSING_EXTERNAL,
      internal,
      null,
    );
  }

  /**
   * Create discrepancy for missing internal record
   */
  async createMissingInternalDiscrepancy(
    batchId: string,
    external: ReconciliationRecord,
  ): Promise<Discrepancy> {
    return this.createDiscrepancy(
      batchId,
      external.id,
      DiscrepancyType.MISSING_INTERNAL,
      null,
      external,
    );
  }

  /**
   * Create discrepancy for amount mismatch
   */
  async createAmountMismatchDiscrepancy(
    batchId: string,
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
  ): Promise<Discrepancy> {
    return this.createDiscrepancy(
      batchId,
      internal.id,
      DiscrepancyType.AMOUNT_MISMATCH,
      internal,
      external,
    );
  }

  /**
   * Create discrepancy for status mismatch
   */
  async createStatusMismatchDiscrepancy(
    batchId: string,
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
  ): Promise<Discrepancy> {
    return this.createDiscrepancy(
      batchId,
      internal.id,
      DiscrepancyType.STATUS_MISMATCH,
      internal,
      external,
    );
  }

  /**
   * Create discrepancy for date mismatch
   */
  async createDateMismatchDiscrepancy(
    batchId: string,
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
  ): Promise<Discrepancy> {
    return this.createDiscrepancy(
      batchId,
      internal.id,
      DiscrepancyType.DATE_MISMATCH,
      internal,
      external,
    );
  }
}
