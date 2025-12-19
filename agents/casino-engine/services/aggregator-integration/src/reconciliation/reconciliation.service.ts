import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import { AggregatorService } from '../aggregator/aggregator.service';
import { GscTransaction } from '../entities/gsc-transaction.entity';
import { Wager } from '../aggregator/base-aggregator.adapter';

export interface ReconciliationReport {
  period: {
    start: number;
    end: number;
  };
  gscWagers: number;
  localTransactions: number;
  matched: number;
  mismatched: MismatchedWager[];
  missing: {
    inGsc: string[];
    inLocal: string[];
  };
  summary: {
    gscTotalBet: number;
    gscTotalWin: number;
    localTotalBet: number;
    localTotalWin: number;
    betDifference: number;
    winDifference: number;
  };
}

export interface MismatchedWager {
  wagerCode: string;
  gsc: {
    betAmount: number;
    prizeAmount: number;
    status: string;
  };
  local: {
    betAmount: number;
    prizeAmount: number;
    status: string;
  };
}

export interface ResolutionResult {
  resolved: number;
  failed: number;
  manual: ManualResolution[];
}

export interface ManualResolution {
  wagerCode: string;
  reason: string;
  action: string;
}

@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    private aggregatorService: AggregatorService,
    @InjectRepository(GscTransaction)
    private gscTransactionRepository: Repository<GscTransaction>
  ) {}

  /**
   * Reconcile transactions for a time period
   */
  async reconcilePeriod(startTime: number, endTime: number): Promise<ReconciliationReport> {
    const report: ReconciliationReport = {
      period: { start: startTime, end: endTime },
      gscWagers: 0,
      localTransactions: 0,
      matched: 0,
      mismatched: [],
      missing: {
        inGsc: [],
        inLocal: []
      },
      summary: {
        gscTotalBet: 0,
        gscTotalWin: 0,
        localTotalBet: 0,
        localTotalWin: 0,
        betDifference: 0,
        winDifference: 0
      }
    };

    // 1. Fetch wagers from GSC
    const gscWagers = await this.fetchAllGscWagers(startTime, endTime);
    report.gscWagers = gscWagers.length;

    // 2. Get local GSC transactions for period
    const startDate = new Date(startTime * 1000);
    const endDate = new Date(endTime * 1000);

    const localTxs = await this.gscTransactionRepository.find({
      where: {
        createdAt: Between(startDate, endDate)
      }
    });
    report.localTransactions = localTxs.length;

    // 3. Create lookup maps
    const gscMap = new Map<string, Wager>();
    for (const wager of gscWagers) {
      gscMap.set(wager.code, wager);
      report.summary.gscTotalBet += wager.betAmount;
      report.summary.gscTotalWin += wager.prizeAmount;
    }

    const localMap = new Map<string, GscTransaction>();
    for (const tx of localTxs) {
      // Group by wager code, use latest
      const existing = localMap.get(tx.wagerCode);
      if (!existing || tx.createdAt > existing.createdAt) {
        localMap.set(tx.wagerCode, tx);
      }
    }

    // Calculate local totals
    for (const tx of localMap.values()) {
      report.summary.localTotalBet += Number(tx.betAmount);
      report.summary.localTotalWin += Number(tx.prizeAmount);
    }

    // 4. Compare records
    for (const [wagerCode, gscWager] of gscMap) {
      const localTx = localMap.get(wagerCode);

      if (!localTx) {
        report.missing.inLocal.push(wagerCode);
        continue;
      }

      // Compare amounts
      const betMatch = Math.abs(gscWager.betAmount - Number(localTx.betAmount)) < 0.01;
      const prizeMatch = Math.abs(gscWager.prizeAmount - Number(localTx.prizeAmount)) < 0.01;
      const statusMatch = gscWager.status === localTx.wagerStatus;

      if (!betMatch || !prizeMatch || !statusMatch) {
        report.mismatched.push({
          wagerCode,
          gsc: {
            betAmount: gscWager.betAmount,
            prizeAmount: gscWager.prizeAmount,
            status: gscWager.status
          },
          local: {
            betAmount: Number(localTx.betAmount),
            prizeAmount: Number(localTx.prizeAmount),
            status: localTx.wagerStatus
          }
        });
      } else {
        report.matched++;

        // Mark as reconciled
        await this.gscTransactionRepository.update(localTx.id, {
          reconciled: true,
          reconciledAt: new Date()
        });
      }
    }

    // 5. Find transactions in local but not in GSC
    for (const [wagerCode] of localMap) {
      if (!gscMap.has(wagerCode)) {
        report.missing.inGsc.push(wagerCode);
      }
    }

    // Calculate differences
    report.summary.betDifference = report.summary.gscTotalBet - report.summary.localTotalBet;
    report.summary.winDifference = report.summary.gscTotalWin - report.summary.localTotalWin;

    this.logger.log(
      `Reconciliation complete: matched=${report.matched}, mismatched=${report.mismatched.length}, ` +
      `missing_local=${report.missing.inLocal.length}, missing_gsc=${report.missing.inGsc.length}`
    );

    return report;
  }

  /**
   * Fetch all wagers from GSC for a period (handles pagination)
   */
  private async fetchAllGscWagers(startTime: number, endTime: number): Promise<Wager[]> {
    const allWagers: Wager[] = [];
    const gscAdapter = this.aggregatorService.getGscAdapter();

    let page = 1;
    const pageSize = 1000;
    let hasMore = true;

    while (hasMore) {
      const response = await gscAdapter.getWagerList({
        startTime,
        endTime,
        page,
        pageSize
      });

      allWagers.push(...response.wagers);
      hasMore = allWagers.length < response.totalCount;
      page++;

      // Safety limit
      if (page > 100) {
        this.logger.warn('Reached page limit during wager fetch');
        break;
      }
    }

    return allWagers;
  }

  /**
   * Auto-resolve discrepancies where possible
   */
  async autoResolveDiscrepancies(report: ReconciliationReport): Promise<ResolutionResult> {
    const result: ResolutionResult = {
      resolved: 0,
      failed: 0,
      manual: []
    };

    for (const mismatch of report.mismatched) {
      try {
        // Case 1: GSC settled but local shows BET
        if (mismatch.gsc.status === 'SETTLED' && mismatch.local.status === 'BET') {
          result.manual.push({
            wagerCode: mismatch.wagerCode,
            reason: 'Missing settlement callback',
            action: 'Verify with GSC and process deposit if confirmed'
          });
          continue;
        }

        // Case 2: Amount mismatch
        if (mismatch.gsc.betAmount !== mismatch.local.betAmount) {
          result.manual.push({
            wagerCode: mismatch.wagerCode,
            reason: 'Bet amount mismatch',
            action: `GSC: ${mismatch.gsc.betAmount}, Local: ${mismatch.local.betAmount}`
          });
          continue;
        }

        // Case 3: Prize mismatch
        if (mismatch.gsc.prizeAmount !== mismatch.local.prizeAmount) {
          result.manual.push({
            wagerCode: mismatch.wagerCode,
            reason: 'Prize amount mismatch',
            action: `GSC: ${mismatch.gsc.prizeAmount}, Local: ${mismatch.local.prizeAmount}`
          });
          continue;
        }

        result.failed++;
      } catch (error) {
        this.logger.error(`Failed to resolve ${mismatch.wagerCode}`, error);
        result.failed++;
      }
    }

    // Handle missing in local
    for (const wagerCode of report.missing.inLocal) {
      result.manual.push({
        wagerCode,
        reason: 'Transaction exists in GSC but not locally',
        action: 'Investigate callback failures, may need manual adjustment'
      });
    }

    // Handle missing in GSC
    for (const wagerCode of report.missing.inGsc) {
      result.manual.push({
        wagerCode,
        reason: 'Transaction exists locally but not in GSC',
        action: 'May be timing issue or duplicate, verify transaction'
      });
    }

    return result;
  }

  /**
   * Get unreconciled transactions
   */
  async getUnreconciledTransactions(limit: number = 100): Promise<GscTransaction[]> {
    return this.gscTransactionRepository.find({
      where: { reconciled: false },
      order: { createdAt: 'ASC' },
      take: limit
    });
  }

  /**
   * Get reconciliation stats
   */
  async getReconciliationStats(startDate: Date, endDate: Date) {
    const total = await this.gscTransactionRepository.count({
      where: {
        createdAt: Between(startDate, endDate)
      }
    });

    const reconciled = await this.gscTransactionRepository.count({
      where: {
        createdAt: Between(startDate, endDate),
        reconciled: true
      }
    });

    const unreconciled = total - reconciled;
    const rate = total > 0 ? (reconciled / total) * 100 : 0;

    return {
      total,
      reconciled,
      unreconciled,
      reconciliationRate: rate.toFixed(2)
    };
  }

  /**
   * Mark transaction as manually reconciled
   */
  async markAsReconciled(wagerCode: string, notes?: string): Promise<void> {
    const tx = await this.gscTransactionRepository.findOne({
      where: { wagerCode }
    });

    if (tx) {
      tx.reconciled = true;
      tx.reconciledAt = new Date();
      tx.payload = {
        ...tx.payload,
        manualReconciliation: {
          at: new Date().toISOString(),
          notes
        }
      };

      await this.gscTransactionRepository.save(tx);
    }
  }
}
