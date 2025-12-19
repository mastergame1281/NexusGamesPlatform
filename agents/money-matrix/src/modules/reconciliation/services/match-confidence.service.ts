import { Injectable } from '@nestjs/common';
import { ReconciliationRecord } from '../entities/reconciliation-record.entity';
import Decimal from 'decimal.js';

export interface MatchConfig {
  amountTolerance: number;
  amountTolerancePercent: number;
  dateTolerance: number;
  enableFuzzyMatching: boolean;
  fuzzyThreshold: number;
}

export const DEFAULT_MATCH_CONFIG: MatchConfig = {
  amountTolerance: 0.01,
  amountTolerancePercent: 0.001,
  dateTolerance: 24,
  enableFuzzyMatching: true,
  fuzzyThreshold: 0.8,
};

/**
 * Service for calculating match confidence between reconciliation records
 */
@Injectable()
export class MatchConfidenceCalculator {
  /**
   * Calculate match confidence based on amount and date
   */
  calculateMatchConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    let confidence = 0;

    // Amount comparison (50% weight)
    confidence += this.calculateAmountConfidence(internal, external, config);

    // Date comparison (30% weight)
    confidence += this.calculateDateConfidence(internal, external, config);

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
  calculateFuzzyConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    let confidence = this.calculateMatchConfidence(internal, external, config);

    // Additional fuzzy matching signals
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
   * Calculate amount-based confidence (50% weight max)
   */
  private calculateAmountConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    const internalAmount = new Decimal(internal.internalAmount || 0);
    const externalAmount = new Decimal(external.externalAmount || 0);
    const amountDiff = internalAmount.minus(externalAmount).abs();

    if (amountDiff.lte(config.amountTolerance)) {
      return 0.5;
    }

    const percentDiff = internalAmount.gt(0)
      ? amountDiff.div(internalAmount).toNumber()
      : 1;

    if (percentDiff <= config.amountTolerancePercent) {
      return 0.4;
    }

    return 0;
  }

  /**
   * Calculate date-based confidence (30% weight max)
   */
  private calculateDateConfidence(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): number {
    if (!internal.internalDate || !external.externalDate) {
      return 0;
    }

    const hoursDiff = Math.abs(
      internal.internalDate.getTime() - external.externalDate.getTime()
    ) / (1000 * 60 * 60);

    if (hoursDiff <= config.dateTolerance) {
      return 0.3 * (1 - hoursDiff / config.dateTolerance);
    }

    return 0;
  }

  /**
   * Calculate hours difference between two dates
   */
  calculateHoursDifference(date1: Date | null, date2: Date | null): number {
    if (!date1 || !date2) return 0;
    return Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60);
  }

  /**
   * Calculate amount difference between records
   */
  calculateAmountDifference(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
  ): Decimal {
    const internalAmount = new Decimal(internal.internalAmount || 0);
    const externalAmount = new Decimal(external.externalAmount || 0);
    return internalAmount.minus(externalAmount);
  }

  /**
   * Check if amounts are within tolerance
   */
  isAmountWithinTolerance(
    internal: ReconciliationRecord,
    external: ReconciliationRecord,
    config: MatchConfig,
  ): boolean {
    const diff = this.calculateAmountDifference(internal, external).abs();
    return diff.lte(config.amountTolerance);
  }

  /**
   * Simple string similarity (Levenshtein-based)
   */
  stringSimilarity(a: string, b: string): number {
    if (a === b) return 1;
    if (!a || !b) return 0;

    const longer = a.length > b.length ? a : b;
    const shorter = a.length > b.length ? b : a;

    if (longer.length === 0) return 1;

    const editDistance = this.levenshteinDistance(longer.toLowerCase(), shorter.toLowerCase());
    return (longer.length - editDistance) / longer.length;
  }

  /**
   * Levenshtein distance calculation
   */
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
}
