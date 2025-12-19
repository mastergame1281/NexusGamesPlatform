import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReconciliationService } from './reconciliation.service';
import { Provider } from '../provider/provider.entity';
import { DateRange } from './dto/reconciliation.dto';

@Injectable()
export class ReconciliationScheduler {
  private readonly logger = new Logger(ReconciliationScheduler.name);

  constructor(
    private readonly reconciliationService: ReconciliationService,
    @InjectRepository(Provider)
    private readonly providerRepository: Repository<Provider>
  ) {}

  /**
   * Daily reconciliation job - runs at 2 AM
   * Reconciles previous day's transactions for all active providers
   */
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async dailyReconciliation() {
    this.logger.log('Starting daily reconciliation job');

    try {
      // Get all active providers
      const providers = await this.providerRepository.find({
        where: { status: 'active' }
      });

      if (providers.length === 0) {
        this.logger.warn('No active providers found for reconciliation');
        return;
      }

      // Get yesterday's date range
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(0, 0, 0, 0);

      const endOfYesterday = new Date(yesterday);
      endOfYesterday.setHours(23, 59, 59, 999);

      const dateRange: DateRange = {
        startDate: yesterday.toISOString(),
        endDate: endOfYesterday.toISOString()
      };

      // Reconcile for each provider
      for (const provider of providers) {
        try {
          this.logger.log(`Reconciling provider: ${provider.name} (${provider.code})`);

          const result = await this.reconciliationService.reconcileRounds(
            provider.code,
            dateRange
          );

          // Log results
          this.logger.log(
            `Provider ${provider.name}: matched=${result.matched}, discrepancies=${result.discrepancies.length}`
          );

          // Check for alerts
          const alert = await this.reconciliationService.generateAlert(result, {
            discrepancyCount: 10,
            amountDifference: 100
          });

          if (alert) {
            this.logger.warn(
              `ALERT for ${provider.name}: ${alert.message} (severity: ${alert.severity})`
            );

            // TODO: Send alert notification
            // await this.notificationService.sendAlert(alert);
          }
        } catch (error) {
          this.logger.error(
            `Failed to reconcile provider ${provider.name}: ${error.message}`,
            error.stack
          );
        }
      }

      this.logger.log('Daily reconciliation job completed');
    } catch (error) {
      this.logger.error(
        `Daily reconciliation job failed: ${error.message}`,
        error.stack
      );
    }
  }

  /**
   * Weekly summary - runs every Monday at 9 AM
   * Generates weekly reconciliation report
   */
  @Cron(CronExpression.EVERY_WEEK)
  async weeklyReconciliationSummary() {
    this.logger.log('Starting weekly reconciliation summary');

    try {
      const providers = await this.providerRepository.find({
        where: { status: 'active' }
      });

      const oneWeekAgo = new Date();
      oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

      const now = new Date();

      for (const provider of providers) {
        try {
          const stats = await this.reconciliationService.getReconciliationStats(
            provider.code,
            oneWeekAgo,
            now
          );

          this.logger.log(
            `Weekly stats for ${provider.name}: ` +
            `total=${stats.totalRounds}, ` +
            `reconciled=${stats.reconciledRounds}, ` +
            `unreconciled=${stats.unreconciledRounds}, ` +
            `rate=${stats.reconciliationRate}%`
          );

          // TODO: Send weekly summary email
          // if (stats.reconciliationRate < 95) {
          //   await this.notificationService.sendWeeklySummary(provider, stats);
          // }
        } catch (error) {
          this.logger.error(
            `Failed to generate weekly summary for ${provider.name}: ${error.message}`
          );
        }
      }

      this.logger.log('Weekly reconciliation summary completed');
    } catch (error) {
      this.logger.error(
        `Weekly reconciliation summary failed: ${error.message}`,
        error.stack
      );
    }
  }

  /**
   * Hourly check for unreconciled rounds
   * Checks for rounds older than 24 hours that are still unreconciled
   */
  @Cron(CronExpression.EVERY_HOUR)
  async checkUnreconciledRounds() {
    this.logger.debug('Checking for unreconciled rounds');

    try {
      const providers = await this.providerRepository.find({
        where: { status: 'active' }
      });

      for (const provider of providers) {
        try {
          const unreconciledRounds = await this.reconciliationService.getUnreconciledRounds(
            provider.code,
            50
          );

          // Filter for rounds older than 24 hours
          const oldUnreconciledRounds = unreconciledRounds.filter(round => {
            const ageHours = (Date.now() - round.startedAt.getTime()) / (1000 * 60 * 60);
            return ageHours > 24;
          });

          if (oldUnreconciledRounds.length > 0) {
            this.logger.warn(
              `Provider ${provider.name} has ${oldUnreconciledRounds.length} rounds older than 24h unreconciled`
            );

            // TODO: Send notification
            // if (oldUnreconciledRounds.length > 20) {
            //   await this.notificationService.sendAlert({
            //     severity: 'high',
            //     message: `${oldUnreconciledRounds.length} old unreconciled rounds for ${provider.name}`,
            //     providerId: provider.code
            //   });
            // }
          }
        } catch (error) {
          this.logger.error(
            `Failed to check unreconciled rounds for ${provider.name}: ${error.message}`
          );
        }
      }
    } catch (error) {
      this.logger.error(
        `Unreconciled rounds check failed: ${error.message}`,
        error.stack
      );
    }
  }
}
