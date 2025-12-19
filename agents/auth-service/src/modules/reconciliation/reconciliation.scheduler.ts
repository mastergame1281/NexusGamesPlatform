import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { ReconciliationService } from './reconciliation.service';

@Injectable()
export class ReconciliationScheduler {
  private readonly logger = new Logger(ReconciliationScheduler.name);
  private readonly autoFix: boolean;

  constructor(
    private readonly reconciliationService: ReconciliationService,
    private readonly configService: ConfigService,
  ) {
    // Auto-fix can be enabled via environment variable
    this.autoFix = this.configService.get('RECONCILIATION_AUTO_FIX', 'false') === 'true';
    this.logger.log(`Reconciliation scheduler initialized (autoFix: ${this.autoFix})`);
  }

  /**
   * Run sync check every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async handleHourlySyncCheck() {
    this.logger.log('Running hourly sync check...');

    try {
      const status = await this.reconciliationService.checkSyncStatus();

      if (!status.isSynced) {
        this.logger.warn(
          `Sync issue detected: ${status.orphanedAuthUsers.length} orphaned, ${status.legacyPlayers.length} legacy`,
        );

        // Auto-fix if enabled (only deletes orphaned auth users)
        if (this.autoFix && status.orphanedAuthUsers.length > 0) {
          this.logger.log('Auto-fix enabled, running reconciliation...');
          const result = await this.reconciliationService.reconcile({ deleteOrphans: true });
          this.logger.log(`Auto-fix complete: deleted ${result.orphanedAuthUsersDeleted} orphaned users`);
        }
      }
    } catch (error) {
      this.logger.error(`Hourly sync check failed: ${error.message}`);
    }
  }

  /**
   * Run detailed reconciliation check daily at 3 AM
   */
  @Cron('0 3 * * *')
  async handleDailyReconciliation() {
    this.logger.log('Running daily reconciliation check...');

    try {
      const status = await this.reconciliationService.checkSyncStatus();

      // Log detailed report
      this.logger.log(`Daily Sync Report:
        - Auth players: ${status.authPlayerCount}
        - Gammatrix players: ${status.gammatrixPlayerCount}
        - Synced: ${status.syncedCount}
        - Orphaned auth users: ${status.orphanedAuthUsers.length}
        - Legacy players: ${status.legacyPlayers.length}
        - Status: ${status.isSynced ? 'OK' : 'NEEDS ATTENTION'}
      `);

      // Run auto-fix if enabled
      if (this.autoFix && !status.isSynced) {
        const result = await this.reconciliationService.reconcile({ deleteOrphans: true });
        this.logger.log(`Daily reconciliation result: ${JSON.stringify(result)}`);
      }
    } catch (error) {
      this.logger.error(`Daily reconciliation failed: ${error.message}`);
    }
  }
}
