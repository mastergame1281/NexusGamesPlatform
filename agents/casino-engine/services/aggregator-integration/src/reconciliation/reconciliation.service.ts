import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual } from 'typeorm';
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

export interface GammatrixDiscrepancy {
  playerId: string;
  wagerCode: string;
  betAmount: number;
  winAmount: number;
  betGscTransactionId: string;
  winGscTransactionId: string;
  reason: string;
}

export interface GammatrixReconciliationReport {
  period: { start: Date; end: Date };
  totalBetsChecked: number;
  discrepancies: GammatrixDiscrepancy[];
  checkedAt: Date;
}

export interface SuspiciousPlayerReport {
  playerId: string;
  memberAccount: string;
  totalBetCount: number;
  totalBetAmount: number;
  totalSettledCount: number;
  totalSettledAmount: number;
  netPosition: number;
  winRate: number;
  consecutiveProfitableDays: number;
  flags: string[];
}

export interface SuspiciousPatternReport {
  period: { start: Date; end: Date };
  totalPlayersChecked: number;
  flaggedPlayers: SuspiciousPlayerReport[];
  checkedAt: Date;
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

  /**
   * Reconcile gsc_transactions BETs vs gammatrix (internal) records.
   * Finds BETs that have a corresponding WIN/SETTLED but no internalTransactionId,
   * indicating the bet was never recorded in gammatrix.
   */
  async reconcileWithGammatrix(): Promise<GammatrixReconciliationReport> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    this.logger.log('Starting gammatrix reconciliation for last 24 hours');

    // Find all unreconciled BET transactions from the last 24 hours
    const betTransactions = await this.gscTransactionRepository.find({
      where: {
        action: 'BET',
        reconciled: false,
        createdAt: MoreThanOrEqual(oneDayAgo),
      },
      order: { createdAt: 'ASC' },
    });

    const report: GammatrixReconciliationReport = {
      period: { start: oneDayAgo, end: now },
      totalBetsChecked: betTransactions.length,
      discrepancies: [],
      checkedAt: now,
    };

    // Group BETs by wagerCode for efficient lookup
    const betsByWager = new Map<string, GscTransaction>();
    for (const bet of betTransactions) {
      betsByWager.set(bet.wagerCode, bet);
    }

    if (betsByWager.size === 0) {
      this.logger.log('Gammatrix reconciliation: no unreconciled BETs found');
      return report;
    }

    // Find all WIN/SETTLED transactions for the same wagerCodes
    const wagerCodes = Array.from(betsByWager.keys());
    const winTransactions = await this.gscTransactionRepository
      .createQueryBuilder('tx')
      .where('tx.wagerCode IN (:...wagerCodes)', { wagerCodes })
      .andWhere('tx.action IN (:...actions)', { actions: ['WIN', 'SETTLED', 'settled'] })
      .getMany();

    // Map wins by wagerCode
    const winsByWager = new Map<string, GscTransaction>();
    for (const win of winTransactions) {
      winsByWager.set(win.wagerCode, win);
    }

    // Check each BET: if a WIN exists but the BET has no internalTransactionId,
    // it means the bet wasn't recorded in gammatrix
    for (const [wagerCode, bet] of betsByWager) {
      const win = winsByWager.get(wagerCode);

      if (win && !bet.internalTransactionId) {
        const discrepancy: GammatrixDiscrepancy = {
          playerId: bet.playerId,
          wagerCode,
          betAmount: Number(bet.betAmount),
          winAmount: Number(win.prizeAmount),
          betGscTransactionId: bet.gscTransactionId,
          winGscTransactionId: win.gscTransactionId,
          reason: 'BET has corresponding WIN but no internalTransactionId - bet not recorded in gammatrix',
        };

        report.discrepancies.push(discrepancy);

        this.logger.warn(
          `Gammatrix discrepancy: player=${bet.playerId} wager=${wagerCode} ` +
          `betAmount=${bet.betAmount} winAmount=${win.prizeAmount} - missing gammatrix bet record`,
        );
      }
    }

    this.logger.log(
      `Gammatrix reconciliation complete: checked=${report.totalBetsChecked}, ` +
      `discrepancies=${report.discrepancies.length}`,
    );

    return report;
  }

  /**
   * Reconcile gsc_transactions vs gammatrix for a specific player
   */
  async reconcilePlayerTransactions(playerId: string): Promise<GammatrixReconciliationReport> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    this.logger.log(`Starting gammatrix reconciliation for player ${playerId}`);

    const betTransactions = await this.gscTransactionRepository.find({
      where: {
        action: 'BET',
        reconciled: false,
        playerId,
        createdAt: MoreThanOrEqual(oneDayAgo),
      },
      order: { createdAt: 'ASC' },
    });

    const report: GammatrixReconciliationReport = {
      period: { start: oneDayAgo, end: now },
      totalBetsChecked: betTransactions.length,
      discrepancies: [],
      checkedAt: now,
    };

    if (betTransactions.length === 0) {
      this.logger.log(`No unreconciled BETs found for player ${playerId}`);
      return report;
    }

    const wagerCodes = betTransactions.map((tx) => tx.wagerCode);
    const winTransactions = await this.gscTransactionRepository
      .createQueryBuilder('tx')
      .where('tx.wagerCode IN (:...wagerCodes)', { wagerCodes })
      .andWhere('tx.action IN (:...actions)', { actions: ['WIN', 'SETTLED', 'settled'] })
      .getMany();

    const winsByWager = new Map<string, GscTransaction>();
    for (const win of winTransactions) {
      winsByWager.set(win.wagerCode, win);
    }

    for (const bet of betTransactions) {
      const win = winsByWager.get(bet.wagerCode);

      if (win && !bet.internalTransactionId) {
        report.discrepancies.push({
          playerId: bet.playerId,
          wagerCode: bet.wagerCode,
          betAmount: Number(bet.betAmount),
          winAmount: Number(win.prizeAmount),
          betGscTransactionId: bet.gscTransactionId,
          winGscTransactionId: win.gscTransactionId,
          reason: 'BET has corresponding WIN but no internalTransactionId - bet not recorded in gammatrix',
        });

        this.logger.warn(
          `Gammatrix discrepancy for player ${playerId}: wager=${bet.wagerCode} ` +
          `betAmount=${bet.betAmount} winAmount=${win.prizeAmount}`,
        );
      }
    }

    this.logger.log(
      `Player ${playerId} reconciliation: checked=${report.totalBetsChecked}, ` +
      `discrepancies=${report.discrepancies.length}`,
    );

    return report;
  }

  /**
   * Detect suspicious betting patterns among active players
   */
  async detectSuspiciousPatterns(): Promise<SuspiciousPatternReport> {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    this.logger.log('Starting suspicious pattern detection for last 7 days');

    // Get distinct active players in the last 7 days
    const activePlayers: { playerId: string; memberAccount: string }[] = await this.gscTransactionRepository
      .createQueryBuilder('tx')
      .select('DISTINCT tx.playerId', 'playerId')
      .addSelect('tx.memberAccount', 'memberAccount')
      .where('tx.createdAt >= :sevenDaysAgo', { sevenDaysAgo })
      .getRawMany();

    const report: SuspiciousPatternReport = {
      period: { start: sevenDaysAgo, end: now },
      totalPlayersChecked: activePlayers.length,
      flaggedPlayers: [],
      checkedAt: now,
    };

    for (const player of activePlayers) {
      const playerTxs = await this.gscTransactionRepository.find({
        where: {
          playerId: player.playerId,
          createdAt: MoreThanOrEqual(sevenDaysAgo),
        },
        order: { createdAt: 'ASC' },
      });

      const bets = playerTxs.filter((tx) => tx.action === 'BET');
      const settlements = playerTxs.filter((tx) =>
        tx.action === 'SETTLED' || tx.action === 'settled' || tx.action === 'WIN',
      );

      const totalBetAmount = bets.reduce((sum, tx) => sum + Number(tx.betAmount), 0);
      const totalSettledAmount = settlements.reduce((sum, tx) => sum + Number(tx.prizeAmount), 0);
      const netPosition = totalSettledAmount - totalBetAmount;

      // Calculate win rate: wagerCodes where prizeAmount > betAmount
      const wagerResults = new Map<string, { bet: number; win: number }>();
      for (const tx of playerTxs) {
        const existing = wagerResults.get(tx.wagerCode) || { bet: 0, win: 0 };
        if (tx.action === 'BET') {
          existing.bet += Number(tx.betAmount);
        } else if (tx.action === 'SETTLED' || tx.action === 'settled' || tx.action === 'WIN') {
          existing.win += Number(tx.prizeAmount);
        }
        wagerResults.set(tx.wagerCode, existing);
      }

      const totalRounds = wagerResults.size;
      const profitableRounds = Array.from(wagerResults.values()).filter((r) => r.win > r.bet).length;
      const winRate = totalRounds > 0 ? (profitableRounds / totalRounds) * 100 : 0;

      // Calculate consecutive profitable days by daily P&L
      const dailyPnl = new Map<string, number>();
      for (const tx of playerTxs) {
        const dayKey = tx.createdAt.toISOString().slice(0, 10);
        const current = dailyPnl.get(dayKey) || 0;
        if (tx.action === 'BET') {
          dailyPnl.set(dayKey, current - Number(tx.betAmount));
        } else if (tx.action === 'SETTLED' || tx.action === 'settled' || tx.action === 'WIN') {
          dailyPnl.set(dayKey, current + Number(tx.prizeAmount));
        }
      }

      const sortedDays = Array.from(dailyPnl.entries()).sort(([a], [b]) => a.localeCompare(b));
      let maxConsecutiveProfitable = 0;
      let currentStreak = 0;
      for (const [, pnl] of sortedDays) {
        if (pnl > 0) {
          currentStreak++;
          maxConsecutiveProfitable = Math.max(maxConsecutiveProfitable, currentStreak);
        } else {
          currentStreak = 0;
        }
      }

      // Check flags
      const flags: string[] = [];

      if (netPosition > 10000) {
        flags.push(`Net positive ${netPosition.toFixed(2)} exceeds 10,000 threshold`);
      }

      if (winRate > 55 && totalRounds >= 100) {
        flags.push(`Win rate ${winRate.toFixed(1)}% over ${totalRounds} rounds exceeds 55% threshold`);
      }

      if (maxConsecutiveProfitable >= 5) {
        flags.push(`${maxConsecutiveProfitable} consecutive profitable days`);
      }

      if (settlements.length > bets.length) {
        flags.push(`More SETTLED records (${settlements.length}) than BET records (${bets.length}) - data integrity issue`);
      }

      if (flags.length > 0) {
        const playerReport: SuspiciousPlayerReport = {
          playerId: player.playerId,
          memberAccount: player.memberAccount,
          totalBetCount: bets.length,
          totalBetAmount,
          totalSettledCount: settlements.length,
          totalSettledAmount,
          netPosition,
          winRate,
          consecutiveProfitableDays: maxConsecutiveProfitable,
          flags,
        };

        report.flaggedPlayers.push(playerReport);

        this.logger.warn(
          `Suspicious player detected: ${player.playerId} (${player.memberAccount}) - ` +
          `flags: ${flags.join('; ')}`,
        );
      }
    }

    this.logger.log(
      `Suspicious pattern detection complete: checked=${report.totalPlayersChecked}, ` +
      `flagged=${report.flaggedPlayers.length}`,
    );

    return report;
  }
}
