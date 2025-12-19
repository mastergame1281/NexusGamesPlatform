import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReconciliationService } from './reconciliation.service';

@Injectable()
export class ReconciliationScheduler implements OnModuleInit {
  private readonly logger = new Logger(ReconciliationScheduler.name);
  private intervalId: NodeJS.Timeout | null = null;

  constructor(
    private reconciliationService: ReconciliationService,
    private configService: ConfigService
  ) {}

  onModuleInit() {
    const enabled = this.configService.get<boolean>('RECONCILIATION_ENABLED', false);

    if (enabled) {
      this.startScheduler();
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
   * Stop the scheduler
   */
  stopScheduler(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.logger.log('Reconciliation scheduler stopped');
    }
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
   * Manually trigger reconciliation
   */
  async triggerReconciliation(startTime: number, endTime: number) {
    return this.reconciliationService.reconcilePeriod(startTime, endTime);
  }
}
