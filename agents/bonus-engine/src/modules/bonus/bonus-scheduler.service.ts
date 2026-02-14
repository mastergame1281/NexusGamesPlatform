import { Injectable, Logger, Optional } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PlayerBonus, PlayerBonusStatus } from './entities/player-bonus.entity';
import { Bonus, BonusStatus } from './entities/bonus.entity';
import { BonusAuditService } from '../audit/audit.service';
import { BonusAuditAction } from '../audit/entities/audit-log.entity';

@Injectable()
export class BonusSchedulerService {
  private readonly logger = new Logger(BonusSchedulerService.name);

  constructor(
    @InjectRepository(PlayerBonus)
    private playerBonusRepo: Repository<PlayerBonus>,
    @InjectRepository(Bonus)
    private bonusRepo: Repository<Bonus>,
    private eventEmitter: EventEmitter2,
    @Optional() private auditService?: BonusAuditService,
  ) {}

  /**
   * Expire player bonuses that have passed their expiry date
   * Runs every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async expirePlayerBonuses(): Promise<void> {
    this.logger.log('Running bonus expiration check...');

    try {
      const expiredBonuses = await this.playerBonusRepo.find({
        where: {
          status: In([PlayerBonusStatus.ACTIVE, PlayerBonusStatus.PENDING, PlayerBonusStatus.WAGERING]),
          expiresAt: LessThan(new Date()),
        },
        relations: ['bonus'],
      });

      if (expiredBonuses.length === 0) {
        this.logger.debug('No expired bonuses found');
        return;
      }

      this.logger.log(`Found ${expiredBonuses.length} expired bonuses to process`);

      for (const playerBonus of expiredBonuses) {
        playerBonus.status = PlayerBonusStatus.EXPIRED;
        playerBonus.bonusBalance = 0;
        playerBonus.freeSpinsRemaining = 0;
        await this.playerBonusRepo.save(playerBonus);

        this.eventEmitter.emit('bonus.expired', {
          playerBonusId: playerBonus.id,
          playerId: playerBonus.playerId,
          bonusId: playerBonus.bonusId,
          bonusName: playerBonus.bonus?.name,
        });

        this.auditService?.logBonusEvent(
          playerBonus.tenantId,
          BonusAuditAction.BONUS_EXPIRED,
          playerBonus.playerId,
          playerBonus.bonusId,
          {
            previousState: { status: playerBonus.status, bonusBalance: playerBonus.bonusBalance },
            newState: { status: PlayerBonusStatus.EXPIRED, bonusBalance: 0 },
            description: `Bonus expired: ${playerBonus.bonus?.name || playerBonus.bonusId}`,
          },
        ).catch(err => this.logger.error(`Audit log failed: ${err.message}`));

        this.logger.log(`Expired bonus ${playerBonus.id} for player ${playerBonus.playerId}`);
      }

      this.logger.log(`Successfully expired ${expiredBonuses.length} bonuses`);
    } catch (error) {
      this.logger.error(`Error expiring bonuses: ${error.message}`);
    }
  }

  /**
   * Deactivate bonus campaigns that have passed their end date
   * Runs every day at midnight
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async deactivateExpiredCampaigns(): Promise<void> {
    this.logger.log('Running campaign deactivation check...');

    try {
      const expiredCampaigns = await this.bonusRepo.find({
        where: {
          status: BonusStatus.ACTIVE,
          endDate: LessThan(new Date()),
        },
      });

      if (expiredCampaigns.length === 0) {
        this.logger.debug('No expired campaigns found');
        return;
      }

      this.logger.log(`Found ${expiredCampaigns.length} expired campaigns`);

      for (const bonus of expiredCampaigns) {
        bonus.status = BonusStatus.INACTIVE;
        await this.bonusRepo.save(bonus);

        this.eventEmitter.emit('campaign.deactivated', {
          bonusId: bonus.id,
          bonusName: bonus.name,
          endDate: bonus.endDate,
        });

        this.logger.log(`Deactivated campaign ${bonus.id}: ${bonus.name}`);
      }
    } catch (error) {
      this.logger.error(`Error deactivating campaigns: ${error.message}`);
    }
  }

  /**
   * Activate scheduled bonus campaigns that have reached their start date
   * Runs every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async activateScheduledCampaigns(): Promise<void> {
    this.logger.log('Running scheduled campaign activation check...');

    try {
      const now = new Date();
      // Find campaigns in DRAFT status that should now be activated (startDate has passed)
      const scheduledCampaigns = await this.bonusRepo
        .createQueryBuilder('bonus')
        .where('bonus.status = :status', { status: BonusStatus.DRAFT })
        .andWhere('bonus.startDate IS NOT NULL')
        .andWhere('bonus.startDate <= :now', { now })
        .andWhere('(bonus.endDate IS NULL OR bonus.endDate > :now)', { now })
        .getMany();

      if (scheduledCampaigns.length === 0) {
        this.logger.debug('No scheduled campaigns to activate');
        return;
      }

      this.logger.log(`Found ${scheduledCampaigns.length} campaigns to activate`);

      for (const bonus of scheduledCampaigns) {
        bonus.status = BonusStatus.ACTIVE;
        await this.bonusRepo.save(bonus);

        this.eventEmitter.emit('campaign.activated', {
          bonusId: bonus.id,
          bonusName: bonus.name,
          startDate: bonus.startDate,
        });

        this.logger.log(`Activated scheduled campaign ${bonus.id}: ${bonus.name}`);
      }
    } catch (error) {
      this.logger.error(`Error activating scheduled campaigns: ${error.message}`);
    }
  }

  /**
   * Send expiry reminder notifications 24 hours before bonus expires
   * Runs every hour
   */
  @Cron(CronExpression.EVERY_HOUR)
  async sendExpiryReminders(): Promise<void> {
    this.logger.log('Running expiry reminder check...');

    try {
      const tomorrow = new Date();
      tomorrow.setHours(tomorrow.getHours() + 24);

      const today = new Date();

      const expiringBonuses = await this.playerBonusRepo
        .createQueryBuilder('pb')
        .leftJoinAndSelect('pb.bonus', 'bonus')
        .where('pb.status IN (:...statuses)', { statuses: [PlayerBonusStatus.ACTIVE, PlayerBonusStatus.WAGERING] })
        .andWhere('pb.expiresAt > :today', { today })
        .andWhere('pb.expiresAt <= :tomorrow', { tomorrow })
        .andWhere('pb.reminderSent IS NULL OR pb.reminderSent = false')
        .getMany();

      if (expiringBonuses.length === 0) {
        this.logger.debug('No expiring bonuses to remind');
        return;
      }

      this.logger.log(`Found ${expiringBonuses.length} bonuses expiring soon`);

      for (const playerBonus of expiringBonuses) {
        this.eventEmitter.emit('bonus.expiringReminder', {
          playerBonusId: playerBonus.id,
          playerId: playerBonus.playerId,
          bonusName: playerBonus.bonus?.name,
          expiresAt: playerBonus.expiresAt,
          bonusBalance: playerBonus.bonusBalance,
          wageringRemaining: playerBonus.wageringRequired - playerBonus.wageringCompleted,
        });

        // Mark reminder as sent to prevent duplicate notifications
        playerBonus.reminderSent = true;
        await this.playerBonusRepo.save(playerBonus);

        this.logger.log(`Sent expiry reminder for bonus ${playerBonus.id}`);
      }
    } catch (error) {
      this.logger.error(`Error sending expiry reminders: ${error.message}`);
    }
  }

  /**
   * Clean up old expired/forfeited bonuses (retention: 90 days)
   * Runs every day at 3 AM
   */
  @Cron('0 3 * * *')
  async cleanupOldBonuses(): Promise<void> {
    this.logger.log('Running old bonus cleanup...');

    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 90);

      const result = await this.playerBonusRepo
        .createQueryBuilder()
        .delete()
        .where('status IN (:...statuses)', {
          statuses: [PlayerBonusStatus.EXPIRED, PlayerBonusStatus.FORFEITED],
        })
        .andWhere('updatedAt < :cutoffDate', { cutoffDate })
        .execute();

      if (result.affected && result.affected > 0) {
        this.logger.log(`Cleaned up ${result.affected} old bonus records`);
      } else {
        this.logger.debug('No old bonuses to clean up');
      }
    } catch (error) {
      this.logger.error(`Error cleaning up old bonuses: ${error.message}`);
    }
  }
}
