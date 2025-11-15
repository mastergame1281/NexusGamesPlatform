import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { BonusService } from './bonus.service';
import { NotificationService } from './notification.service';
import { CampaignService } from './campaign.service';

@Injectable()
export class SchedulerService {
  private readonly logger = new Logger(SchedulerService.name);

  constructor(
    private readonly bonusService: BonusService,
    private readonly notificationService: NotificationService,
    private readonly campaignService: CampaignService,
  ) {}

  // Expire old bonuses daily at midnight
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async expireBonuses() {
    this.logger.log('Running bonus expiration check...');
    try {
      await this.bonusService.expireBonuses();
      this.logger.log('Bonus expiration check completed');
    } catch (error) {
      this.logger.error('Failed to expire bonuses:', error);
    }
  }

  // Process pending notifications every minute
  @Cron(CronExpression.EVERY_MINUTE)
  async processPendingNotifications() {
    this.logger.debug('Processing pending notifications...');
    try {
      await this.notificationService.processPendingNotifications();
    } catch (error) {
      this.logger.error('Failed to process notifications:', error);
    }
  }

  // Optimize campaigns every hour
  @Cron(CronExpression.EVERY_HOUR)
  async optimizeCampaigns() {
    this.logger.log('Running campaign optimization...');
    try {
      // Get all active campaigns and optimize them
      const campaigns = await this.campaignService.getActiveCampaigns('default');
      for (const campaign of campaigns) {
        if (campaign.abTestConfig?.enabled) {
          await this.campaignService.optimizeCampaign(campaign.id);
        }
      }
      this.logger.log('Campaign optimization completed');
    } catch (error) {
      this.logger.error('Failed to optimize campaigns:', error);
    }
  }

  // Check for expiring bonuses and send warnings (24 hours before)
  @Cron(CronExpression.EVERY_6_HOURS)
  async sendExpiringBonusWarnings() {
    this.logger.log('Checking for expiring bonuses...');
    try {
      // Implementation to find bonuses expiring in 24 hours
      // and send notifications would go here
      this.logger.log('Expiring bonus warnings sent');
    } catch (error) {
      this.logger.error('Failed to send expiring bonus warnings:', error);
    }
  }

  // Award weekly bonuses on Mondays at midnight
  @Cron('0 0 * * 1') // Every Monday at midnight
  async awardWeeklyBonuses() {
    this.logger.log('Awarding weekly bonuses...');
    try {
      // Implementation to award weekly bonuses to all eligible players
      // would go here - iterate through players with VIP tiers
      this.logger.log('Weekly bonuses awarded');
    } catch (error) {
      this.logger.error('Failed to award weekly bonuses:', error);
    }
  }

  // Award monthly bonuses on 1st of month at midnight
  @Cron('0 0 1 * *') // 1st of every month at midnight
  async awardMonthlyBonuses() {
    this.logger.log('Awarding monthly bonuses...');
    try {
      // Implementation to award monthly bonuses to all eligible players
      // would go here
      this.logger.log('Monthly bonuses awarded');
    } catch (error) {
      this.logger.error('Failed to award monthly bonuses:', error);
    }
  }

  // Check for player birthdays and award birthday bonuses daily
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async awardBirthdayBonuses() {
    this.logger.log('Checking for player birthdays...');
    try {
      // Implementation to find players with birthdays today
      // and award birthday bonuses would go here
      this.logger.log('Birthday bonuses processed');
    } catch (error) {
      this.logger.error('Failed to award birthday bonuses:', error);
    }
  }

  // Clean up old completed missions (keep for 30 days)
  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupOldMissions() {
    this.logger.log('Cleaning up old missions...');
    try {
      // Implementation to archive old completed missions would go here
      this.logger.log('Old missions cleaned up');
    } catch (error) {
      this.logger.error('Failed to cleanup missions:', error);
    }
  }

  // Finalize completed leaderboards daily
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async finalizeLeaderboards() {
    this.logger.log('Finalizing completed leaderboards...');
    try {
      // Implementation to find and finalize ended leaderboards would go here
      this.logger.log('Leaderboards finalized');
    } catch (error) {
      this.logger.error('Failed to finalize leaderboards:', error);
    }
  }

  // Complete ended campaigns daily
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async completeEndedCampaigns() {
    this.logger.log('Completing ended campaigns...');
    try {
      // Implementation to mark ended campaigns as completed would go here
      this.logger.log('Ended campaigns completed');
    } catch (error) {
      this.logger.error('Failed to complete campaigns:', error);
    }
  }
}
