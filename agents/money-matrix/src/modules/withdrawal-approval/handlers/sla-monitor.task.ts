import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ApprovalQueueService } from '../services/approval-queue.service';

@Injectable()
export class SlaMonitorTask {
  private readonly logger = new Logger(SlaMonitorTask.name);

  constructor(private readonly queueService: ApprovalQueueService) {}

  /**
   * Check for overdue approvals every 5 minutes and auto-escalate
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async checkOverdueApprovals(): Promise<void> {
    this.logger.debug('Running SLA check for overdue approvals...');

    try {
      const escalatedCount = await this.queueService.checkAndEscalateOverdue();

      if (escalatedCount > 0) {
        this.logger.log(`Auto-escalated ${escalatedCount} overdue approval(s)`);
      }
    } catch (error) {
      this.logger.error(`SLA check failed: ${error.message}`);
    }
  }

  /**
   * Generate daily summary at midnight
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async generateDailySummary(): Promise<void> {
    this.logger.log('Generating daily approval summary...');

    try {
      const stats = await this.queueService.getQueueStats();

      this.logger.log(`Daily Summary:
        - Total in queue: ${stats.total}
        - Approved today: ${stats.todayApproved}
        - Rejected today: ${stats.todayRejected}
        - Overdue SLA: ${stats.overdueSla}
        - Avg processing time: ${stats.avgProcessingTimeMinutes} minutes
      `);
    } catch (error) {
      this.logger.error(`Failed to generate daily summary: ${error.message}`);
    }
  }
}
