import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';

// Entities
import { BonusTemplate } from './entities/bonus-template.entity';
import { PlayerBonus } from './entities/player-bonus.entity';
import { WageringProgress } from './entities/wagering-progress.entity';
import { Campaign } from './entities/campaign.entity';
import { Achievement } from './entities/achievement.entity';
import { PlayerAchievement } from './entities/player-achievement.entity';
import { LoyaltyTier } from './entities/loyalty-tier.entity';
import { PlayerLoyalty } from './entities/player-loyalty.entity';
import { Leaderboard } from './entities/leaderboard.entity';
import { Mission } from './entities/mission.entity';
import { PlayerMission } from './entities/player-mission.entity';
import { Notification } from './entities/notification.entity';

// Services
import { BonusService } from './services/bonus.service';
import { WageringService } from './services/wagering.service';
import { CampaignService } from './services/campaign.service';
import { GamificationService } from './services/gamification.service';
import { LoyaltyService } from './services/loyalty.service';
import { NotificationService } from './services/notification.service';
import { SchedulerService } from './services/scheduler.service';

// Listeners
import { WageringListener } from './listeners/wagering.listener';
import { KafkaConsumerService } from './listeners/kafka.consumer';

// Controllers
import { BonusController } from './controllers/bonus.controller';
import { CampaignController } from './controllers/campaign.controller';
import { GamificationController } from './controllers/gamification.controller';
import { LoyaltyController } from './controllers/loyalty.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    TypeOrmModule.forFeature([
      // Bonus entities
      BonusTemplate,
      PlayerBonus,
      WageringProgress,

      // Campaign entities
      Campaign,

      // Gamification entities
      Achievement,
      PlayerAchievement,
      Leaderboard,
      Mission,
      PlayerMission,

      // Loyalty entities
      LoyaltyTier,
      PlayerLoyalty,

      // Notification entity
      Notification,
    ]),
  ],
  controllers: [
    BonusController,
    CampaignController,
    GamificationController,
    LoyaltyController,
  ],
  providers: [
    // Core services
    NotificationService,
    BonusService,
    WageringService,
    CampaignService,
    GamificationService,
    LoyaltyService,
    SchedulerService,
    // Listeners
    WageringListener,
    KafkaConsumerService,
  ],
  exports: [
    BonusService,
    WageringService,
    CampaignService,
    GamificationService,
    LoyaltyService,
    NotificationService,
  ],
})
export class BonusModule {}
