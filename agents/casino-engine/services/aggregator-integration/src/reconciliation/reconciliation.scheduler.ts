import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReconciliationService } from './reconciliation.service';

@Injectable()
export class ReconciliationScheduler implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationScheduler.name);
  private intervalId: NodeJS.Timeout | null = null;
  private gammatrixIntervalId: NodeJS.Timeout | null = null;
  private suspiciousPatternIntervalId: NodeJS.Timeout | null = null;
  private orphanedBetIntervalId: NodeJS.Timeout | null = null;

  constructor(
    private reconciliationService: ReconciliationService,
    private configService: ConfigService
  ) {}

  onModuleInit() {
    const enabled = this.configService.get<boolean>('RECONCILIATION_ENABLED', false);

    if (enabled) {
      this.startScheduler();
      this.startGammatrixReconciliation();
      this.startSuspiciousPatternDetection();
      this.startOrphanedBetReconciliation();
    } else {
      this.logger.log('Reconciliation scheduler disabled');
    }
  }

  /**
   * Start the reconciliation scheduler
   */
  startScheduler(): void {
    const intervalMinutes = this.configService.get<number>('RECONCILIATION_INTERVAL_MINUTES', 60);
    const intervalMs = intervalMinutes * 60 * 1000;

    this.logger.log(`Starting reconciliation scheduler (interval: ${intervalMinutes} minutes)`);

    // Run immediately on start
    this.runReconciliation();

    // Schedule periodic runs
    this.intervalId = setInterval(() => {
      this.runReconciliation();
    }, intervalMs);
  }

  /**
   * Start gammatrix reconciliation scheduler (every 4 hours, offset 30 min)
   */
  startGammatrixReconciliation(): void {
    const intervalMs = 4 * 60 * 60 * 1000; // 4 hours
    const offsetMs = 30 * 60 * 1000; // 30 min offset

    this.logger.log('Starting gammatrix reconciliation scheduler (every 4 hours, 30min offset)');

    // Schedule first run with 30-min offset to avoid overlap with bonus-engine
    setTimeout(() => {
      this.runGammatrixReconciliation();

      this.gammatrixIntervalId = setInterval(() => {
        this.runGammatrixReconciliation();
      }, intervalMs);
    }, offsetMs);
  }

  /**
   * Start suspicious pattern detection scheduler (daily at 6 AM)
   */
  startSuspiciousPatternDetection(): void {
    this.logger.log('Starting suspicious pattern detection scheduler (daily at 6 AM)');

    const scheduleNext = () => {
      const now = new Date();
      const next6AM = new Date(now);
      next6AM.setHours(6, 0, 0, 0);
      if (next6AM <= now) {
        next6AM.setDate(next6AM.getDate() + 1);
      }
      const delayMs = next6AM.getTime() - now.getTime();

      this.suspiciousPatternIntervalId = setTimeout(() => {
        this.runSuspiciousPatternDetection();
        // Schedule next day
        this.suspiciousPatternIntervalId = setInterval(() => {
          this.runSuspiciousPatternDetection();
        }, 24 * 60 * 60 * 1000);
      }, delayMs);

      this.logger.log(`Next suspicious pattern detection in ${Math.round(delayMs / 60000)} minutes`);
    };

    scheduleNext();
  }

  /**
   * Start orphaned bet reconciliation scheduler (every 15 minutes)
   * Finds bets older than 30 min with no WIN/SETTLED and queries provider or auto-refunds
   */
  startOrphanedBetReconciliation(): void {
    const intervalMinutes = this.configService.get<number>('ORPHANED_BET_CHECK_INTERVAL_MINUTES', 15);
    const intervalMs = intervalMinutes * 60 * 1000;

    this.logger.log(`Starting orphaned bet reconciliation scheduler (every ${intervalMinutes} minutes)`);

    // First run after 2 minutes to let services initialize
    setTimeout(() => {
      this.runOrphanedBetReconciliation();

      this.orphanedBetIntervalId = setInterval(() => {
        this.runOrphanedBetReconciliation();
      }, intervalMs);
    }, 2 * 60 * 1000);
  }

  /**
   * Stop the scheduler
   */
  stopScheduler(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.gammatrixIntervalId) {
      clearInterval(this.gammatrixIntervalId);
      clearTimeout(this.gammatrixIntervalId);
      this.gammatrixIntervalId = null;
    }
    if (this.suspiciousPatternIntervalId) {
      clearInterval(this.suspiciousPatternIntervalId);
      clearTimeout(this.suspiciousPatternIntervalId);
      this.suspiciousPatternIntervalId = null;
    }
    if (this.orphanedBetIntervalId) {
      clearInterval(this.orphanedBetIntervalId);
      clearTimeout(this.orphanedBetIntervalId);
      this.orphanedBetIntervalId = null;
    }
    this.logger.log('All reconciliation schedulers stopped');
  }

  /**
   * Run reconciliation for the last period
   */
  private async runReconciliation(): Promise<void> {
    const periodMinutes = this.configService.get<number>('RECONCILIATION_PERIOD_MINUTES', 120);

    const endTime = Math.floor(Date.now() / 1000);
    const startTime = endTime - (periodMinutes * 60);

    this.logger.log(`Running scheduled reconciliation for last ${periodMinutes} minutes`);

    try {
      const report = await this.reconciliationService.reconcilePeriod(startTime, endTime);

      // Log summary
      this.logger.log(
        `Reconciliation complete: ` +
        `GSC=${report.gscWagers}, Local=${report.localTransactions}, ` +
        `Matched=${report.matched}, Mismatched=${report.mismatched.length}`
      );

      // Auto-resolve if enabled
      const autoResolve = this.configService.get<boolean>('RECONCILIATION_AUTO_RESOLVE', false);
      if (autoResolve && report.mismatched.length > 0) {
        const resolution = await this.reconciliationService.autoResolveDiscrepancies(report);
        this.logger.log(
          `Auto-resolution: resolved=${resolution.resolved}, failed=${resolution.failed}, ` +
          `manual=${resolution.manual.length}`
        );
      }

      // Alert if discrepancy rate is too high
      const alertThreshold = this.configService.get<number>('RECONCILIATION_ALERT_THRESHOLD', 1);
      const discrepancyRate = report.gscWagers > 0
        ? ((report.mismatched.length + report.missing.inLocal.length) / report.gscWagers) * 100
        : 0;

      if (discrepancyRate > alertThreshold) {
        this.logger.warn(
          `High discrepancy rate: ${discrepancyRate.toFixed(2)}% ` +
          `(threshold: ${alertThreshold}%)`
        );
        // TODO: Send alert notification
      }
    } catch (error) {
      this.logger.error('Scheduled reconciliation failed', error);
    }
  }

  /**
   * Run gammatrix reconciliation
   */
  private async runGammatrixReconciliation(): Promise<void> {
    this.logger.log('Running scheduled gammatrix reconciliation');

    try {
      const report = await this.reconciliationService.reconcileWithGammatrix();

      this.logger.log(
        `Gammatrix reconciliation complete: checked=${report.totalBetsChecked}, ` +
        `discrepancies=${report.discrepancies.length}`
      );

      if (report.discrepancies.length > 0) {
        this.logger.warn(
          `Gammatrix reconciliation found ${report.discrepancies.length} discrepancies - ` +
          `BETs with WIN but no gammatrix record`
        );
      }
    } catch (error) {
      this.logger.error('Scheduled gammatrix reconciliation failed', error);
    }
  }

  /**
   * Run suspicious pattern detection
   */
  private async runSuspiciousPatternDetection(): Promise<void> {
    this.logger.log('Running scheduled suspicious pattern detection');

    try {
      const report = await this.reconciliationService.detectSuspiciousPatterns();

      this.logger.log(
        `Suspicious pattern detection complete: checked=${report.totalPlayersChecked}, ` +
        `flagged=${report.flaggedPlayers.length}`
      );

      if (report.flaggedPlayers.length > 0) {
        this.logger.warn(
          `Suspicious pattern detection flagged ${report.flaggedPlayers.length} players`
        );
      }
    } catch (error) {
      this.logger.error('Scheduled suspicious pattern detection failed', error);
    }
  }

  /**
   * Run orphaned bet reconciliation
   */
  private async runOrphanedBetReconciliation(): Promise<void> {
    this.logger.log('Running scheduled orphaned bet reconciliation');

    try {
      const report = await this.reconciliationService.reconcileOrphanedBets();

      this.logger.log(
        `Orphaned bet reconciliation complete: total=${report.totalOrphaned}, ` +
        `settled=${report.settled}, refunded=${report.refunded}, ` +
        `skipped=${report.skipped}, errors=${report.errors}`,
      );

      if (report.refunded > 0 || report.settled > 0) {
        this.logger.warn(
          `Orphaned bet reconciliation resolved ${report.refunded + report.settled} bets ` +
          `(${report.refunded} refunded, ${report.settled} settled)`,
        );
      }
    } catch (error) {
      this.logger.error('Scheduled orphaned bet reconciliation failed', error);
    }
  }

  /**
   * Manually trigger reconciliation
   */
  async triggerReconciliation(startTime: number, endTime: number) {
    return this.reconciliationService.reconcilePeriod(startTime, endTime);
  }

  /**
   * Manually trigger gammatrix reconciliation
   */
  async triggerGammatrixReconciliation() {
    return this.reconciliationService.reconcileWithGammatrix();
  }

  /**
   * Manually trigger suspicious pattern detection
   */
  async triggerSuspiciousPatternDetection() {
    return this.reconciliationService.detectSuspiciousPatterns();
  }

  /**
   * Manually trigger orphaned bet reconciliation
   */
  async triggerOrphanedBetReconciliation() {
    return this.reconciliationService.reconcileOrphanedBets();
  }
}
