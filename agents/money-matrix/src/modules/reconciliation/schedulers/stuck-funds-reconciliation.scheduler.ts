import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { StuckFundsService, StuckFundsResult } from '../services/stuck-funds.service';

@Injectable()
export class StuckFundsReconciliationScheduler implements OnModuleInit {
  private readonly logger = new Logger(StuckFundsReconciliationScheduler.name);
  private isRunning = false;

  constructor(private readonly stuckFundsService: StuckFundsService) {}

  onModuleInit() {
    this.logger.log('Stuck Funds Reconciliation Scheduler initialized (runs every 1 hour)');
  }

  /**
   * Run stuck funds detection and reconciliation every 6 hours
   */
  @Cron('0 */1 * * *')
  async runReconciliation(): Promise<void> {
    if (this.isRunning) {
      this.logger.warn('Stuck funds reconciliation already running, skipping...');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();

    this.logger.log('Starting stuck funds reconciliation...');

    try {
      // Step 1: Detect stuck transactions
      const stuckTransactions = await this.stuckFundsService.detectStuckFunds();

      if (stuckTransactions.length === 0) {
        this.logger.log('No stuck transactions found');
        this.stuckFundsService.updateSummary([]);
        return;
      }

      this.logger.log(`Found ${stuckTransactions.length} stuck transactions, verifying with providers...`);

      // Step 2: For each stuck transaction, verify with provider and reconcile
      const results: StuckFundsResult[] = [];

      for (const transaction of stuckTransactions) {
        try {
          const providerResult = await this.stuckFundsService.verifyWithProvider(transaction);

          if (!providerResult.success) {
            this.logger.warn(
              `Could not verify transaction ${transaction.id} with provider: ${providerResult.errorMessage}`,
            );

            // Track failed verification attempts; after MAX attempts, mark as exhausted
            const exhausted = await this.stuckFundsService.incrementVerificationAttempt(
              transaction,
              providerResult.errorMessage || 'Unknown provider error',
            );

            results.push({
              transactionId: transaction.id,
              walletId: transaction.metadata?.walletId || '',
              playerId: transaction.userId,
              amount: transaction.amount,
              currency: transaction.currency,
              ourStatus: transaction.status,
              providerStatus: 'UNKNOWN',
              stuckSince: transaction.createdAt,
              recommendedAction: 'MANUAL_REVIEW' as any,
              severity: exhausted ? ('LOW' as any) : ('MEDIUM' as any),
              actionTaken: exhausted,
              actionResult: exhausted ? 'Removed from retry pool after max reconciliation attempts' : undefined,
              error: providerResult.errorMessage,
            });
            continue;
          }

          const reconcileResult = await this.stuckFundsService.reconcileTransaction(
            transaction,
            providerResult.status!,
          );
          results.push(reconcileResult);
        } catch (error) {
          this.logger.error(
            `Error processing stuck transaction ${transaction.id}: ${error.message}`,
          );
          results.push({
            transactionId: transaction.id,
            walletId: transaction.metadata?.walletId || '',
            playerId: transaction.userId,
            amount: transaction.amount,
            currency: transaction.currency,
            ourStatus: transaction.status,
            providerStatus: 'ERROR',
            stuckSince: transaction.createdAt,
            recommendedAction: 'MANUAL_REVIEW' as any,
            severity: 'HIGH' as any,
            actionTaken: false,
            error: error.message,
          });
        }
      }

      // Step 3: Update summary
      this.stuckFundsService.updateSummary(results);

      // Step 4: Log summary
      const summary = this.stuckFundsService.getStuckFundsSummary();
      const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

      this.logger.log(
        `Stuck funds reconciliation complete in ${elapsed}s: ` +
        `${summary.totalStuck} stuck, ${summary.totalReconciled} reconciled, ` +
        `${summary.totalFlaggedForReview} flagged for review, ${summary.totalErrors} errors`,
      );
    } catch (error) {
      this.logger.error(`Stuck funds reconciliation failed: ${error.message}`, error.stack);
    } finally {
      this.isRunning = false;
    }
  }
}
